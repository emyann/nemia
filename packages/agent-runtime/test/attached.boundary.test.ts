/**
 * Claude Code attached on the Agent SDK, against a stand-in CLI (`fixtures/stand-in-claude.ts`) the SDK spawns as it would Claude
 * Code. It pins the protocol the SDK speaks to its CLI: an SDK update that moves it fails here first.
 *
 * Two stories of a long-lived attached request (`restartPolicy: 'Always'`), which runs here by the runtime's own rule: one session
 * walked through its life — started on Claude Code's own system prompt with the agent's appended as text on the `initialize`
 * request, the claude.ai bridge opened at init, a turn's end that is not the session's end, words that begin a turn of
 * their own, an interrupt that never fails it, words said while a turn runs, an interrupt asked by another process honoured on the
 * next look and one that came too late dropped, then let go between turns and resumed by the next holder under the same Claude
 * Code id, its bridge re-attached — and one asked for no bridge, whose words said into a call's turn are folded into it.
 *
 * A story of a job-road session spawned as its task asked: its prompt, its servers riding the child's argv as inline JSON with the
 * window a key of the one settings object, its parent's cost left out, a call that would ask a person denied in the holder; and one
 * of an engine that holds nothing reaching the session another holds, by its words and its stop.
 *
 * Tables of what each row builds alone: a look at a run file; the next holder taking up a session left behind (parked, cut at the
 * bound, its holder dead mid-call, its holder's pid or its Claude Code's pid taken by another process since); a drain, and whom it
 * holds; a let-go, and its bound; a spawn whose options are refused, which leaves no run file. Kept focused, each a race of its own:
 * a call held at its hook as the holder lets go, and a denial journalled while the attempt is at work.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import { Effect, Exit, Logger, Scope } from 'effect';
import { attachedSessions, letGoOf, type Attached } from '../src/harness/claude/attached.ts';
import { IMAGE } from '../src/harness/image.ts';
import { alive, processStart } from '../src/process/alive.ts';
import {
  attachedStateOf,
  crashNote,
  CARRY_ON,
  filesOf,
  putDrain,
  thisHolder,
  type AttachedRun,
} from '../src/harness/claude/attached-file.ts';
import { fold, idleOf, type Event, type Sighting } from '../src/core/index.ts';
import { cutWords } from '../src/core/restart.ts';
import { holderDrainFile, liftSessionDrain, putSessionDrain } from '../src/core/engine/drain.ts';
import { respawning } from '../src/core/domain.ts';
import { purseOf } from '../src/core/clock.ts';
import { instantNow } from '../src/core/engine/now.ts';
import type { Live } from '../src/harness/claude/attached-session.ts';
import { claudeCodeOps } from '../src/harness/claude/code.ts';
import { hostBackend } from '../src/harness/host.ts';
import { handedFileOf } from '../src/harness/mcp-handed.ts';
import { holdToken, tokenFileOf } from '../src/harness/mcp-token.ts';
import type { SpawnRequest } from '../src/harness/seam.ts';
import { Engine } from '../src/index.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { sdkArgGiven, sdkArgValue } from './sdk-argv.ts';
import { until, WAITED, type Waiter } from '../src/waits/index.ts';
import { holder, inCall, kept, lines, NAME, place, plantRun, run, STAND_IN } from './attached-held.ts';

/**
 * How many results the session's capture holds, as its holder wrote them: each is written in the same take as the run file it leaves
 * behind, so a test that reads one reads the state it left.
 */
const resultsOf = (root: string) => {
  const out = filesOf(root, NAME).out;
  if (!fs.existsSync(out)) return 0;
  return fs
    .readFileSync(out, 'utf8')
    .split('\n')
    .filter(Boolean)
    .filter((l) => (JSON.parse(l) as { type?: string }).type === 'result').length;
};

/** A long-lived task filed and its one attempt in flight, as its journal folds: what `decide` reads a sighting against. */
const LONG_LIVED: readonly Event[] = [
  {
    kind: 'filed',
    at: '2026-01-01T00:00:00.000Z',
    brief: 'be there',
    cwd: '/r',
    harness: 'claude',
    restartPolicy: 'Always',
  },
  { kind: 'starting', at: '2026-01-01T00:00:01.000Z', attempt: 1 },
  { kind: 'spawned', at: '2026-01-01T00:00:02.000Z', attempt: 1 },
];

/** What `decide` makes of the sighting `s` of a long-lived task: whether its session is idle, and whether its harness is taking it up. */
const read = (s: Sighting) => ({ idle: idleOf(fold('t1', LONG_LIVED), s), respawning: respawning(fold('t1', LONG_LIVED), s) });

/** Waits until the session's run file says it is idle between turns. */
const idle = (t: Waiter, root: string, why = 'the session idle between turns') =>
  until(t, () => run(root)?.state === 'idle' && run(root)!, why, { everyMs: 50 });

/** The control requests the SDK sent the stand-in, each with what it carried. */
const taken = (dir: string) =>
  lines(dir, 'taken.jsonl') as { subtype: string | null; reattach_session_id?: string; keep_session_on_exit?: boolean }[];

/** How many `interrupt` control requests the SDK sent the stand-in. */
const interrupts = (dir: string) => taken(dir).filter((r) => r.subtype === 'interrupt').length;

/** What the stand-in's session said it was handed, as text. */
const saidIn = (dir: string) => lines(dir, 'said.jsonl') as string[];

/** The sighting of the session the holder `h` looks at. */
const sighted = async (h: { attached: Attached }) => (await Effect.runPromise(h.attached.ops.observe)).get(NAME);

/**
 * A session left parked under `root`, its capture holding one result for each running total of `totals` as Claude Code prints them,
 * and what it resumed from carried where `carried` is given.
 */
const leftBehind = (root: string, request: SpawnRequest, totals: number[], carried?: { costUsd: number }) => {
  const result = (total: number) => ({ type: 'result', subtype: 'success', is_error: false, session_id: 'left', total_cost_usd: total });
  fs.mkdirSync(path.dirname(filesOf(root, NAME).out), { recursive: true });
  fs.writeFileSync(filesOf(root, NAME).out, totals.map((n) => `${JSON.stringify(result(n))}\n`).join(''));
  plantRun(root, {
    name: NAME,
    state: 'parked',
    owner: process.pid,
    startedAt: new Date().toISOString(),
    sessionId: 'left',
    ...(carried ? { carried } : {}),
    request: { ...request, brief: undefined },
  });
};

/** The spend cap the session's run file keeps on its request. */
const capKept = (root: string) => (run(root)?.request.config as { budgetUsd?: number } | undefined)?.budgetUsd;

/** A process that idles until killed, in a group of its own: what takes a pid a run file names. */
const squatter = (t: TestContext) => {
  const p = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', detached: true });
  t.onTestFinished(() => void (p.pid && alive(p.pid) && process.kill(-p.pid, 'SIGKILL')));
  return p.pid!;
};

