/**
 * The informer (`Informer`, informer.verb.ts): a run's judgement made once per pass and served from memory. The tick's pass judges each run
 * it reads and keeps it; the run's object (`runObject`) and the runs list (`runsSummarized`) then answer from that judgement with no
 * `judge` of their own, until a write moves what it was judged on — an approval marker beside the record, a line of its task on the
 * engine's feed — or, for a run still moving, the next pass begins. A process given none judges on demand, and a cold informer answers as
 * a warm one does. Over the stand-ins: the test engine and the test place.
 *
 * On a store of its own at `ROOT`, given as `ENV`, with `WF_VERIFY_REST=1`, as every test that ticks a store, and a read that counts
 * what it judged turns it off for itself (`unverified`), since a verified read judges each answer afresh.
 */
import { addFactoryAt, attachWorkflowAt, emptyRuns, factoryText, plantFactory, runRecord } from '../../testing.ts';
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Exit, Fiber, Tracer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runGiven, runOver } from '../../test/placed.ts';
import { advanceRun, approveRun, startRun, tickRun, runWith as runEngine } from '../runner.ts';
import { runObject } from '../object/run.verb.ts';
import { runsSummarized } from '../summary/summary.verb.ts';
import {
  awaitingFirstPass,
  dropInformed,
  firstPassOver,
  Informer,
  informerFilling,
  informerMemo,
  passStarted,
  WHOLE_KEPT,
  type InformerMemo,
} from './informer.verb.ts';
import { NeedsMemory, needsMemo } from '../needs/needs.verb.ts';
import { engineOf } from '../runtime-client.ts';
import { treeDir, writeTreeWiring } from '../factory/applied/applied.store.ts';
import { programsOnce } from '../program/program.verb.ts';

const ROOT = scratch('wf-informer-');
const RUNS_DIR = path.join(ROOT, 'runs');
/** The test's store and settings; `unverified` turns `WF_VERIFY_REST` off in it for a read, and the settings are read as they are asked. */
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
};

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const AT = '2026-10-14T09:30:00.000Z';

const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);
const engine = eachTest(testEngine);
/**
 * The engine's feed, which the stand-in keeps none of: each line a test appends with `fed`, as every append to a task's journal writes
 * one on the runtime's.
 */
const lines: Array<{ taskId: string; event: { kind: 'settled'; at: string; outcome: 'succeeded' } }> = [];
const fed = (taskId: string) => lines.push({ taskId, event: { kind: 'settled', at: AT, outcome: 'succeeded' } });
const e = () => ({
  ...engineOf(engine().layer),
  feed: (after = 0) => Effect.succeed({ entries: lines.slice(after), cursor: lines.length } as never),
});

beforeEach(() => {
  lines.length = 0;
  fs.rmSync(RUNS_DIR, { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(RUNS_DIR, { recursive: true });
});

/** A run of one step, `work`, started in a repository of its own and advanced one pass, so its step is filed; gated where asked. */
const started = async (gates: string[] = []) => {
  const dir = scratch('wf-informer-team-');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'work.md'), '---\nkind: step\nplace: git\n---\nwork it\n');
  const repo = scratch('wf-informer-repo-');
  stand().world.repository(repo, {});
  const run = await runPlaced(startRun({ brief: 'inform me', repo, workflowDir: dir, gates }));
  await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  return run.id;
};

/** A run whose step signed off and now waits at its gate for a person's approval: at rest. */
const atItsGate = async () => {
  const id = await started(['work']);
  engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await runWith(e(), advanceRun(runRecord(ROOT, id)));
  return id;
};

/** A run whose step's session is at work: a run still moving. */
const atWork = async () => {
  const id = await started();
  engine().settle(`${id}-work`, 'working', { startedAt: AT, spawnedAt: AT });
  return id;
};

/** `program` over `informer`, as a daemon gives one; over none where it is undefined. */
const informed = <A, E, R>(program: Effect.Effect<A, E, R>, informer: InformerMemo | undefined) =>
  Effect.provideService(program, Informer, informer);

