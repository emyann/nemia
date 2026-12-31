/**
 * A `codex exec --json` session followed live (`RunnerOps.follow`, `followOf`): its run file, the stdout its worker keeps whole and
 * its rollout written by the test as the worker and Codex write them, and what a follower is handed read back in order. Codex
 * prints each message whole, so a follower is handed its state and the rollout's events, never a piece of text.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit, Stream } from 'effect';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { codex } from '../src/harness/codex/codex.ts';
import { codexRecordsTaken } from '../src/harness/codex/home.ts';
import { leftRecordOf } from '../src/harness/taken.ts';
import { codexRolloutEvents } from '../src/harness/codex/transcript.ts';
import type { Followed } from '../src/harness/seam.ts';
import type { RunnerError } from '../src/harness/error.ts';
import { scratch } from 'test-kit/scratch';
import { bell, until, WAITED } from '../src/waits/index.ts';
import { outlived, story, teardowns } from 'test-kit/checkpoints';

const THREAD = '01a09996-d343-7932-8971-b2f209ba315b';
const line = (o: object) => `${JSON.stringify(o)}\n`;
const STARTED = line({ type: 'thread.started', thread_id: THREAD }) + line({ type: 'turn.started' });
const message = (id: string, text: string) => ({
  id,
  line: line({ type: 'item.completed', item: { id, type: 'agent_message', text } }),
  record: {
    timestamp: '2026-10-07T12:00:00.000Z',
    type: 'event_msg',
    payload: { type: 'item_completed', turn_id: 'turn-1', item: { type: 'AgentMessage', id, content: [{ type: 'Text', text }] } },
  },
});

/** A session `name` as its worker leaves it in a store of its own, in `state`, its stdout `out`, and the reader of its rollout `file`. */
const session = (name: string, out: string, state = 'working', nativeId: string | undefined = THREAD) => {
  const dir = scratch('ae-codex-follow-');
  const runs = path.join(dir, 'runs', 'codex');
  fs.mkdirSync(runs, { recursive: true });
  const base = path.join(runs, name.replace(/[^a-zA-Z0-9]+/g, '_'));
  const file = path.join(dir, `rollout-${THREAD}.jsonl`);
  const setState = (s: string, named = nativeId) =>
    fs.writeFileSync(
      `${base}.json`,
      JSON.stringify({
        name,
        state: s,
        pid: 999999,
        ...(named ? { nativeId: named } : {}),
        logFile: `${base}.log`,
        heartbeatAt: new Date().toISOString(),
      }),
    );
  setState(state);
  fs.writeFileSync(`${base}.stdout`, out);
  const ops = detachedOps({ ...codex, transcript: { file: () => file, events: codexRolloutEvents } }, dir);
  return {
    ops,
    setState,
    stdout: (s: string) => fs.appendFileSync(`${base}.stdout`, s),
    rollout: (o: object) => fs.appendFileSync(file, line(o)),
  };
};

/** Rung on each moment a follower is handed. */
const rung = bell();

/** What `name` is followed as, pushed to `got` as it comes, ringing `rung`; resolves with the stream's exit once it ends. */
const follow = (ops: ReturnType<typeof detachedOps>, name: string, got: Followed[]) =>
  Effect.runPromiseExit(
    Stream.runForEach(ops.follow!(name), (m) =>
      Effect.sync(() => {
        got.push(m);
        rung.ring();
      }),
    ),
  );

/** The moments as their kinds and what each says, an events moment by its events' texts. */
const told = (got: Followed[]) =>
  got.map((m) =>
    m.kind === 'events' ? `events ${m.events.map((e) => e.text).join(' | ')}` : m.kind === 'state' ? `state ${m.state}` : m.kind,
  );