describe('a long-lived attached session takes turns, is interrupted, parks between turns and resumes under the next holder', WAITED, () => {
  let prompt!: string;
  let root!: string;
  let dir!: string;
  let request!: ReturnType<typeof kept>['request'];
  let first!: { attached: Attached; said: string[]; close: () => Promise<void> };
  let firstHeld!: boolean;
  let second!: Awaited<ReturnType<typeof holder>> | undefined;
  let bridgeSessionId!: string | undefined;
  beforeAll(async () => {
    const t = teardowns();
    prompt = path.join(scratch('ae-attached-kept-prompt-'), 'agent.md');
    fs.writeFileSync(prompt, 'you are the agent');
    ({ root, dir, request } = kept({ hold: true, output: {} }, { claude: { remoteControl: true, appendSystemPromptFile: prompt } }));
    first = await holder(root);
    firstHeld = true;
    t.onTestFinished(async () => {
      end();
      if (firstHeld) await first.close();
      await second?.close();
    });
    return t.end;
  });
  const s = story(test);
  const end = () => fs.writeFileSync(path.join(dir, 'end'), '');
  const say = (h: Awaited<ReturnType<typeof holder>>, words: string) =>
    Effect.runPromise(h.attached.ops.say!({ name: NAME, sessionId: NAME }, words));
  let sessionId = '';
  s.test("it is started on Claude Code's own system prompt, the agent's appended as text and never as a flag", async (st) => {
    await Effect.runPromise(first.attached.ops.spawn(request));
    const init = await until(
      st,
      () => lines(dir, 'initialize.jsonl')[0] as { systemPrompt?: unknown; appendSystemPrompt?: unknown } | undefined,
      'the SDK sent an initialize request',
      { everyMs: 50 },
    );
    assert.equal(
      init.systemPrompt,
      undefined,
      `the preset sends no prompt of ours, so Claude Code renders its own; it sent ${JSON.stringify(init.systemPrompt)}`,
    );
    assert.equal(
      init.appendSystemPrompt,
      'you are the agent',
      "the agent's own prompt is appended on the initialize request (`sdk.d.ts:5555`), as its text and not its file's path",
    );
    const [argv] = lines(dir, 'argv.jsonl') as string[][];
    assert.ok(!argv.includes('--append-system-prompt-file'), "the prompt is no flag: the SDK carries it in the session's init");
    assert.ok(!argv.includes('--system-prompt'), "no prompt of ours is spawned: the preset is Claude Code's own");
  });
  s.test(
    'the claude.ai bridge it asked for is opened at init, while its first turn still runs, kept past its process, its link sighted',
    async (st) => {
      const bridged = await until(st, () => run(root)?.bridge?.url && run(root)!, 'the bridge opened', { everyMs: 50 });
      assert.equal(bridged.bridge?.bridgeSessionId, 'cse_stand-in-session');
      assert.equal(bridged.bridge?.url, 'https://claude.ai/s/cse_stand-in-session');
      assert.equal(bridged.bridge?.environmentId, 'env-stand-in');
      assert.equal(bridged.bridge?.epoch, 1);
      bridgeSessionId = bridged.bridge?.bridgeSessionId;
      await until(st, () => run(root)?.bridge?.state === 'connected', 'the bridge connected, as its stream said', { everyMs: 50 });
      assert.equal(run(root)?.state, 'working', 'opened at init: its first turn is still held');
      const asks = taken(dir).filter((r) => r.subtype === 'remote_control');
      assert.equal(asks.length, 1, 'one bridge control request');
      assert.equal(asks[0].keep_session_on_exit, true, 'a long-lived session keeps its claude.ai session past a process');
      assert.deepEqual(
        (await sighted(first))!.bridge,
        { url: 'https://claude.ai/s/cse_stand-in-session' },
        'its sighting carries the link',
      );
    },
  );
  s.test('its first turn ends without ending it: idle, held by this process, read by decide as open between turns', async (st) => {
    end();
    const firstIdle = await idle(st, root);
    assert.ok(firstIdle.sessionId, 'the idle run file keeps the session id a resume continues');
    sessionId = firstIdle.sessionId;
    const seen = (await sighted(first))!;
    assert.deepEqual(
      [seen.state, seen.held, seen.pid],
      ['input-required', true, process.pid],
      'its sighting says a person is waited on and this process holds it',
    );
    assert.deepEqual(read(seen), { idle: true, respawning: false }, 'and `decide` reads it as a session open between turns');
  });
  s.test('words said begin a turn of their own, written working as they are pushed, on the one Claude Code', async (st) => {
    await say(first, 'one more thing');
    assert.equal(run(root)?.state, 'working', 'the words it heard began a turn of their own, written as they were pushed');
    assert.equal(
      (await sighted(first))?.state,
      'working',
      'a session answering again is no session waiting on a person: its turn can be ended',
    );
    await until(st, () => saidIn(dir).includes('one more thing'), 'the second turn heard', { everyMs: 50 });
    assert.deepEqual(saidIn(dir), ['do the work', 'one more thing'], 'one session, two turns');
    assert.equal(lines(dir, 'argv.jsonl').length, 1, 'and one Claude Code, never restarted between them');
  });
  s.test('an interrupt ends the turn and never the session: idle under the same id, one interrupt request sent', async (st) => {
    await Effect.runPromise(first.attached.ops.interrupt!({ name: NAME, sessionId: NAME }));
    const cut = await idle(st, root, 'the interrupted turn ended');
    assert.equal(cut.state, 'idle', 'an `error_during_execution` result ends the turn, not the session');
    assert.equal((await sighted(first))?.state, 'input-required');
    assert.equal(cut.sessionId, sessionId, 'the same session, interrupted');
    assert.equal(interrupts(dir), 1, 'one interrupt control request, and one only');
  });
  s.test('words said while a turn runs leave it answering until the turn that answered them ends', async (st) => {
    await say(first, 'carry on then');
    await say(first, 'and this too');
    await until(st, () => saidIn(dir).length === 4, 'the words it heard are worked as a turn of their own', { everyMs: 50 });
    const before = resultsOf(root);
    end();
    await until(st, () => resultsOf(root) === before + 1, 'the turn ended, with a result that did not name the words', {
      everyMs: 50,
    });
    assert.equal(run(root)?.state, 'working', 'the turn ended, and the words it did not answer leave the session answering');
    assert.equal(
      (await sighted(first))?.state,
      'working',
      'so its sighting says a turn of it can still be ended, never that it waits on a person',
    );
    end();
    const after = await idle(st, root, 'and it is idle once the turn that answered them ends');
    assert.ok(saidIn(dir).includes('carry on then'), 'the turn after the interrupt heard the words');
    assert.equal(after.sessionId, sessionId, 'the same session answered after the interrupt');
  });
  s.test("an interrupt asked by another process is honoured on the holder's next look, and its file goes", async (st) => {
    await say(first, 'one last turn');
    await until(st, () => saidIn(dir).includes('one last turn'), 'the next turn heard', { everyMs: 50 });
    const other = claudeCodeOps({ root }, attachedSessions(root, STAND_IN));
    await Effect.runPromise(other.interrupt({ name: NAME, sessionId: NAME }));
    assert.ok(fs.existsSync(filesOf(root, NAME).interrupt), 'a process that holds nothing leaves the ask on a file of its own');
    await until(
      st,
      async () => {
        await sighted(first);
        return run(root)?.state === 'idle';
      },
      "the holder's look honoured the ask",
      { everyMs: 50 },
    );
    assert.equal(fs.existsSync(filesOf(root, NAME).interrupt), false, 'the ask goes once the request was sent');
    assert.equal(interrupts(dir), 2, 'the ask was sent as one interrupt control request');
    const refused = await Effect.runPromise(Effect.flip(other.interrupt({ name: NAME, sessionId: NAME })));
    assert.equal(refused._tag, 'RunnerError', 'and an idle session has no turn to end');
  });
  s.test("REFUSED: an ask that reached the file after its turn ended is dropped on the holder's look, never kept", async () => {
    fs.writeFileSync(filesOf(root, NAME).interrupt, '4242');
    await sighted(first);
    assert.equal(fs.existsSync(filesOf(root, NAME).interrupt), false, 'the ask goes: there is no turn to end');
    assert.equal(interrupts(dir), 2, 'and nothing was asked of the session, so its next turn runs to its own end');
  });
  s.test('let go between turns, it is parked, and the next holder resumes it under the same Claude Code id', async (st) => {
    firstHeld = false;
    await first.close();
    assert.equal(run(root)?.state, 'parked', 'a session let go between turns is parked for the next holder');
    const parked = run(root)!;
    const { epoch, ...bridgeKept } = parked.bridge!;
    assert.notEqual(epoch, undefined, 'the parked run file keeps the bridge the first holder opened');
    plantRun(root, { ...parked, bridge: bridgeKept });
    second = await holder(root);
    await sighted(second);
    await until(st, () => lines(dir, 'argv.jsonl').length === 2, 'the next holder started its Claude Code', { everyMs: 50 });
    const [, argv] = lines(dir, 'argv.jsonl') as string[][];
    assert.ok(argv.includes(`--resume=${sessionId}`), 'resumed by its own id');
    end();
    const after = await idle(st, root, 'the resumed session idle again');
    assert.equal(after.sessionId, sessionId, 'the same Claude Code session, resumed');
    assert.equal(after.carried?.costUsd ?? null, null, 'and a session resumed by its own holder carries nothing of a parent');
    await say(second, 'and now this');
    await until(st, () => saidIn(dir).includes('and now this'), 'and she answers the next words', { everyMs: 50 });
  });
  s.test('the resume re-attaches the claude.ai session its run file kept', async (st) => {
    const asked = await until(
      st,
      () => taken(dir).filter((r) => r.subtype === 'remote_control')[1],
      'the bridge asked for again by the next holder',
      { everyMs: 50 },
    );
    assert.ok(bridgeSessionId, 'the first holder kept a claude.ai session');
    assert.equal(asked.reattach_session_id, bridgeSessionId, 'the request names the kept claude.ai session, not a new one');
    const again = await until(st, () => run(root)?.bridge?.epoch !== undefined && run(root)!, 'the bridge opened again', {
      everyMs: 50,
    });
    assert.equal(again.bridge?.bridgeSessionId, bridgeSessionId, 'the kept claude.ai session is re-attached');
  });
});

test(
  'an attached job that asked for the bridge opens it at init, before its result: one request, closed with the job, its link sighted',
  WAITED,
  async (t) => {
    const { root, dir, request } = place({ hold: true, output: {} }, { claude: { remoteControl: true } });
    t.onTestFinished(() => fs.writeFileSync(path.join(dir, 'end'), ''));
    const h = await holder(root);
    t.onTestFinished(h.close);
    await Effect.runPromise(h.attached.ops.spawn(request));
    const bridged = await until(t, () => run(root)?.bridge?.url && run(root)!, 'the bridge opened', { everyMs: 50 });
    assert.equal(bridged.state, 'working', 'before its result: its one turn is still held');
    const asks = taken(dir).filter((r) => r.subtype === 'remote_control');
    assert.equal(asks.length, 1, 'one bridge control request');
    assert.equal(asks[0].keep_session_on_exit, false, "a job's claude.ai session closes with it");
    assert.equal(asks[0].reattach_session_id, undefined, 'and names none to re-attach');
    assert.deepEqual((await sighted(h))?.bridge, { url: 'https://claude.ai/s/cse_stand-in-session' }, 'its sighting carries the link');
  },
);

