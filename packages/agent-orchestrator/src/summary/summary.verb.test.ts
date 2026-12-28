/**
 * Each step of a run's summary says the agent it is given and since when its task at work runs (`agent`, `since`), as the whole list
 * answers it (`RUNS`), on a run started and advanced over the stand-ins: the agent off the workflow it is judged by, `since` off the step's
 * own task alone, null once it has settled.
 *
 * On a store of its own at `ROOT`, given as `ENV`; each test empties the store's runs first.
 */
import { emptyRuns, rewriteRun, runRecord } from '../../testing.ts';
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runGiven, runOver } from '../../test/placed.ts';
import { howOf } from '../summary/how.verb.ts';
import { cardRuns, runsSummarized } from '../summary/summary.verb.ts';
import { judgedFields, unjudgedFields, type RunSummary } from '../summary/run-summary.verb.ts';
import { informerMemo, passStarted } from '../rest/informer.verb.ts';
import type { Env } from '../config/config.store.ts';
import { Effect as RunsEffect } from 'effect';
import { advanceRun, startRun, runWith as runEngine } from '../runner.ts';
import { runObject } from '../object/run.verb.ts';
import { runTimelineOf } from '../object/timeline.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { EngineService as RunsEngine, engineOf } from '../runtime-client.ts';

const ROOT = scratch('wf-summary-');
const RUNS_DIR = path.join(ROOT, 'runs');
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
};
/** Every run's summary, as the whole list judges it (`runsSummarized`), read through the informer and filings `kept` hands. */
const RUNS = {
  handler: (_args: object, kept?: Parameters<typeof howOf>[0]) =>
    RunsEffect.gen(function* () {
      return yield* runsSummarized(yield* RunsEngine, yield* howOf(kept));
    }),
};

const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);
const engine = eachTest(testEngine);
const e = () => engineOf(engine().layer);