/** What the runtime's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: 0, running: {}, views: [], ms: 0, observed: {}, refused: [], unreadable: [], unobserved: [] };

/**
 * A pass of the tick, filling `informer`, over the stand-in given what it keeps none of: the runtime's own pass, which reports nothing
 * (`QUIET`), and no tally.
 */
const tick = (informer: InformerMemo) =>
  runWith(
    Object.assign({ ...e() }, { tick: () => Effect.succeed(QUIET), tallied: undefined }),
    informed(tickRun({ repo: ROOT }), informer),
  );

/** A program as it is run: traced by a test's tracer where `judges` counts it, else as it is. */
type Wrap = <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
const asIs: Wrap = (program) => program;

/** The run `id` as one object, through `informer`. */
const objectOf = (id: string, informer: InformerMemo | undefined, wrap: Wrap = asIs) =>
  runWith(e(), wrap(informed(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), informer)));

/** Every run's row, through `informer`. */
const listOf = (informer: InformerMemo, wrap: Wrap = asIs) =>
  runWith(e(), wrap(runsSummarized(e(), { home: ROOT, memo: informer, verify: false })));

/** `f` with `WF_VERIFY_REST` off: what the informer alone answers, no answer judged afresh beside it. */
async function unverified<T>(f: () => Promise<T>) {
  ENV.WF_VERIFY_REST = '0';
  try {
    return await f();
  } finally {
    ENV.WF_VERIFY_REST = '1';
  }
}

/** How many times `f` judged a run: the `judge` spans it made (`judge` in summary/judged.verb.ts), each one run judged. */
async function judges(f: (traced: Wrap) => Promise<unknown>) {
  const spans: Tracer.NativeSpan[] = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });
  await unverified(() => f((p) => Effect.withTracer(p, tracer)));
  return spans.filter((span) => span.name === 'judge').length;
}

test('after a pass, the run object and the runs list answer a run at its gate from what the pass judged, judging nothing', async () => {
  const id = await atItsGate();
  const informer = informerMemo();
  await tick(informer);
  assert.ok(informer.runs.has(id), 'the pass kept its judgement of the run');
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, "the object reads the pass's judgement");
  assert.equal(await judges((traced) => listOf(informer, traced)), 0, 'and so does the list');
  assert.equal(
    await judges((traced) => objectOf(id, undefined, traced)),
    1,
    'with no informer the object judges the run on demand, as an in-process read does',
  );
});

test('an approval written in-process after the pass is seen at once: its marker moves the stamp, and the next read judges the run again', async () => {
  const id = await atItsGate();
  const informer = informerMemo();
  await tick(informer);
  const before = await objectOf(id, informer);
  assert.ok(!('unjudged' in before));
  assert.deepEqual(before.status.waitingOnYou, ['work'], 'the fixture waits at its gate');
  await runWith(e(), approveRun(id, 'work'));
  const judged = await judges((traced) => objectOf(id, informer, traced));
  assert.equal(judged, 1, 'judged again');
  const after = await objectOf(id, informer);
  assert.ok(!('unjudged' in after));
  assert.deepEqual(after.status.waitingOnYou, [], 'no longer waiting at its gate, with no pass between');
});

test("a task settled after the pass is seen at once: its line on the engine's feed takes the run out", async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'served within the pass that judged it');
  engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  fed(`${id}-work`);
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 1, 'judged again');
});

test('a moving run is served within the pass that judged it, and judged again on the first read once the next pass begins', async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'the first read within the pass');
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'and a second');
  passStarted(informer);
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 1, 'the next pass began: its sightings of the harness are stale');
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'what that read judged is served within this pass');
  assert.equal(await judges((traced) => listOf(informer, traced)), 0, 'to the list too');
});

test("a run already begun is judged again when the machine's wall reads otherwise, with no pass between and nothing else moved", async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  const over = (traced: Wrap) => objectOf(id, informer, (p) => traced(Effect.provideService(p, NeedsMemory, memo)));
  const memo = needsMemo(ROOT);
  await over(asIs);
  assert.equal(await judges(over), 0, 'served as judged while the wall reads the same');
  engine().plantWall({ kind: 'missing', why: 'no wall here', words: 'no wall here', fixes: [] });
  assert.equal(await judges(over), 1, 'judged again');
  assert.equal(await judges(over), 0, 'and kept');
});