describe('a long-lived session asked for no bridge folds words said into its call’s turn, one result answering both', WAITED, () => {
  let root!: string;
  let dir!: string;
  let request!: ReturnType<typeof kept>['request'];
  let h!: { attached: Attached; said: string[]; close: () => Promise<void> };
  beforeAll(async () => {
    const t = teardowns();
    ({ root, dir, request } = kept({ hold: true, fold: true, output: {} }));
    h = await holder(root);
    t.onTestFinished(h.close);
    return t.end;
  });
  const s = story(test);
  s.test('words folded into the turn in flight are answered by its one result, which leaves the session idle', async (st) => {
    await Effect.runPromise(h.attached.ops.spawn(request));
    await until(st, () => run(root)?.sessionId, 'the session started its first turn', { everyMs: 50 });
    await Effect.runPromise(h.attached.ops.say!({ name: NAME, sessionId: NAME }, 'and this too'));
    assert.equal(run(root)?.state, 'working', 'the words it heard are a turn of its own until a result says otherwise');
    assert.deepEqual(
      await until(st, () => saidIn(dir).length === 2 && saidIn(dir), 'the turn in flight heard the words', { everyMs: 50 }),
      ['do the work', 'and this too'],
      'both were said, into the turn in flight',
    );
    fs.writeFileSync(path.join(dir, 'end'), '');
    const results = await until(st, () => resultsOf(root) || undefined, 'the turn ended, with a result', { everyMs: 50 });
    assert.equal(results, 1, 'the words it folded in ended in the turn it folded them into, so one result answers both');
    assert.equal(run(root)?.state, 'idle', 'one result named both messages, so nothing of it is left unanswered');
  });
  s.test('a request that asks for no bridge never sends the bridge control request', () => {
    assert.deepEqual(
      taken(dir).map((r) => r.subtype),
      ['initialize'],
      'the SDK asked it to initialize and nothing else',
    );
    assert.equal(run(root)?.bridge, undefined, 'and its run file says nothing of a bridge');
  });
});

describe('a look at a run file: the harness’s words translated, a non-holder adopting nothing, a holder gone said not held', WAITED, () => {
  test('attachedStateOf: idle is input-required, parked is working, every other state is itself', () => {
    const of = (state: AttachedRun['state']) =>
      attachedStateOf({ name: NAME, state, owner: 1, startedAt: '2026-01-01T00:00:00.000Z', request: {} });
    assert.equal(of('idle'), 'input-required', 'a long-lived session between turns waits on a person');
    assert.equal(of('parked'), 'working', 'a session let go is taken up on the next look');
    assert.deepEqual((['working', 'completed', 'failed', 'canceled'] as const).map(of), ['working', 'completed', 'failed', 'canceled']);
  });
  test('a non-holder sees an orphaned session at work and adopts nothing', async () => {
    const { root, dir, request } = place({});
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'left-alone',
      request: { ...request, brief: undefined },
    });
    const attached = attachedSessions(root, STAND_IN);
    const ops = claudeCodeOps({ root }, attached);
    assert.equal((await Effect.runPromise(ops.observe)).get(NAME)?.state, 'working');
    assert.deepEqual(lines(dir, 'argv.jsonl'), [], 'no session was started');
    assert.equal(run(root)?.state, 'parked');
    assert.equal(attached.holding(), false);
  });
  test('a long-lived session whose holder is gone says its process is not held, so decide reads it as one being taken up', async () => {
    const { root, request } = kept({ output: {} });
    plantRun(root, {
      name: NAME,
      state: 'idle',
      owner: 2_147_483_600,
      ownerStart: 'a holder long gone',
      startedAt: new Date().toISOString(),
      sessionId: 'left-idle',
      request: { ...request, brief: undefined },
    });
    const seen = (await Effect.runPromise(attachedSessions(root, STAND_IN).ops.observe)).get(NAME)!;
    assert.deepEqual([seen.state, seen.held, seen.pid], ['input-required', false, undefined]);
    assert.deepEqual(read(seen), { idle: false, respawning: true }, 'never idle, so no end of it is recorded under its feet');
  });
  test('a holder’s first look at an idle orphan says the file as written, as a non-holder does, and then takes it up', async (rt) => {
    const { root, request } = kept({ output: {} });
    plantRun(root, {
      name: NAME,
      state: 'idle',
      owner: 2_147_483_600,
      ownerStart: 'a holder long gone',
      startedAt: new Date().toISOString(),
      sessionId: 'left-idle',
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    try {
      const seen = (await sighted(h))!;
      assert.deepEqual([seen.state, seen.held, seen.pid], ['input-required', false, undefined]);
      assert.deepEqual(read(seen), { idle: false, respawning: true });
      await until(rt, () => run(root)?.owner === process.pid, 'the holder took the orphan up', { everyMs: 50 });
    } finally {
      await h.close();
    }
  });
  test('a spawn of an attempt whose run file stands is not refused: its Claude Code runs again and the file is its holder’s, started anew', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    const startedAt = '2020-01-01T00:00:00.000Z';
    plantRun(root, { name: NAME, state: 'completed', owner: process.pid, startedAt, request: {} });
    const h = await holder(root);
    try {
      await Effect.runPromise(h.attached.ops.spawn(request));
      await until(rt, () => lines(dir, 'argv.jsonl').length === 1 && run(root)?.startedAt !== startedAt, 'the session started again', {
        everyMs: 50,
      });
      assert.equal(run(root)?.owner, process.pid);
    } finally {
      await h.close();
    }
  });
});

describe(
  'a session is spawned as its task asked: its prompt, its servers and window, its parent’s cost left out, a call that would ask denied',
  WAITED,
  () => {
    let prompt!: string;
    let root!: string;
    let dir!: string;
    let request!: SpawnRequest;
    let stale!: string;
    let h!: { attached: Attached; said: string[]; close: () => Promise<void> };
    let seen!: Sighting | undefined;
    beforeAll(async () => {
      const t = teardowns();
      prompt = path.join(scratch('ae-attached-prompt-'), 'agent.md');
      fs.writeFileSync(prompt, 'you are the agent');
      ({ root, dir, request } = place(
        { ask: 'Write', output: {}, cost: 0.4 },
        {
          claude: { appendSystemPromptFile: prompt },
          contextTokens: 150_000,
          mcp: { probe: { command: 'probe-server', args: ['--once'] } },
        },
      ));
      stale = filesOf(root, NAME).mcp;
      fs.mkdirSync(path.dirname(stale), { recursive: true });
      fs.writeFileSync(stale, JSON.stringify({ mcpServers: { gone: { command: 'a server it was not given' } } }));
      plantRun(root, {
        name: parent,
        state: 'completed',
        owner: process.pid,
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        sessionId: 'parent-session',
        request: {},
      });
      fs.writeFileSync(filesOf(root, parent).out, `${JSON.stringify(result)}\n`);
      h = await holder(root);
      t.onTestFinished(h.close);
      return t.end;
    });
    const s = story(test);
    const parent = 'ae/t0/1';
    const result = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      session_id: 'parent-session',
      num_turns: 1,
      total_cost_usd: 0.25,
    };
    s.test('it runs to its end, resumed from its parent', async (st) => {
      await Effect.runPromise(h.attached.ops.spawn({ ...request, resumeFrom: 'parent-session' }));
      seen = await until(
        st,
        async () => {
          const got = await sighted(h);
          return got?.state === 'completed' && got;
        },
        'the session completed',
        { everyMs: 50 },
      );
    });
    s.test("it is started on Claude Code's own system prompt, the agent's appended to it", () => {
      const [init] = lines(dir, 'initialize.jsonl') as { systemPrompt?: unknown; appendSystemPrompt?: unknown }[];
      assert.ok(init, 'the SDK sent an initialize request');
      assert.equal(
        init.systemPrompt,
        undefined,
        `the preset sends no prompt of ours, so Claude Code renders its own; it sent ${JSON.stringify(init.systemPrompt)}`,
      );
      assert.equal(init.appendSystemPrompt, 'you are the agent', "the agent's own prompt is appended on the initialize request");
      const [argv] = lines(dir, 'argv.jsonl') as string[][];
      assert.ok(!argv.includes('--append-system-prompt-file'), "the prompt is no longer a flag: the SDK carries it in the session's init");
      assert.ok(!argv.includes('--system-prompt'), "no prompt of ours is spawned: the preset is Claude Code's own");
    });
    s.test('its servers ride the initialize request, never the child’s argv, strict, and the window rides the settings', () => {
      const [argv] = lines(dir, 'argv.jsonl') as string[][];
      const [init] = lines(dir, 'initialize.jsonl') as { mcpServers?: unknown; settings?: unknown }[];
      assert.deepEqual(
        init?.mcpServers,
        { probe: { command: 'probe-server', args: ['--once'] } },
        'the servers themselves, on the initialize request, where their env and headers stay off the command line',
      );
      assert.ok(!argv.includes('--mcp-config'), 'and no --mcp-config on the argv');
      assert.ok(argv.includes('--strict-mcp-config'), '`strictMcpConfig` is still the fence');
      assert.equal(fs.existsSync(stale), false, 'a config an older runtime left under this name is cleared at the spawn, never read');
      assert.ok(!argv.includes('--autocompact'), 'the window is no flag of ours any more');
      assert.ok(
        !argv.some((a) => a === '--settings' || a.startsWith('--settings=')),
        'the settings are no flag: they ride the initialize request',
      );
      assert.deepEqual(
        init?.settings,
        { autoMemoryEnabled: false, autoCompactWindow: 150_000 },
        'it rides the one settings object, beside auto-memory off: `Settings.autoCompactWindow`, on the initialize request',
      );
    });
    s.test('its sighting says the mode its init line said it ran in, read off its capture as a job’s stream is', () => {
      const [argv] = lines(dir, 'argv.jsonl') as string[][];
      assert.equal(seen?.ranIn, sdkArgValue(argv, '--permission-mode'));
    });
    s.test("resuming another, it reports its own cost, its parent's left out", () => {
      assert.ok(Math.abs((seen?.usage?.costUsd ?? 0) - 0.15) < 1e-9, `its own cost, not ${seen?.usage?.costUsd}`);
    });
    s.test('a call that would ask a person is denied in the holder, and written as a denial', () => {
      const [asked] = lines(dir, 'answers.jsonl') as { answer: { behavior: string; message: string } }[];
      assert.equal(asked.answer.behavior, 'deny');
      assert.deepEqual(
        seen?.denials?.map((d) => d.tool),
        ['Write'],
      );
    });
  },
);