beforeEach(() => {
  fs.rmSync(RUNS_DIR, { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(RUNS_DIR, { recursive: true });
});

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const AT = '2026-10-14T09:30:00.000Z';

/** A team of two side-by-side steps, `build` given the agent `ada` from the team's agents and `notes` given none. */
const team = () => {
  const root = scratch('wf-summary-team-');
  fs.mkdirSync(path.join(root, 'agents'));
  fs.writeFileSync(path.join(root, 'agents', 'ada.md'), '---\ndescription: Use this when a change is to be built.\n---\nBuild it.\n');
  const dir = path.join(root, 'work');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nagent: ada\nplace: git\n---\nbuild it\n');
  fs.writeFileSync(path.join(dir, 'notes.md'), '---\nkind: step\nplace: git\n---\nwrite the notes\n');
  return dir;
};

/** The run started on `team`, from the card `card` where one is given, and advanced one pass, so both its steps are filed. */
const started = async (card?: string) => {
  const repo = scratch('wf-summary-repo-');
  stand().world.repository(repo, {});
  const from = card === undefined ? {} : { from: { inbox: card } };
  const run = await runPlaced(startRun({ brief: 'sum me', repo, workflowDir: team(), isolate: true, ...from }));
  await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  return run.id;
};

/** The step `name` of the run `id`, as the whole list answers it. */
const stepOf = async (id: string, name: string) => {
  const list: RunSummary[] = await runWith(e(), RUNS.handler({}));
  const step = list.find((run) => run.id === id)?.steps.find((s) => s.name === name);
  assert.ok(step, `the run ${id} has a step ${name}`);
  return step;
};

test('a step at work says its agent and when its own task started; one given no agent says none, and one settled no since', async () => {
  const id = await started();
  engine().settle(`${id}-build`, 'working', { startedAt: AT, spawnedAt: AT });
  engine().settle(`${id}-notes`, 'working', { startedAt: '2026-10-14T09:00:00.000Z', spawnedAt: '2026-10-14T09:00:00.000Z' });

  const build = await stepOf(id, 'build');
  assert.equal(build.agent, 'ada', 'the agent the step names');
  assert.equal(build.since, AT, "the step's own task's start, not the run's earliest");
  assert.equal((await stepOf(id, 'notes')).agent, null, 'a step given no agent');

  engine().settle(`${id}-build`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await runWith(e(), advanceRun(runRecord(ROOT, id)));
  const done = await stepOf(id, 'build');
  assert.deepEqual([done.agent, done.since], ['ada', null], 'a settled step keeps its agent and is at work since nothing');
});

test("a run's judged fields: the judgement's run-level words, its time at work and tokens off the views, and the same keys left unjudged", async () => {
  const id = await started();
  const run = runRecord(ROOT, id);
  const judged = {
    status: 'running',
    phase: 'running',
    reason: 'Running',
    on: null,
    via: null,
    moving: true,
    cost: null,
    waiting: null,
    holding: null,
    joining: null,
    toDecide: null,
    assignee: null,
  } as const;
  const fields = judgedFields(run, { ...judged, waitingOnYou: [] }, new Map(), []);
  assert.deepEqual(fields, { ...judged, atWork: { ms: 0, since: null, endedAt: null }, tokens: null }, 'no view read: no time, no tokens');
  assert.deepEqual(Object.keys(unjudgedFields()).sort(), Object.keys(fields).sort(), 'a run left unjudged carries the same fields');

  engine().settle(`${id}-build`, 'working', { startedAt: AT, spawnedAt: AT });
  const list: RunSummary[] = await runWith(e(), RUNS.handler({}));
  const row = list.find((r) => r.id === id);
  assert.ok(row, `the run ${id} is listed`);
  assert.equal(row.atWork?.since, AT, "the list's row carries the judged time at work");
});

test('`cardRuns`: each run started from a card with its phase as the list judges it, read now; a run from no card is not answered, and stays in the informer', async () => {
  const fromCard = await started('cache-the-views-k2q9');
  const loose = await started();
  const memo = informerMemo();
  const how = { home: ROOT, memo, verify: false };
  passStarted(memo);
  await runWith(e(), RUNS.handler({}, { runs: memo }));
  assert.ok(memo.runs.has(loose), 'the list, within a pass, kept the run from no card');

  assert.deepEqual(await runWith(e(), cardRuns(e(), how)), [
    { id: fromCard, from: { inbox: 'cache-the-views-k2q9' }, createdAt: runRecord(ROOT, fromCard).createdAt, phase: 'running' },
  ]);
  assert.ok(memo.runs.has(loose), "an inbox read leaves the list's run from no card where it was");

  for (const step of ['build', 'notes'])
    engine().settle(`${fromCard}-${step}`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await runWith(e(), advanceRun(runRecord(ROOT, fromCard)));
  passStarted(memo);
  assert.deepEqual(
    (await runWith(e(), cardRuns(e(), how))).map((r) => r.phase),
    ['succeeded'],
    'its run settled, the phase moves with it: nothing was written on the card',
  );
});

test("a run's start and its queue time are each task's filing as its view says it (`State.filedAt`), on an engine whose feed holds no filing", async () => {
  const id = await started();
  rewriteRun(ROOT, { ...runRecord(ROOT, id), createdAt: '2026-10-14T08:00:00.000Z' });
  const filedAt = async (step: string) => {
    const at = (await RunsEffect.runPromise(e().view(`${id}-${step}`))).state.filedAt;
    assert.ok(at, `the stand-in filed ${step}, and its view says when`);
    return at;
  };
  const [build, notes] = [await filedAt('build'), await filedAt('notes')];
  const spawned = (at: string, ms: number) => new Date(Date.parse(at) + ms).toISOString();
  engine().settle(`${id}-build`, 'working', { startedAt: spawned(build, 1000), spawnedAt: spawned(build, 1000) });
  engine().settle(`${id}-notes`, 'working', { startedAt: spawned(notes, 3000), spawnedAt: spawned(notes, 3000) });

  const list: RunSummary[] = await runWith(e(), RUNS.handler({}));
  assert.equal(list.find((r) => r.id === id)?.startedAt, [build, notes].sort()[0], "the list's start is the first filing, not `createdAt`");
  const object = await runWith(
    e(),
    RunsEffect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), StoreRoot, ROOT),
  );
  assert.ok(!('unjudged' in object), 'the run is judged');
  assert.equal(object.status.startedAt, [build, notes].sort()[0], "the object's start is the first filing");
  const clock = await runWith(e(), RunsEffect.provideService(runTimelineOf(runRecord(ROOT, id)), StoreRoot, ROOT));
  assert.ok(!('unjudged' in clock), 'the timeline is judged');
  assert.equal(clock.run.queuedMs, 4000, 'each task queued from its filing to its spawn, summed');
});