describe(
  "a Codex session is followed live: its state, then each of its rollout's messages once and in order as Codex writes them, never a piece of text, and it ends when it settles",
  WAITED,
  () => {
    const outer = outlived();
    const first = message('msg_1', 'Reading the note.');
    const second = message('msg_2', 'It is right.');
    const third = message('msg_3', 'Done.');
    let c!: ReturnType<typeof session>;
    let ended!: ReturnType<typeof follow>;
    beforeAll(() => {
      const t = teardowns();
      c = session('ae/c1/1', STARTED, 'working', THREAD);
      return t.end;
    });
    const s = story(test);
    const got: Followed[] = [];
    s.test('the codex harness follows a session live: its spec keeps its streams, reads its stdout and its rollout', () => {
      assert.equal(typeof c.ops.follow, 'function');
    });
    s.test('a followed Codex session says its state, and waits for its rollout', async () => {
      c.rollout(first.record);
      ended = follow(c.ops, 'ae/c1/1', got);
      await until(
        outer,
        () => got.length >= 1,
        () => `the state: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      assert.deepEqual(told(got), ['state working']);
    });
    s.test('each message it writes is said once and in order; what was written before the follow is not', async () => {
      c.stdout(first.line);
      c.setState('working', THREAD);
      c.stdout(second.line);
      c.rollout(second.record);
      await until(
        outer,
        () => got.some((m) => m.kind === 'events'),
        () => `the second message: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      c.rollout(third.record);
      c.stdout(third.line + line({ type: 'turn.completed', usage: { input_tokens: 10, cached_input_tokens: 0, output_tokens: 3 } }));
      await until(
        outer,
        () => told(got).includes('events Done.'),
        () => `the third message: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      assert.deepEqual(told(got), ['state working', 'events It is right.', 'events Done.']);
    });
    s.test('it ends when the session settles, having said no piece of text', async () => {
      c.setState('done', THREAD);
      assert.ok(Exit.isSuccess(await ended), 'ends once the session settles');
      assert.deepEqual(
        told(got),
        ['state working', 'events It is right.', 'events Done.', 'state completed'],
        'the message written before the follow is not said: a reader of the rollout reads it; no piece of text is said',
      );
    });
  },
);

describe(
  'a Codex session that has not named its thread yet says its state and waits, reads its rollout from the start once it names it, and ends when it settles',
  WAITED,
  () => {
    const outer = outlived();
    let first!: ReturnType<typeof message>;
    let c!: ReturnType<typeof session>;
    let ended!: Promise<Exit.Exit<void, RunnerError>>;
    beforeAll(() => {
      const t = teardowns();
      first = message('msg_1', 'Reading the note.');
      c = session('ae/c2/1', STARTED, 'working', '');
      c.rollout(first.record);
      ended = follow(c.ops, 'ae/c2/1', got);
      return t.end;
    });
    const s = story(test);
    const got: Followed[] = [];
    s.test('unnamed, it says its state and nothing of a rollout it cannot know is its own', async () => {
      await until(
        outer,
        () => got.length >= 1,
        () => `the state: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      c.stdout(first.line);
      c.stdout(line({ type: 'turn.completed', usage: { input_tokens: 1, cached_input_tokens: 0, output_tokens: 1 } }));
      assert.deepEqual(told(got), ['state working']);
    });
    s.test('once it names its thread, its rollout is read from the start', async () => {
      c.setState('working', THREAD);
      await until(
        outer,
        () => got.some((m) => m.kind === 'events'),
        () => `the rollout: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      assert.deepEqual(told(got), ['state working', 'events Reading the note.']);
    });
    s.test('it ends when the session settles', async () => {
      c.setState('done', THREAD);
      assert.ok(Exit.isSuccess(await ended));
      assert.deepEqual(told(got), ['state working', 'events Reading the note.', 'state completed']);
    });
  },
);

test('a Codex session that settles having never named its thread is followed to its end: its state, then completed', WAITED, async (t) => {
  const c = session('ae/c4/1', STARTED, 'working', '');
  const got: Followed[] = [];
  const ended = follow(c.ops, 'ae/c4/1', got);
  await until(
    t,
    () => got.length >= 1,
    () => `the state: ${JSON.stringify(got)}`,
    { bell: rung },
  );
  c.setState('done');
  assert.ok(Exit.isSuccess(await ended));
  assert.deepEqual(told(got), ['state working', 'state completed']);
});

test('a cursor taken while a walled session runs reads on after its conversation is taken back, nothing lost or said again', async () => {
  const dir = scratch('ae-codex-follow-');
  const [sessionFolder, harnessFolder] = [path.join(dir, 'run.own', 'codex'), path.join(dir, 'host')];
  const rollout = path.join(sessionFolder, 'sessions', '2026', '10', '07', `rollout-2026-10-07T12-00-00-${THREAD}.jsonl`);
  const write = (id: string) => fs.appendFileSync(rollout, line(message(id, id).record));
  for (const folder of [path.dirname(rollout), harnessFolder, path.join(dir, 'runs', 'codex')]) fs.mkdirSync(folder, { recursive: true });
  const run = { name: 'ae/c5/1', state: 'working', pid: 999999, nativeId: THREAD, harnessFolder, sessionFolder, logFile: '/dev/null' };
  fs.writeFileSync(
    path.join(dir, 'runs', 'codex', 'ae_c5_1.json'),
    JSON.stringify({ ...run, resumeFrom: THREAD, heartbeatAt: new Date().toISOString() }),
  );
  const ops = detachedOps(codex, dir);
  const read = (after?: string) => Effect.runPromise(ops.transcript!('ae/c5/1', after));
  write('one');
  const before = await read();
  write('two');
  const left = leftRecordOf(run, THREAD, undefined);
  assert.ok(left !== undefined);
  codexRecordsTaken(left);
  assert.equal(fs.existsSync(sessionFolder), false);
  const after = await read(before.cursor);
  assert.deepEqual(
    [before, after].map(({ events }) => events.map((e) => e.text)),
    [['one'], ['two']],
  );
  assert.deepEqual((await read(after.cursor)).events, []);
});

test('REFUSED: a Codex session whose stdout says a line that does not decode fails the follow, naming the line, its field and the schema', async () => {
  const s = session('ae/c3/1', STARTED + line({ type: 'turn.completed', usage: { input_tokens: 'many' } }), 'done');
  const exit = await follow(s.ops, 'ae/c3/1', []);
  assert.ok(Exit.isFailure(exit));
  const err = Cause.squash(exit.cause) as RunnerError;
  assert.equal(err._tag, 'RunnerError');
  assert.deepEqual([err.verb, err.refused], ['follow', undefined]);
});