describe(
  'an engine that holds nothing reaches the session another holds: its words heard, refused to no session, its stop cancelling it',
  WAITED,
  () => {
    let root!: string;
    let dir!: string;
    let request!: SpawnRequest;
    let h!: { attached: Attached; said: string[]; close: () => Promise<void> };
    let other!: import('../src/index.ts').RunnerOps;
    beforeAll(async () => {
      const t = teardowns();
      ({ root, dir, request } = place({ hold: true, output: {} }));
      t.onTestFinished(() => fs.writeFileSync(path.join(dir, 'end'), ''));
      h = await holder(root);
      t.onTestFinished(h.close);
      other = claudeCodeOps({ root }, attachedSessions(root, STAND_IN));
      return t.end;
    });
    const s = story(test);
    s.test('words said by an engine that holds nothing reach the session its holder runs, each heard once', async (st) => {
      await Effect.runPromise(h.attached.ops.spawn(request));
      await until(st, () => run(root)?.sessionId, 'the session started', { everyMs: 50 });
      await Effect.runPromise(other.say!({ name: NAME, sessionId: NAME }, 'one more thing'));
      await until(
        st,
        async () => {
          await sighted(h);
          return saidIn(dir).includes('one more thing');
        },
        'the words heard',
        { everyMs: 50 },
      );
      await sighted(h);
      assert.deepEqual(saidIn(dir), ['do the work', 'one more thing'], 'each word heard once');
    });
    s.test('REFUSED: words to no session are refused', async () => {
      const refused = await Effect.runPromise(Effect.flip(h.attached.ops.say!({ name: 'ae/none/1', sessionId: 'ae/none/1' }, 'hello')));
      assert.equal(refused._tag, 'RunnerError');
    });
    s.test('a stop from an engine that holds nothing cancels the session its holder runs', async (st) => {
      await Effect.runPromise(other.stop(NAME));
      await until(st, async () => (await sighted(h))?.state === 'canceled', 'the session canceled', { everyMs: 50 });
    });
  },
);

/** The host's backend, said to wall, so a session is given what a walled one is with no wall on the machine. */
const walled = () => {
  const host = hostBackend();
  return { ...host, declared: { ...host.declared, walls: true } };
};