test('a restart rebuilds it: a cold informer answers the object and the list as the warm one does', async () => {
  const id = await atItsGate();
  await atWork();
  const warm = informerMemo();
  await tick(warm);
  const cold = informerMemo();
  assert.deepEqual(await objectOf(id, cold), await objectOf(id, warm));
  assert.deepEqual(await listOf(cold), await listOf(warm));
});

test('REFUSED: a judgement the informer holds otherwise than a fresh one makes a verified read die naming the run (WF_VERIFY_REST)', async () => {
  const id = await atItsGate();
  const informer = informerMemo();
  await tick(informer);
  const whole = informer.whole.get(id);
  assert.ok(whole, 'a run at its gate is at rest: its whole judgement is held beside its summary');
  informer.whole.set(id, { ...whole, judged: { ...whole.judged, waitingOnYou: [] } });
  const served = await unverified(() => objectOf(id, informer));
  assert.ok(!('unjudged' in served));
  assert.deepEqual(served.status.waitingOnYou, [], 'unverified, the informer answers what it holds');
  await assert.rejects(objectOf(id, informer), (err: Error) => err.message.includes(id) && /WF_VERIFY_REST/.test(err.message));
});

/**
 * A run of a factory whose one step waits on the condition `ci-green`, which the factory's program `watcher` writes and
 * whose task runs: its id and the program's task.
 */
const waitingOnProgram = async () => {
  const repo = scratch('wf-informer-repo-');
  stand().world.repository(repo, { 'a.ts': 'export const a = 1;\n' });
  addFactoryAt(ROOT, { name: 'forge', volumes: [`${repo}:rw`] });
  attachWorkflowAt(ROOT, { factory: 'forge', workflow: 'waits' });
  const { workflows: _w, hires: _h, ...rest } = JSON.parse(factoryText(ROOT, 'forge') ?? '{}') as Record<string, unknown>;
  fs.mkdirSync(treeDir(ROOT, 'forge'), { recursive: true });
  writeTreeWiring(ROOT, 'forge', {
    workflows: ['waits'],
    hires: {},
    programs: { watcher: { run: 'node watcher.ts', writes: ['ci-green'] } },
  });
  plantFactory(ROOT, 'forge', JSON.stringify({ ...rest, template: { source: path.join(ROOT, 'template'), version: '1.0.0', params: {} } }));
  const dir = path.join(scratch('wf-informer-team-'), 'waits');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'work.md'), '---\nkind: wait\nplace: git\nwaitsFor: ci-green\n---\n');
  const { id } = await runPlaced(startRun({ brief: 'wait on ci', repo, workflowDir: dir, factory: 'forge' }));
  await runWith(e(), advanceRun(runRecord(ROOT, id)));
  await runWith(e(), programsOnce());
  const program = engine().specs.find((spec) => spec.id.startsWith('program-forge-'))?.id;
  assert.ok(program, "the factory's program is filed");
  engine().settle(program, 'working');
  return { id, program };
};

test('a run waiting on a condition is judged again when the program that writes it stands elsewhere, with nothing of the run moved', async () => {
  const { id, program } = await waitingOnProgram();
  const informer = informerMemo();
  await tick(informer);
  const offered = async () => {
    const object = await objectOf(id, informer);
    assert.ok(!('unjudged' in object));
    return object.status.steps[0]?.check?.condition?.byHand?.reason;
  };
  assert.equal(await offered(), undefined, 'its program runs');
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'served as judged while its program stands as it did');
  engine().settle(program, 'failed');
  fed(program);
  assert.equal(await unverified(offered), 'Down', 'its program is down');
  assert.equal(await offered(), 'Down', 'and a verified read agrees');
  assert.equal(await judges((traced) => objectOf(id, informer, traced)), 0, 'judged again once');
});

/**
 * The run `id` as one object through `informer`, its task settled at the moment the read has followed the feed: what a session's end
 * landing between the two judgements of a verified read does.
 * @param line Whether the settling writes its line on the feed, as every append to a journal does.
 */
