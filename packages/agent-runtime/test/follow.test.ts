/**
 * A `claude -p` job followed live (`RunnerOps.follow`, `followOf`): its run file, the stdout its worker keeps whole and its
 * transcript written by the test as the worker and Claude Code write them, and what a follower is handed read back in order. And what the
 * engine's own `follow` and `transcript` hand on of a session given a secret: its value masked, though it comes in two pieces.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit, Stream } from 'effect';
import { detachedOps } from '../src/harness/detached/detached.ts';
import { keepOnce, outputFilesAt } from '../src/harness/detached/kept-once.ts';
import { claudeJob } from '../src/harness/claude/code.ts';
import type { RunnerError } from '../src/harness/error.ts';
import { claudeTranscriptEvents } from '../src/harness/claude/transcript.ts';
import type { Followed, TranscriptEvent } from '../src/harness/seam.ts';
import { Engine as EngineService } from '../src/index.ts';
import { builtEngine } from './engine.ts';
import { asyncOps } from './promise-runner.ts';
import { scratch } from 'test-kit/scratch';
import { bell, until, WAITED } from '../src/waits/index.ts';
import { outlived, story, teardowns } from 'test-kit/checkpoints';

const line = (o: object) => `${JSON.stringify(o)}\n`;
const event = (e: object) => line({ type: 'stream_event', event: e, session_id: 'sid-1' });
const delta = (index: number, text: string) => event({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } });
const said = (uuid: string, text: string) => ({
  type: 'assistant',
  uuid,
  timestamp: '2026-10-07T12:00:00.000Z',
  message: { id: 'msg_1', role: 'assistant', content: [{ type: 'text', text }] },
});

/** A job `name` as its worker leaves it in a store of its own, in `state`, its stdout `out`, and the reader of its transcript `file`. */
const job = (name: string, out: string, state = 'working') => {
  const dir = scratch('ae-follow-');
  const runs = path.join(dir, 'runs', 'claude');
  fs.mkdirSync(runs, { recursive: true });
  const base = path.join(runs, name.replace(/[^a-zA-Z0-9]+/g, '_'));
  const file = path.join(dir, 'sid-1.jsonl');
  const setState = (s: string) =>
    fs.writeFileSync(
      `${base}.json`,
      JSON.stringify({ name, state: s, pid: 999999, nativeId: 'sid-1', logFile: `${base}.log`, heartbeatAt: new Date().toISOString() }),
    );
  setState(state);
  fs.writeFileSync(`${base}.stdout`, out);
  const ops = detachedOps({ ...claudeJob, transcript: { file: () => file, events: claudeTranscriptEvents } }, dir);
  return {
    ops,
    setState,
    stdout: (s: string) => fs.appendFileSync(`${base}.stdout`, s),
    transcript: (o: object) => fs.appendFileSync(file, line(o)),
    once: () => {
      const files = outputFilesAt(base);
      fs.copyFileSync(files.stdout, files.log);
      fs.writeFileSync(files.stderr, '');
      return keepOnce(files, { writer: 'Ended', inParts: false })?.word;
    },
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

const OPENED = line({ type: 'system', subtype: 'init', session_id: 'sid-1' }) + event({ type: 'message_start', message: { id: 'msg_1' } });

/** The `RunnerError` a follow of `name` through `ops` failed with: a failure, never a refusal to stream. */
const followFailure = async (ops: ReturnType<typeof detachedOps>, name: string) => {
  const exit = await follow(ops, name, []);
  assert.ok(Exit.isFailure(exit));
  const err = Cause.squash(exit.cause) as RunnerError;
  assert.equal(err._tag, 'RunnerError');
  assert.deepEqual([err.verb, err.refused], ['follow', undefined], 'no refusal to stream: the follow failed');
};

describe('a job is followed live to its end, and followed again once settled', WAITED, () => {
  const outer = outlived();
  let j!: ReturnType<typeof job>;
  let ended!: ReturnType<typeof follow>;
  beforeAll(() => {
    const t = teardowns();
    j = job('ae/f1/1', OPENED + event({ type: 'content_block_start', index: 0 }) + delta(0, 'Riv'));
    j.transcript({ type: 'user', uuid: 'u-1', timestamp: '2026-10-07T11:59:59.000Z', message: { role: 'user', content: 'Say it.' } });
    return t.end;
  });
  const s = story(test);
  const got: Followed[] = [];
  s.test('a followed job says its state and the text so far', async () => {
    ended = follow(j.ops, 'ae/f1/1', got);
    await until(
      outer,
      () => got.length >= 2,
      () => `the state and the text so far: ${JSON.stringify(got)}`,
      { bell: rung },
    );
    assert.deepEqual(got, [
      { kind: 'state', state: 'working' },
      { kind: 'partial', key: 'msg_1:0', text: 'Riv', append: false, last: false },
    ]);
  });
  s.test('then each piece once and in order, though its run file is rewritten between them', async () => {
    j.stdout(delta(0, 'ers'));
    j.setState('working');
    j.stdout(delta(0, ' run.') + event({ type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 's' } }));
    await until(
      outer,
      () => got.length >= 4,
      () => `each piece: ${JSON.stringify(got)}`,
      { bell: rung },
    );
    assert.deepEqual(
      got.filter((m) => m.kind !== 'events'),
      [
        { kind: 'state', state: 'working' },
        { kind: 'partial', key: 'msg_1:0', text: 'Riv', append: false, last: false },
        { kind: 'partial', key: 'msg_1:0', text: 'ers', append: true, last: false },
        { kind: 'partial', key: 'msg_1:0', text: ' run.', append: true, last: false },
      ],
      'each piece once, in order, the state not said again for a rewrite of the run file',
    );
  });
  s.test(
    'what it printed last is said once though its stdout goes before the follower reads it: the rest is read out of the log',
    async () => {
      j.stdout(line(said('a-1', 'Rivers run.')) + event({ type: 'content_block_stop', index: 0 }));
      assert.equal(j.once(), 'Once');
      await until(
        outer,
        () => got.some((m) => m.kind === 'partial' && m.last),
        () => `the end of the text: ${JSON.stringify(got)}`,
        { bell: rung },
      );
      assert.deepEqual(
        got.filter((m) => m.kind === 'partial').map((m) => m.text),
        ['Riv', 'ers', ' run.', ''],
      );
    },
  );
  s.test('then each whole event of its transcript once, and it ends when it settles', async () => {
    j.transcript(said('a-1', 'Rivers run.'));
    await until(
      outer,
      () => got.some((m) => m.kind === 'events'),
      () => `the whole message: ${JSON.stringify(got)}`,
      { bell: rung },
    );
    j.setState('done');
    assert.ok(Exit.isSuccess(await ended), 'ends once the job settles');
    const events = got.find((m) => m.kind === 'events');
    assert.deepEqual(
      got.map((m) => (m.kind === 'events' ? { kind: 'events', ids: m.events.map((e) => e.id) } : m)),
      [
        { kind: 'state', state: 'working' },
        { kind: 'partial', key: 'msg_1:0', text: 'Riv', append: false, last: false },
        { kind: 'partial', key: 'msg_1:0', text: 'ers', append: true, last: false },
        { kind: 'partial', key: 'msg_1:0', text: ' run.', append: true, last: false },
        { kind: 'partial', key: 'msg_1:0', text: '', append: true, last: true },
        { kind: 'events', ids: ['a-1:0'] },
        { kind: 'state', state: 'completed' },
      ],
      'the prompt written before the follow is not said: a reader of the transcript reads it',
    );
    assert.equal(events?.kind === 'events' && events.events[0]?.text, 'Rivers run.');
  });
  s.test('a job followed once it has settled says its state alone, and ends', async () => {
    const again: Followed[] = [];
    assert.ok(Exit.isSuccess(await follow(j.ops, 'ae/f1/1', again)));
    assert.deepEqual(again, [{ kind: 'state', state: 'completed' }]);
  });
});

test("the engine's follow and transcript mask a secret's value: over two pieces of a text, and in an event's words, input and result", async () => {
  const VALUE = 'the-value-followed';
  const at = '2026-10-07T12:00:00.000Z';
  const events: TranscriptEvent[] = [
    { id: 'a-1', at, role: 'assistant', kind: 'text', text: `I used ${VALUE}.` },
    { id: 'a-2', at, role: 'assistant', kind: 'tool_use', tool: { name: 'Bash', input: { command: `curl ${VALUE}`, tries: 2 } } },
    { id: 'u-1', at, role: 'user', kind: 'tool_result', result: { text: `sent ${VALUE}`, isError: false } },
  ];
  const piece = (key: string, text: string, append: boolean, last = false) => ({ kind: 'partial', key, text, append, last }) as const;
  const moments: Followed[] = [
    { kind: 'state', state: 'working' },
    piece('m:0', `I used ${VALUE.slice(0, 6)}`, false),
    piece('m:0', `${VALUE.slice(6)}. And the`, true),
    piece('m:0', '', true, true),
    piece('m:1', `Again ${VALUE.slice(0, 6)}`, false),
    piece('m:1', `Again ${VALUE} `, false),
    { kind: 'events', events, cursor: 'c-1' },
    { kind: 'state', state: 'completed' },
  ];
  let started = '';
  const hand = {
    ...asyncOps({
      async spawn(r) {
        started = r.name;
      },
      async observe() {
        return new Map(started ? [[started, { sessionId: started, state: 'working' as const }]] : []);
      },
      async stop() {},
      async logs() {
        return '';
      },
      async transcript() {
        return { events, cursor: 'c-1' };
      },
    }),
    follow: () => Stream.fromIterable(moments),
  };
  const engine = builtEngine(EngineService.layer({ root: scratch('ae-follow-masked-'), harnesses: { hand }, secrets: () => VALUE }));
  const id = await Effect.runPromise(engine.file({ brief: 'b', cwd: '/', harness: 'hand', config: { secretEnv: { S: 'one' } } }));
  await Effect.runPromise(engine.tick());
  const masked = [
    { id: 'a-1', at, role: 'assistant', kind: 'text', text: 'I used ***.' },
    { id: 'a-2', at, role: 'assistant', kind: 'tool_use', tool: { name: 'Bash', input: { command: 'curl ***', tries: 2 } } },
    { id: 'u-1', at, role: 'user', kind: 'tool_result', result: { text: 'sent ***', isError: false } },
  ];
  assert.deepEqual((await Effect.runPromise(engine.transcript(id))).events, masked);
  const stream = await Effect.runPromise(engine.follow(id));
  const got = await Effect.runPromise(Stream.runCollect(stream ?? Stream.empty));
  assert.deepEqual(
    [...got],
    [
      { kind: 'state', state: 'working' },
      piece('m:0', 'I used ', false),
      piece('m:0', '***. And ', true),
      piece('m:0', 'the', true, true),
      piece('m:1', 'Again ', false),
      piece('m:1', 'Again *** ', false),
      { kind: 'events', events: masked, cursor: 'c-1' },
      { kind: 'state', state: 'completed' },
    ],
  );
});

describe('REFUSED: a follow of a job fails, naming what to fix', () => {
  test('a job whose stdout says a piece of text under no number fails the follow, naming the line, its field and the schema', async () => {
    const j = job(
      'ae/f2/1',
      OPENED + event({ type: 'content_block_delta', index: 'one', delta: { type: 'text_delta', text: 'x' } }),
      'done',
    );
    await followFailure(j.ops, 'ae/f2/1');
  });
  test('a name with no run is not followed', async () => {
    const j = job('ae/f4/1', '');
    await followFailure(j.ops, 'ae/f4/2');
  });
});