describe('the next holder takes up a session left behind: what it tells the session, and which process it kills', WAITED, () => {
  test('a parked session is resumed under the same id, told to carry on', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'the-same-session',
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    const seen = await until(
      rt,
      async () => {
        const got = await sighted(h);
        return got?.state === 'completed' && got;
      },
      'the resumed session completed',
      { everyMs: 50 },
    );
    assert.equal(seen.nativeId, 'the-same-session');
    const [argv] = lines(dir, 'argv.jsonl') as string[][];
    assert.ok(argv.includes('--resume=the-same-session'), 'the session is resumed by its own id');
    assert.ok(!argv.includes('--fork-session'), 'a resume continues the session, never forks it');
    assert.deepEqual(saidIn(dir), [CARRY_ON]);
    assert.deepEqual(seen.closeout, { payload: { done: 1 } });
  });
  test('a session whose run file names a token file of before is resumed on the one its server’s token is read from now', async (rt) => {
    const github = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'cid' } };
    const { root, dir, request } = place({ output: { done: 1 } }, { mcp: { github } });
    const grant = { accessToken: 'at', refreshToken: 'rt', expiresInSeconds: 28_800, refreshExpiresInSeconds: null };
    holdToken(root, 'github', github, grant, { tokenEndpoint: 'http://127.0.0.1:9/token', clientId: 'cid' });
    const record = tokenFileOf(root, 'github', github);
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'the-signed-in-session',
      request: { ...request, brief: undefined, mcpTokenFiles: { github: record } },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await until(rt, async () => (await sighted(h))?.state === 'completed', 'the resumed session completed', { everyMs: 50 });
    const [asked] = lines(dir, 'initialize.jsonl') as { mcpServers: { github: { headersHelper?: string } } }[];
    assert.ok(asked?.mcpServers.github.headersHelper?.endsWith(` '${handedFileOf(record)}'`));
  });
  test('a walled session taken up is handed the login’s copy worked out now, not the folder its run file names, and its transcript', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    const engine = scratch('ae-attached-engine-');
    vi.stubEnv('CLAUDE_CONFIG_DIR', engine);
    rt.onTestFinished(() => void vi.unstubAllEnvs());
    fs.mkdirSync(path.join(engine, 'projects', '-r'), { recursive: true });
    fs.writeFileSync(path.join(engine, 'projects', '-r', 'the-walled-session.jsonl'), '');
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'the-walled-session',
      request: { ...request, restartPolicy: 'Always', brief: undefined, credentialsFolder: '/old' },
    });
    const h = await holder(root, undefined, undefined, { backend: walled() });
    rt.onTestFinished(h.close);
    await sighted(h);
    await idle(rt, root);
    const env = JSON.parse(fs.readFileSync(path.join(dir, 'env.json'), 'utf8')) as NodeJS.ProcessEnv;
    assert.equal(env.CLAUDE_SECURESTORAGE_CONFIG_DIR, path.join(root, 'claude-login'));
    const own = path.join(filesOf(root, NAME).own, 'claude');
    assert.equal(env.CLAUDE_CONFIG_DIR, own);
    assert.deepEqual(fs.readdirSync(path.join(own, 'projects', '-r')), ['the-walled-session.jsonl']);
  });
  for (const row of [
    { what: 'started before it had a config folder of its own, in the host’s', own: false },
    { what: 'in the config folder of its own', own: true },
  ])
    test(`a walled session ${row.what} is read there, taken up with its conversation, and that taken back at its release`, async (rt) => {
      const { root, request } = place({ output: { done: 1 }, transcript: true });
      const sessionId = '5e551011-0000-4000-8000-0000000000c1';
      const harnessFolder = scratch('ae-attached-factory-');
      const sessionFolder = path.join(filesOf(root, NAME).own, 'claude');
      const recordIn = (folder: string) => path.join(folder, 'projects', 'stand-in', `${sessionId}.jsonl`);
      const said = { type: 'assistant', uuid: 'before', timestamp: new Date().toISOString() };
      const line = `${JSON.stringify({ ...said, message: { id: 'm', role: 'assistant', content: [{ type: 'text', text: 'before' }] } })}\n`;
      const ran = recordIn(row.own ? sessionFolder : harnessFolder);
      fs.mkdirSync(path.dirname(ran), { recursive: true });
      fs.writeFileSync(ran, line);
      plantRun(root, {
        name: NAME,
        state: 'parked',
        owner: process.pid,
        startedAt: new Date().toISOString(),
        sessionId,
        request: {
          ...request,
          restartPolicy: 'Always',
          brief: undefined,
          config: { ...request.config, harnessFolder },
          ...(row.own ? { sessionFolder } : {}),
        },
      });
      const h = await holder(root, undefined, undefined, { backend: walled() });
      rt.onTestFinished(h.close);
      const read = async () => (await Effect.runPromise(h.attached.ops.transcript!(NAME))).events.map((e) => e.text);
      assert.deepEqual(await read(), ['before']);
      await sighted(h);
      await until(rt, async () => (await read()).length === 2, 'the resumed session wrote on', { everyMs: 50 });
      assert.equal(fs.readFileSync(recordIn(sessionFolder), 'utf8').startsWith(line), true, 'it ran in a folder of its own');
      const release = Effect.exit(h.attached.ops.release!({ sessionId: NAME, state: 'canceled' }, {}));
      await Effect.runPromise(release);
      assert.equal(fs.existsSync(recordIn(sessionFolder)), true, 'nothing is taken of a session at work');
      await Effect.runPromise(h.attached.ops.stop(NAME));
      await until(rt, async () => (await sighted(h))?.state === 'canceled', 'the session canceled', { everyMs: 50 });
      await until(rt, async () => Exit.isSuccess(await Effect.runPromise(release)), 'the session released', { everyMs: 50 });
      assert.equal(fs.existsSync(sessionFolder), false);
      assert.deepEqual(await read(), ['before', 'Half a thought']);
      const byId = await Effect.runPromise(h.attached.ops.transcript!(sessionId, undefined, NAME));
      assert.deepEqual(
        byId.events.map((e) => e.text),
        ['before', 'Half a thought'],
        'asked by the id its end was recorded with, and its name',
      );
      assert.equal(fs.readFileSync(recordIn(harnessFolder), 'utf8').startsWith(line), true);
    });
  for (const row of [
    { what: 'a holder let go past its bound while it takes a session up starts nothing once the token is refreshed', letGoMs: 100 },
    { what: 'a holder let go while it takes a session up waits for the refresh it sent, and starts nothing', letGoMs: undefined },
  ])
    test(row.what, async (rt) => {
      const held: http.ServerResponse[] = [];
      const provider = http.createServer((_, response) => void held.push(response));
      await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
      rt.onTestFinished(() => new Promise<void>((resolve) => void provider.close(() => resolve())));
      const github = { type: 'http' as const, url: 'http://127.0.0.1:9/mcp', oauth: { clientId: 'cid' } };
      const { root, dir, request } = place({ output: { done: 1 } }, { mcp: { github } });
      const tokenEndpoint = `http://127.0.0.1:${(provider.address() as AddressInfo).port}/token`;
      const due = { accessToken: 'at-1', refreshToken: 'rt-1', expiresInSeconds: 60, refreshExpiresInSeconds: null };
      holdToken(root, 'github', github, due, { tokenEndpoint, clientId: 'cid' });
      const record = tokenFileOf(root, 'github', github);
      const refreshed = () => fs.readFileSync(record, 'utf8').includes('at-2') && !fs.existsSync(`${record}.lock`);
      plantRun(root, {
        name: NAME,
        state: 'parked',
        owner: process.pid,
        startedAt: new Date().toISOString(),
        sessionId: 'the-session-left',
        request: { ...request, brief: undefined },
      });
      const left = run(root);
      const h = await holder(root, row.letGoMs);
      await sighted(h);
      await until(rt, () => held.length === 1, 'the take-up asked the provider', { everyMs: 20 });
      const answer = () =>
        held[0]
          ?.writeHead(200, { 'content-type': 'application/json', connection: 'close' })
          .end(JSON.stringify({ access_token: 'at-2', refresh_token: 'rt-2', expires_in: 28_800 }));
      const closing = h.close();
      if (row.letGoMs === undefined) answer();
      await closing;
      assert.equal(refreshed(), row.letGoMs === undefined, 'the let-go waited for the refresh only within its bound');
      if (row.letGoMs !== undefined) answer();
      await until(rt, refreshed, 'the refresh was kept', { everyMs: 20 });
      assert.deepEqual(run(root), left, 'the run file is as it was left, for the next holder');
      assert.deepEqual(lines(dir, 'argv.jsonl'), [], 'no Claude Code was started');
    });
  test('a parked session a stop was asked of is canceled as it is taken up, and every later look reads it canceled', async (rt) => {
    const { root, request } = place({ output: { done: 1 } });
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'the-stopped-session',
      request: { ...request, brief: undefined },
    });
    fs.writeFileSync(filesOf(root, NAME).stop, String(process.pid));
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await until(rt, async () => (await sighted(h))?.state === 'canceled', 'the session canceled, never resumed', { everyMs: 50 });
    for (const look of ['second', 'third']) assert.equal((await sighted(h))?.state, 'canceled', `the ${look} look after it`);
  });
  test("a session cut at its holder's bound is resumed told which call did not finish", async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'cut-session',
      calling: { tool: 'Agent', since: new Date().toISOString() },
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    await until(rt, () => saidIn(dir).length, 'the resumed session told something', { everyMs: 50 });
    assert.deepEqual(saidIn(dir), [crashNote('Agent')]);
    assert.notDeepEqual(saidIn(dir), [CARRY_ON], 'a session whose call was cut is never told to carry on');
  });
  test('a session whose holder died mid-call is resumed told which call did not finish, its old Claude Code killed first', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    const dead = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' });
    await new Promise((r) => dead.once('exit', r));
    const left = squatter(rt);
    plantRun(root, {
      name: NAME,
      state: 'working',
      owner: dead.pid!,
      startedAt: new Date().toISOString(),
      sessionId: 'crashed-session',
      childPid: left,
      childStart: processStart(left),
      calling: { tool: 'Bash', since: new Date().toISOString() },
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    await until(rt, () => saidIn(dir).length, 'the resumed session told something', { everyMs: 50 });
    assert.equal(alive(left), false, "the dead holder's Claude Code is killed before the resume");
    assert.deepEqual(saidIn(dir), [crashNote('Bash')]);
    assert.deepEqual(saidIn(dir), ['the daemon stopped during its call to Bash and the call did not finish']);
  });
  test('a session at work under a pid another process has taken since is adopted, its holder gone, and names the adopter’s code', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    const taker = squatter(rt);
    plantRun(root, {
      name: NAME,
      state: 'working',
      owner: taker,
      ownerStart: 'when its holder started, not this process',
      image: '/store/releases/v0.9.0/packages/agent-runtime',
      startedAt: new Date().toISOString(),
      sessionId: 'reused-pid',
      calling: { tool: 'Bash', since: new Date().toISOString() },
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    await until(rt, () => saidIn(dir).length, 'the adopted session told something', { everyMs: 50 });
    assert.deepEqual(saidIn(dir), [crashNote('Bash')]);
    assert.equal(alive(taker), true, "the process that took the pid is not the session's, and is left alone");
    assert.equal(run(root)?.owner, thisHolder().owner);
    assert.equal(run(root)?.ownerStart, thisHolder().ownerStart);
    assert.equal(run(root)?.image, IMAGE, 'the new holder writes the code it runs over the one before');
  });
  test("a parked session is handed its cap less what its attempt spent, its parent's carried spend left out", async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } }, { budgetUsd: 2 });
    leftBehind(root, request, [0.75], { costUsd: 0.25 });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    const [argv] = await until(
      rt,
      () => lines(dir, 'argv.jsonl').length && (lines(dir, 'argv.jsonl') as string[][]),
      'the session resumed',
      {
        everyMs: 50,
      },
    );
    assert.equal(sdkArgValue(argv, '--max-budget-usd'), '1.5', '2, less the 0.75 printed, less the 0.25 its parent carried');
  });
  test("a session taken up again counts its attempt's whole spend so far, off the whole cap its run file keeps", async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } }, { budgetUsd: 2 });
    leftBehind(root, request, [0.5, 1.25]);
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    const [argv] = await until(
      rt,
      () => lines(dir, 'argv.jsonl').length && (lines(dir, 'argv.jsonl') as string[][]),
      'the session resumed',
      {
        everyMs: 50,
      },
    );
    assert.equal(sdkArgValue(argv, '--max-budget-usd'), '0.75', "the cap less the last result's running total");
    assert.equal(capKept(root), 2, 'the run file keeps the whole cap, never the remainder');
  });
  test('a parked session with no cap is resumed with none', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    leftBehind(root, request, [0.5]);
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    const [argv] = await until(
      rt,
      () => lines(dir, 'argv.jsonl').length && (lines(dir, 'argv.jsonl') as string[][]),
      'the session resumed',
      {
        everyMs: 50,
      },
    );
    assert.equal(sdkArgGiven(argv, '--max-budget-usd'), false);
  });
  test('REFUSED: a parked session that has spent its whole cap is not resumed, and ends failed at its budget', async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } }, { budgetUsd: 2 });
    leftBehind(root, request, [2.25]);
    const h = await holder(root);
    rt.onTestFinished(h.close);
    const seen = await until(
      rt,
      async () => {
        const got = await sighted(h);
        return got?.state === 'failed' && got;
      },
      'the session ended',
      { everyMs: 50 },
    );
    assert.equal(seen.limit, 'budget');
    assert.deepEqual(lines(dir, 'argv.jsonl'), [], 'no Claude Code is started past its cap');
  });
  test("adopting a session leaves alone a process that has taken its Claude Code's pid since", async (rt) => {
    const { root, dir, request } = place({ output: { done: 1 } });
    const taker = squatter(rt);
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'pid-taken',
      childPid: taker,
      childStart: "when the session's Claude Code started, not this process",
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    await until(rt, () => run(root)?.state === 'completed', 'the session resumed and completed', { everyMs: 50 });
    assert.deepEqual(saidIn(dir), [CARRY_ON]);
    assert.equal(alive(taker), true, 'the process that took the pid is not killed');
  });
  test('a session that cannot be taken up is said, with why, never dropped: a warning of the holder each look', async (rt) => {
    const { root, request } = place({ output: { done: 1 } }, { claude: { appendSystemPromptFile: 'not-there.md' } });
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'not-taken-up',
      request: { ...request, brief: undefined },
    });
    const h = await holder(root);
    rt.onTestFinished(h.close);
    await sighted(h);
    const warned = await until(rt, () => h.said.find((l) => /^WARN/i.test(l) && l.includes(NAME)), 'the failed take-up said', {
      everyMs: 20,
    });
    assert.match(warned, /not-there\.md/, 'it says why');
  });
});