const settledWithinRead = (id: string, informer: InformerMemo, line: boolean) => {
  const over = e();
  let settled = false;
  const feed = (after?: number) =>
    Effect.tap(over.feed(after), () =>
      Effect.sync(() => {
        if (settled) return;
        settled = true;
        engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
        if (line) fed(`${id}-work`);
      }),
    );
  return runWith({ ...over, feed }, informed(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), informer));
};

test('a verified read answers what stood when it began where a write lands before it judges afresh, and the next read answers the write', async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  const during = await settledWithinRead(id, informer, true);
  assert.ok(!('unjudged' in during));
  assert.equal(during.status.phase, 'running');
  const next = await objectOf(id, informer);
  assert.ok(!('unjudged' in next));
  assert.notEqual(next.status.steps[0]?.phase, during.status.steps[0]?.phase, 'the settling is read');
});

test('REFUSED: a verified read whose run moved with nothing the informer watches saying so', async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  await assert.rejects(
    settledWithinRead(id, informer, false),
    (err: Error) => err.message.includes(id) && /WF_VERIFY_REST/.test(err.message),
  );
});

test('a read begun while the first pass has not ended waits for it, then answers from what the pass kept, judging nothing', async () => {
  await atItsGate();
  const informer = informerMemo();
  awaitingFirstPass(informer);
  const waiting = judges((traced) => listOf(informer, traced));
  assert.equal(informer.firstPass.isOpen(), false);
  await tick(informer);
  assert.equal(informer.firstPass.isOpen(), true);
  assert.equal(await waiting, 0, 'it judged no run of its own: the pass had kept each');
  assert.ok(informer.hits > 0);
});

test('the first pass holds the gate while it runs, however it ends: done, failed or interrupted', async () => {
  const informer = informerMemo();
  const during = Effect.sync(() => informer.firstPass.isOpen());
  assert.equal(await Effect.runPromise(informerFilling(informer, during)), false, 'closed while the first pass runs');
  assert.equal(informer.firstPass.isOpen(), true, 'open after it');
  const failed = informerMemo();
  assert.ok(Exit.isFailure(await Effect.runPromiseExit(informerFilling(failed, Effect.fail('refused')))));
  assert.equal(failed.firstPass.isOpen(), true);
  const interrupted = informerMemo();
  const fiber = Effect.runFork(informerFilling(interrupted, Effect.never));
  assert.equal(interrupted.firstPass.isOpen(), false);
  await Effect.runPromise(Fiber.interrupt(fiber));
  assert.equal(interrupted.firstPass.isOpen(), true);
});

test('a fresh informer never waits, and a pass after the first leaves the gate open', async () => {
  const informer = informerMemo();
  assert.equal(informer.firstPass.isOpen(), true);
  passStarted(informer);
  assert.equal(
    await Effect.runPromise(
      informerFilling(
        informer,
        Effect.sync(() => informer.firstPass.isOpen()),
      ),
    ),
    true,
  );
  awaitingFirstPass(informer);
  await Effect.runPromise(firstPassOver(informer));
  assert.equal(informer.firstPass.isOpen(), true);
});

/** A run whose step signed off and which then ended: finished, and at rest. */
const finished = async () => {
  const id = await started();
  engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await runWith(e(), advanceRun(runRecord(ROOT, id)));
  return id;
};

test('a run at rest keeps its summary alone, and its whole judgement beside it', async () => {
  const id = await atItsGate();
  const informer = informerMemo();
  await tick(informer);
  const entry = informer.runs.get(id);
  assert.ok(entry?.atRest, 'the run is at rest');
  assert.equal(entry.value, undefined, 'its entry holds no judgement');
  assert.equal(entry.summary?.id, id, 'but its summary');
  assert.ok(informer.whole.has(id), 'its whole judgement is kept beside, among the latest asked');
});