describe(
  'a drain holds the new calls of the holder it names, and none of another process, a pid gone since, a nested or a sub-agent’s call',
  WAITED,
  () => {
    test('a drain naming the holder holds its new call until lifted; one naming another process holds nothing', async (rt) => {
      const { root, dir, request } = place({ call: 'Read', output: {} });
      fs.writeFileSync(path.join(dir, 'release'), '');
      putDrain(root, process.pid);
      const h = await holder(root);
      rt.onTestFinished(h.close);
      await Effect.runPromise(h.attached.ops.spawn(request));
      assert.equal(await until(rt, () => run(root)?.heldBack, 'the call held at its hook', { everyMs: 50 }), 1);
      assert.deepEqual(lines(dir, 'answers.jsonl'), [], 'the call waits at its hook while drained');
      assert.equal(run(root)?.calling, undefined, 'a call held is not in flight');
      putDrain(root, process.pid + 1_000_000);
      await until(rt, () => run(root)?.state === 'completed', 'the call let through and the session completed', { everyMs: 50 });
      assert.equal(run(root)?.heldBack, undefined, 'no call waits once the drain names another process');
    });
    test('a drain naming this pid with another start time holds nothing: it was put for a process gone since', async (rt) => {
      const { root, dir, request } = place({ call: 'Read', output: {} });
      fs.writeFileSync(path.join(dir, 'release'), '');
      putDrain(root, process.pid);
      assert.ok(JSON.parse(fs.readFileSync(holderDrainFile(root), 'utf8')).start, 'a drain says when its holder started');
      fs.writeFileSync(holderDrainFile(root), JSON.stringify({ pid: process.pid, start: 'an earlier process' }));
      const h = await holder(root);
      rt.onTestFinished(h.close);
      await Effect.runPromise(h.attached.ops.spawn(request));
      await until(rt, () => run(root)?.state === 'completed', 'the call let through and the session completed', { everyMs: 50 });
    });
    test('a drain put by a process gone since holds nothing: it ends with the take-over that put it', async (rt) => {
      const { root, dir, request } = place({ call: 'Read', output: {} });
      fs.writeFileSync(path.join(dir, 'release'), '');
      putDrain(root, process.pid);
      const file = holderDrainFile(root);
      assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).by?.pid, process.pid, 'a drain names the process that put it');
      const gone = spawnSync(process.execPath, ['-e', '']).pid;
      assert.ok(gone, 'a child was spawned and has exited');
      const drain = JSON.parse(fs.readFileSync(file, 'utf8'));
      fs.writeFileSync(file, JSON.stringify({ ...drain, by: { pid: gone } }));
      const h = await holder(root);
      rt.onTestFinished(h.close);
      await Effect.runPromise(h.attached.ops.spawn(request));
      await until(rt, () => run(root)?.state === 'completed', 'the call let through and the session completed', { everyMs: 50 });
    });
    test('a drain answers a call nested in one in flight, so the call in flight can end and the holder can let go', async (rt) => {
      const { root, dir, request } = place({ call: 'Bash', nested: 'Grep', output: {} });
      const h = await holder(root);
      rt.onTestFinished(h.close);
      await Effect.runPromise(h.attached.ops.spawn(request));
      assert.equal((await inCall(rt, root)).tool, 'Bash');
      putDrain(root, process.pid);
      fs.writeFileSync(path.join(dir, 'nest'), '');
      await until(rt, () => lines(dir, 'answers.jsonl').length >= 2, "the nested call's hook answered", { everyMs: 50 });
      assert.deepEqual(
        (lines(dir, 'answers.jsonl') as { event: string }[]).map((a) => a.event),
        ['PreToolUse', 'PreToolUse'],
        'the nested call is answered while the drain names this holder',
      );
      assert.equal(run(root)?.calling?.tool, 'Bash', 'the call in flight is still the first of the two');
      fs.writeFileSync(path.join(dir, 'release'), '');
      await until(rt, () => run(root)?.state === 'completed', 'the call in flight ran to its end', { everyMs: 50 });
    });
    test("a drain answers a sub-agent's call, which belongs to a call it cannot see in flight", async (rt) => {
      const { root, dir, request } = place({ nested: 'Grep', fromSubAgent: true, output: {} });
      fs.writeFileSync(path.join(dir, 'nest'), '');
      putDrain(root, process.pid);
      const h = await holder(root);
      rt.onTestFinished(h.close);
      await Effect.runPromise(h.attached.ops.spawn(request));
      await until(rt, () => run(root)?.state === 'completed', "the sub-agent's call let through and the session completed", {
        everyMs: 50,
      });
      assert.deepEqual(
        (lines(dir, 'answers.jsonl') as { event: string }[]).map((a) => a.event),
        ['PreToolUse'],
        "the sub-agent's call never waited at its hook",
      );
      assert.equal(run(root)?.heldBack, undefined, "a call marked as a sub-agent's is never counted as held back");
    });
  },
);