test('a run still moving keeps its whole judgement in its entry and no summary', async () => {
  const id = await atWork();
  const informer = informerMemo();
  await tick(informer);
  const entry = informer.runs.get(id);
  assert.ok(entry?.value, "its judgement is its entry's");
  assert.equal(entry.summary, undefined);
  assert.equal(informer.whole.size, 0);
});

test('past WHOLE_KEPT runs at rest the oldest whole judgement is let go: a summary read still serves it, a whole read judges it again', async () => {
  const ids: string[] = [];
  for (let n = 0; n <= WHOLE_KEPT; n++) ids.push(await finished());
  const informer = informerMemo();
  await tick(informer);
  assert.equal(informer.whole.size, WHOLE_KEPT);
  const letGo = ids.filter((id) => !informer.whole.has(id));
  assert.equal(letGo.length, 1, 'one run was the oldest');
  const [oldest] = letGo;
  assert.ok(oldest && informer.runs.get(oldest)?.summary, 'its entry keeps its summary');
  const hits = informer.hits;
  assert.equal(await judges((traced) => listOf(informer, traced)), 0, 'the list reads summaries: judges none, the oldest among them');
  assert.ok(informer.hits >= hits + ids.length, 'every run was answered from memory');
  assert.equal(
    await judges((traced) => objectOf(oldest ?? '', informer, traced)),
    1,
    'the run object wants the whole judgement: judged again',
  );
  assert.ok(informer.whole.has(oldest ?? ''), 'and kept, the latest asked');
  assert.equal(informer.whole.size, WHOLE_KEPT, 'the one asked longest ago went');
});

test('dropInformed takes a run out of its whole judgements too, and a read of the list takes out those the store no longer has', async () => {
  const id = await finished();
  const other = await finished();
  const informer = informerMemo();
  await tick(informer);
  dropInformed(informer, id);
  assert.ok(!informer.runs.has(id) && !informer.whole.has(id));
  const whole = informer.whole.get(other);
  assert.ok(whole);
  informer.whole.set('ghost', whole);
  await listOf(informer);
  assert.ok(!informer.whole.has('ghost'), 'no run of the store has it');
});

test('a run at rest is answered the same bytes by a warm informer, by one that let its whole judgement go, and by none', async () => {
  const id = await finished();
  const asJson = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
  const answers = async (informer: InformerMemo | undefined) =>
    unverified(async () =>
      asJson({
        object: await objectOf(id, informer),
        row: (await runWith(e(), runsSummarized(e(), { home: ROOT, memo: informer ?? informerMemo(), verify: false }))).filter(
          (r) => r.id === id,
        ),
      }),
    );
  const informer = informerMemo();
  await tick(informer);
  const plain = await answers(undefined);
  assert.ok(informer.whole.has(id));
  assert.deepEqual(await answers(informer), plain, 'with its whole judgement kept');
  informer.whole.clear();
  assert.deepEqual(await answers(informer), plain, 'with its summary alone');
});

test('REFUSED: a summary the informer holds otherwise than a fresh one makes a verified list die naming the run (WF_VERIFY_REST)', async () => {
  const id = await finished();
  const informer = informerMemo();
  await tick(informer);
  const entry = informer.runs.get(id);
  assert.ok(entry?.summary);
  informer.runs.set(id, { ...entry, summary: { ...entry.summary, brief: 'doctored' } });
  const served = await unverified(() => listOf(informer));
  assert.equal(served.find((r) => r.id === id)?.brief, 'doctored', 'unverified, the informer answers what it holds');
  await assert.rejects(runWith(e(), runsSummarized(e(), { home: ROOT, memo: informer, verify: true })), Error);
});

test('a read of summaries keeps no whole judgement, so it never takes the place of one a run object asked for', async () => {
  const id = await finished();
  const informer = informerMemo();
  await tick(informer);
  informer.runs.clear();
  informer.whole.clear();
  await unverified(() => listOf(informer));
  assert.equal(informer.runs.get(id)?.summary?.id, id, 'the list kept the run at rest as its summary');
  assert.equal(informer.whole.size, 0);
  await unverified(() => objectOf(id, informer));
  assert.ok(informer.whole.has(id), 'the run object asked for the whole judgement, and it is kept');
});