describe(
  'the sessions’ drain holds an attached session’s next call, cuts a call past its grace, and tells the session the cut once lifted',
  WAITED,
  () => {
    test('a new call waits at its hook, its sighting held back after the call that ended, its process living on', async (rt) => {
      const { root, dir, request } = kept({ call: 'Read', next: 'Edit' });
      const h = await holder(root, 1_000);
      rt.onTestFinished(async () => {
        liftSessionDrain(root);
        await h.close();
      });
      await Effect.runPromise(h.attached.ops.spawn(request));
      assert.equal((await inCall(rt, root)).tool, 'Read');
      putSessionDrain(root, { graceMs: 600_000 });
      fs.writeFileSync(path.join(dir, 'release'), '');
      fs.writeFileSync(path.join(dir, 'next'), '');
      const seen = await until(
        rt,
        async () => {
          const got = await sighted(h);
          return got?.heldBack !== undefined && got;
        },
        'the next call held back, on the sighting',
        { everyMs: 50 },
      );
      assert.equal(seen.heldBack?.after?.tool, 'Read', 'held after the main-thread call that ended last');
      assert.equal(seen.calling, undefined, 'a call held is not in flight');
      assert.equal(seen.state, 'working');
      assert.deepEqual(
        (lines(dir, 'answers.jsonl') as { event: string }[]).map((a) => a.event),
        ['PreToolUse', 'PostToolUse'],
        'the held call’s hook is not answered',
      );
      assert.equal(alive(Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'))), true, 'its Claude Code lives on');
      liftSessionDrain(root);
      assert.equal((await until(rt, () => run(root)?.calling, 'the held call let through', { everyMs: 50 })).tool, 'Edit');
      assert.equal((await sighted(h))?.heldBack, undefined, 'nothing held once the drain is lifted');
      fs.writeFileSync(path.join(dir, 'release-next'), '');
      await idle(rt, root);
    });
    test('a call in flight past the grace: its turn interrupted and the cut kept; once lifted it is told the cut, under the same session', async (rt) => {
      const { root, dir, request } = kept({ call: 'Bash' });
      const h = await holder(root, 1_000);
      rt.onTestFinished(async () => {
        liftSessionDrain(root);
        await h.close();
      });
      await Effect.runPromise(h.attached.ops.spawn(request));
      assert.equal((await inCall(rt, root)).tool, 'Bash');
      const sessionId = await until(rt, () => run(root)?.sessionId, 'the session named', { everyMs: 50 });
      putSessionDrain(root, { graceMs: 0 });
      await until(rt, async () => (await sighted(h), interrupts(dir) === 1), 'the turn interrupted on a look past the grace', {
        everyMs: 50,
      });
      await until(rt, () => resultsOf(root) === 1, 'the cut turn printed its result', { everyMs: 50 });
      assert.equal(run(root)?.cut?.tool, 'Bash', 'the cut call kept on the run file');
      const seen = await sighted(h);
      assert.equal(seen?.state, 'working', 'a cut session is neither idle nor ended: it waits for the lift');
      assert.ok(seen?.heldBack, 'and its sighting says it is held');
      assert.equal(interrupts(dir), 1, 'one interrupt, however many looks');
      assert.equal(alive(Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'))), true, 'its Claude Code lives on');
      liftSessionDrain(root);
      await until(rt, async () => (await sighted(h), saidIn(dir).length === 2), 'the session told the cut on a look after the lift', {
        everyMs: 50,
      });
      assert.deepEqual(saidIn(dir), ['do the work', cutWords('Bash')]);
      assert.equal(run(root)?.cut, undefined, 'the cut is cleared once told');
      assert.equal(run(root)?.sessionId, sessionId, 'the same session');
      assert.equal(lines(dir, 'argv.jsonl').length, 1, 'on the one Claude Code, never resumed in another');
      fs.writeFileSync(path.join(dir, 'release'), '');
      await idle(rt, root);
    });
  },
);

test('a call held at its hook as the holder lets go is never written in flight: the session is parked with no call', WAITED, async (t) => {
  const { root, dir, request } = place({ call: 'Read', output: {} });
  fs.writeFileSync(path.join(dir, 'release'), '');
  putDrain(root, process.pid);
  const h = await holder(root);
  await Effect.runPromise(h.attached.ops.spawn(request));
  await until(t, () => lines(dir, 'asked.jsonl').length, 'the call asked its hook', { everyMs: 50 });
  await h.close();
  assert.equal(run(root)?.state, 'parked');
  assert.equal(run(root)?.calling, undefined, 'the next holder is told of no call that did not finish');
});

/**
 * A session its holder can never wait out, as the let-go finds it in `live`: a call in flight that never ends, a `done` that never
 * settles and a call held at a hook that never lets go, so each of the let-go's three waits runs to whatever it was given. `facts`
 * are written on its run file. Nothing of the session's input is modelled: the let-go reads none of it.
 *
 * The budget is the purse's, and the purse spends it on the clock: a wait given 800 ms whose elapsed `monoNow` reads as 799 — it
 * keeps whole milliseconds — leaves 201 for the next, so what was given can stand one millisecond per take above the budget. The
 * sum is held to that, never to a wall-clock bound: the share is a ceiling on the long wait, never a floor on the short ones
 * (`letGoOf`, `harness/claude/attached.ts`), so a take debited its whole allowance would leave the last wait nothing.
 */
const stuck = (root: string, facts: Partial<AttachedRun> = {}) => {
  const run: AttachedRun = {
    name: NAME,
    state: 'working',
    owner: process.pid,
    startedAt: new Date().toISOString(),
    sessionId: 'never-ends',
    calling: { tool: 'Agent', since: new Date().toISOString() },
    request: {},
    ...facts,
  };
  plantRun(root, run);
  return {
    run,
    abort: new AbortController(),
    calls: new Map([['call-1', { tool: 'Agent', since: new Date().toISOString() }]]),
    letGo: false,
    waiting: 1,
    done: new Promise<void>(() => undefined),
  } as unknown as Live;
};

/**
 * The let-go of `live` under a budget of `ms`, the calls in flight given `callsShare` of it where one is given, its lines dropped, and
 * the purse its waits took from.
 */
const letGone = async (root: string, live: Map<string, Live>, ms: number, callsShare?: number) => {
  const purse = purseOf(ms, instantNow);
  const quiet = Logger.make(() => undefined);
  await Effect.runPromise(letGoOf(root, live, ms, purse, callsShare).pipe(Effect.provide(Logger.layer([quiet]))));
  return purse;
};

describe('a let-go: it waits for the call in flight, and within its one budget, cuts what never ends and parks the session', WAITED, () => {
  test('a holder let go waits for the call in flight, then parks the session, its Claude Code gone', async (rt) => {
    const { root, dir, request } = place({ call: 'Bash', hold: true, output: { ok: true } });
    const h = await holder(root);
    await Effect.runPromise(h.attached.ops.spawn(request));
    assert.equal((await inCall(rt, root)).tool, 'Bash');
    let closed = false;
    const closing = h.close().then(() => (closed = true));
    await until(rt, () => lines(dir, 'answers.jsonl').length >= 1, 'the call asked its hook', { everyMs: 50 });
    assert.equal(closed, false, 'the let-go waits for the call in flight');
    assert.equal(run(root)?.state, 'working');
    fs.writeFileSync(path.join(dir, 'release'), '');
    await closing;
    assert.deepEqual(
      lines(dir, 'asked.jsonl'),
      ['PreToolUse', 'PostToolUse'],
      "the call ran to its end, its end asked of the session's hook, before the let-go parked it",
    );
    assert.equal(run(root)?.state, 'parked');
    assert.equal(run(root)?.calling, undefined);
    assert.equal(run(root)?.childPid, undefined, 'a parked session names no Claude Code: the let-go ended it');
    assert.equal(alive(Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'))), false, "the session's Claude Code is gone");
  });
  test('a holder that cannot let go within its bound cuts the call, keeps it on the run file, and parks the session', async (rt) => {
    const { root, dir, request } = place({ call: 'Bash', output: {} });
    const h = await holder(root, 1_000);
    await Effect.runPromise(h.attached.ops.spawn(request));
    assert.equal((await inCall(rt, root)).tool, 'Bash');
    await h.close();
    assert.equal(run(root)?.state, 'parked', 'the let-go returned rather than wait for a call that never ends');
    assert.equal(run(root)?.calling?.tool, 'Bash', 'the call it cut is kept, so the next holder knows which did not finish');
    assert.deepEqual(
      (lines(dir, 'answers.jsonl') as { event: string }[]).map((a) => a.event),
      ['PreToolUse'],
      'the call never ended: its PostToolUse was never asked',
    );
    const child = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
    await until(rt, () => !alive(child), "the session's Claude Code gone: the park ended it", { everyMs: 20 });
    assert.deepEqual(
      h.said,
      [
        'Info letting go of 1 session(s): waiting at most 1000 ms for 1 call(s) in flight (ae/t1/1 Bash)',
        'Warn ae/t1/1 is cut in its call to Bash: it did not end within 1000 ms, and the next holder resumes the session told the call ' +
          'did not finish',
      ],
      'it says it is letting go and how many calls it waits for, then names each session it cut and the call it cut it in',
    );
  });
  test('a let-go whose session never ends returns all the same, its three waits inside one budget', async () => {
    const { root } = place({});
    const purse = await letGone(root, new Map([[NAME, stuck(root)]]), 1_000);
    assert.equal(purse.given.length, 3, 'each of its three waits took from the one purse, so each of them is bounded');
    assert.ok(
      purse.given.reduce((a, b) => a + b, 0) <= 1_000 + purse.given.length,
      `the waits of one let-go add up to no more than its budget, not ${purse.given.join(' + ')}`,
    );
    assert.ok(purse.given[0] > 0 && purse.given[1] > 0, 'and the waits before the last each had something to wait with');
    assert.equal(run(root)?.state, 'parked', 'it parked the session it could not wait out');
    assert.equal(run(root)?.calling?.tool, 'Agent', 'keeping the call it cut');
  });
  test('the wait for the calls in flight takes no more than the share it is given', async () => {
    const { root } = place({});
    const purse = await letGone(root, new Map([[NAME, stuck(root)]]), 1_000, 0.25);
    assert.equal(purse.given.length, 3, 'each of its three waits took from the one purse');
    assert.ok(purse.given[0] > 0 && purse.given[0] <= 250, `the calls in flight were given their share and no more, not ${purse.given[0]}`);
    assert.ok(
      purse.given.reduce((a, b) => a + b, 0) <= 1_000 + purse.given.length,
      `the waits of one let-go add up to no more than its budget, not ${purse.given.join(' + ')}`,
    );
  });
  test("the park leaves alone a process that has taken the session's Claude Code's pid since", async (rt) => {
    const { root } = place({});
    const taker = squatter(rt);
    const facts = { childPid: taker, childStart: "when the session's Claude Code started, not this process" };
    await letGone(root, new Map([[NAME, stuck(root, facts)]]), 1_000);
    assert.equal(alive(taker), true, "the process that took the pid is not the session's, and the park left it alone");
    assert.equal(run(root)?.state, 'parked');
    assert.equal(run(root)?.childPid, undefined, 'and the parked file names no Claude Code of its own');
  });
});

/** The results of the session's capture, each its `subtype` and the `total_cost_usd` it printed, in order. */
const resultsIn = (root: string) =>
  (fs.existsSync(filesOf(root, NAME).out) ? fs.readFileSync(filesOf(root, NAME).out, 'utf8').split('\n').filter(Boolean) : [])
    .map((l) => JSON.parse(l) as { type?: string; subtype?: string; total_cost_usd?: number })
    .filter((l) => l.type === 'result')
    .map((l) => ({ subtype: l.subtype, total: l.total_cost_usd }));

/** The running totals the stand-in saved as it exited cleanly, in order (`fixtures/stand-in-claude.ts`). */
const costStates = (dir: string) => (lines(dir, 'cost-state.jsonl') as { totalCostUSD: number }[]).map((l) => l.totalCostUSD);

/** Whether two costs are the same, to the cent's billionth: a sum of floats is not exact. */
const sameCost = (a: number | undefined, b: number) => a !== undefined && Math.abs(a - b) < 1e-9;

/**
 * The cost story's first holder: it cuts the call in flight at 1 s (0.05 of 20 s), then waits on the cut session's end — the event
 * that says its Claude Code printed what it spent and saved its total — with about 19 s to spare, far above a loaded runner's stall.
 */
const CUT = { letGoMs: 20_000, callsShare: 0.05 };

describe("a session cut by its holder's let-go and resumed by the next holder costs what both of its processes spent", WAITED, () => {
  let root!: string;
  let dir!: string;
  let request!: SpawnRequest;
  let first!: { attached: Attached; said: string[]; close: () => Promise<void> };
  let next!: Awaited<ReturnType<typeof holder>> | undefined;
  beforeAll(async () => {
    const t = teardowns();
    ({ root, dir, request } = place({ call: 'Bash', cost: 0.5, output: {} }, { budgetUsd: 2 }));
    first = await holder(root, CUT.letGoMs, CUT.callsShare);
    t.onTestFinished(async () => {
      await next?.close();
    });
    return t.end;
  });
  const s = story(test);
  s.test('cut in its call, its Claude Code prints the turn it spent and saves its total before it is gone', async (st) => {
    await Effect.runPromise(first.attached.ops.spawn(request));
    assert.equal((await inCall(st, root)).tool, 'Bash');
    const child = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
    await first.close();
    assert.equal(run(root)?.state, 'parked');
    assert.equal(run(root)?.calling?.tool, 'Bash', 'the call it cut is kept');
    assert.deepEqual(resultsIn(root), [{ subtype: 'error_during_execution', total: 0.5 }], 'the interrupted turn printed what it spent');
    assert.deepEqual(costStates(dir), [0.5], 'and Claude Code saved its running total as it ended');
    assert.equal(alive(child), false, "the session's Claude Code is gone once the let-go returns");
    assert.equal(run(root)?.childPid, undefined, 'and the parked file names it no more');
  });
  s.test("the next holder resumes it, and the attempt's cost is the sum of both processes", async (st) => {
    fs.writeFileSync(path.join(dir, 'release'), '');
    next = await holder(root);
    const seen = await until(
      st,
      async () => {
        const got = await sighted(next!);
        return got?.state === 'completed' && got;
      },
      'the resumed session completed',
      { everyMs: 50 },
    );
    const [, argv] = lines(dir, 'argv.jsonl') as string[][];
    assert.ok(argv.includes('--resume=stand-in-session'), 'the session is resumed by its own id');
    assert.ok(sameCost(seen.usage?.costUsd, 1), `0.5 for the cut process and 0.5 for its resume, not ${seen.usage?.costUsd}`);
  });
  s.test('the resume is handed what is left of its cap, never the whole cap again', () => {
    const [firstArgv, argv] = lines(dir, 'argv.jsonl') as string[][];
    assert.equal(sdkArgValue(firstArgv, '--max-budget-usd'), '2', 'the first process is handed the whole cap');
    assert.equal(sdkArgValue(argv, '--max-budget-usd'), '1.5', 'the resume, the cap less the 0.5 its first process spent');
    assert.equal(capKept(root), 2, 'the run file keeps the whole cap');
  });
});

describe("what the next holder's sighting counts of a session's cost, by how its last holder ended", WAITED, () => {
  test('let go between turns, its spend is counted once: carried on by the resume, never added again', async (rt) => {
    const { root, dir, request } = kept({ cost: 0.5, output: {} });
    const first = await holder(root);
    await Effect.runPromise(first.attached.ops.spawn(request));
    await idle(rt, root);
    await first.close();
    assert.deepEqual(costStates(dir), [0.5], 'the session parked between turns saved its total as its input ended');
    const next = await holder(root);
    rt.onTestFinished(next.close);
    await sighted(next);
    await until(rt, () => resultsIn(root).length === 2, 'the resumed turn ended', { everyMs: 50 });
    const seen = await sighted(next);
    assert.ok(sameCost(seen?.usage?.costUsd, 1), `0.5 a turn, twice, not ${seen?.usage?.costUsd}`);
  });
  test('its holder killed outright, the spend of the process it cut is lost: an undercount, never a double count', async (rt) => {
    const { root, request } = kept({ cost: 0.5, output: {} });
    const killed = { type: 'result', subtype: 'success', is_error: false, session_id: 'stand-in-session', total_cost_usd: 0.5 };
    fs.mkdirSync(path.dirname(filesOf(root, NAME).out), { recursive: true });
    fs.writeFileSync(filesOf(root, NAME).out, `${JSON.stringify(killed)}\n`);
    plantRun(root, {
      name: NAME,
      state: 'parked',
      owner: process.pid,
      startedAt: new Date().toISOString(),
      sessionId: 'stand-in-session',
      request: { ...request, brief: undefined },
    });
    const next = await holder(root);
    rt.onTestFinished(next.close);
    await sighted(next);
    await until(rt, () => resultsIn(root).length === 2, 'the resumed turn ended', { everyMs: 50 });
    const seen = await sighted(next);
    assert.ok(sameCost(seen?.usage?.costUsd, 0.5), `the resume's own 0.5, its killed parent's saved nowhere, not ${seen?.usage?.costUsd}`);
  });
});

test('a denial is journalled while the attempt is at work, before its result', WAITED, async (t) => {
  const { root, dir, request } = place({ deny: 'WebFetch', hold: true, output: {} });
  const attached = attachedSessions(root, STAND_IN);
  const scope = Scope.makeUnsafe();
  await Effect.runPromise(Scope.provide(attached.hold, scope));
  const layer = Engine.layer({ root, harnesses: { claude: claudeCodeOps({ root }, attached) } });
  const go = <A>(f: (e: Engine['Service']) => Effect.Effect<A, unknown>) =>
    Effect.runPromise(Effect.flatMap(Engine, f).pipe(Effect.provide(layer)) as Effect.Effect<A>);
  const id = await go((e) => e.file({ brief: request.brief, cwd: dir, config: request.config, restartPolicy: 'Always' }));
  t.onTestFinished(async () => {
    fs.writeFileSync(path.join(dir, 'end'), '');
    await Effect.runPromise(Scope.close(scope, Exit.void));
  });
  const denied = await until(
    t,
    async () => {
      await go((e) => e.tick());
      const view = await go((e) => e.view(id));
      return view.state.attempts.at(-1)?.denials?.length ? view : undefined;
    },
    'the denial journalled',
    { everyMs: 100 },
  );
  assert.equal(denied.phase === 'working' || denied.phase === 'ending', true, 'the attempt is still at work');
  assert.deepEqual(
    denied.state.attempts.at(-1)?.denials?.map((d) => d.tool),
    ['WebFetch'],
  );
});

test('a session started afresh with pictures is sent them in its first message, an image block after the brief', WAITED, async (rt) => {
  const { root, dir, request } = place({ output: {} });
  const shot = path.join(dir, 'shot.png');
  fs.writeFileSync(shot, Buffer.from([0x89, 0x50, 0x4e, 0x47, 7]));
  const h = await holder(root);
  rt.onTestFinished(h.close);
  await Effect.runPromise(
    h.attached.ops.spawn({ ...request, config: { ...request.config, pictures: [{ path: shot, mediaType: 'image/png' }] } }),
  );
  const first = await until(rt, () => lines(dir, 'said.jsonl')[0], 'the first message is said', { everyMs: 50 });
  assert.deepEqual(first, [
    { type: 'text', text: 'do the work' },
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(shot).toString('base64') } },
  ]);
});

describe('a spawn whose options are refused leaves no run file behind: no held sighting of a session that never started', () => {
  const rows: { what: string; config: SpawnRequest['config']; mcp?: string }[] = [
    { what: 'a prompt file that cannot be read', config: { claude: { appendSystemPromptFile: 'not-there.md' } } },
    { what: 'a `config.claude` flag given two values', config: { claude: { someFlag: ['one', 'two'] } } },
    { what: 'a checkout `.mcp.json` that is not JSON', config: {}, mcp: '{ not json' },
    { what: 'a picture that cannot be read', config: { pictures: [{ path: '/nowhere/shot.png', mediaType: 'image/png' }] } },
  ];
  for (const row of rows)
    test(row.what, async (rt) => {
      const { root, dir, request } = place({ output: {} }, row.config);
      if (row.mcp !== undefined) fs.writeFileSync(path.join(dir, '.mcp.json'), row.mcp);
      const h = await holder(root);
      rt.onTestFinished(h.close);
      const exit = await Effect.runPromiseExit(h.attached.ops.spawn(request));
      assert.ok(Exit.isFailure(exit), 'the spawn is refused');
      assert.equal(fs.existsSync(filesOf(root, NAME).run), false, 'no run file is left for a session query() never started');
      assert.deepEqual(
        [...(await Effect.runPromise(h.attached.ops.observe)).keys()],
        [],
        'and a later pass reads no sighting at all, held or otherwise',
      );
    });
});
