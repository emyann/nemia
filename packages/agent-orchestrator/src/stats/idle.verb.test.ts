/**
 * The pass's write of how long a factory is at work or idle (`activity_spans`), walked through the step itself (`tickRun`) over the test
 * engine and the test place, on a store of its own: each step's views are the engine's of every task the runs filed. Time passes by the
 * rows moved back (`aged`), which is what a later look sees.
 */
import { clearFactories, createFactoryAt, emptyRuns, runRecord } from '../../testing.ts';
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runGiven, runOver } from '../../test/placed.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { putPause, resumePause } from '../pause/pause.store.ts';
import { runTasks } from '../record/record.ts';
import { startRun, runWith as runEngine } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { tickRun } from '../tick/tick.verb.ts';
import { freshWorkingSet } from '../tick/working-set.verb.ts';
import { activityWritten } from './idle.verb.ts';

const ROOT = scratch('wf-idle-');
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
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

const db = <T>(use: (open: DatabaseSync) => T) => {
  const open = new DatabaseSync(keyspaceFile(ROOT));
  try {
    return use(open);
  } finally {
    open.close();
  }
};

beforeEach(() => {
  emptyRuns(ROOT);
  clearFactories(ROOT);
  if (fs.existsSync(keyspaceFile(ROOT))) db((open) => open.exec('DELETE FROM activity_spans'));
});

const WORK = "---\nkind: step\nplace: folder\ncheck: 'true'\n---\nwork it\n";

/** A run of one step with a check and a gate, and of what `more` names after it, started and not yet passed over. */
const started = (more: Readonly<Record<string, string>> = {}, gates = ['work']) => {
  const dir = scratch('wf-idle-team-');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, text] of Object.entries({ 'work.md': WORK, ...more })) fs.writeFileSync(path.join(dir, name), text);
  const repo = scratch('wf-idle-repo-');
  stand().world.repository(repo, {});
  return runPlaced(startRun({ brief: 'time me', repo, workflowDir: dir, gates }));
};

const tasksOf = (id: string) => runTasks(runRecord(ROOT, id));

/** One step of the daemon over `workingSet`, the runtime reporting each task it was filed of `run`, and `others` of no run, not settled. */
const stepOver = (run: string, workingSet = freshWorkingSet(), others: readonly string[] = []) => {
  const base = engineOf(engine().layer);
  const tick = () =>
    Effect.map(
      Effect.forEach(
        [...tasksOf(run), ...others].filter((id) => engine().filings.includes(id)),
        (id) => base.view(id),
      ),
      (views) => ({ tasks: 0, actions: 0, running: {}, views: views.filter((v) => !v.state.settled) }),
    );
  return runWith(Object.assign(base, { tick, tallied: undefined }), tickRun({ repo: ROOT, workingSet, verifyRest: false }));
};

const spans = (factory = 'default') =>
  db((open) =>
    open
      .prepare('SELECT state, from_ms, to_ms, seen_ms, idle_since_ms FROM activity_spans WHERE factory = ? ORDER BY from_ms')
      .all(factory)
      .map((r) => ({
        state: String(r.state),
        from: Number(r.from_ms),
        to: r.to_ms === null ? null : Number(r.to_ms),
        since: r.idle_since_ms === null ? null : Number(r.idle_since_ms),
      })),
  );

/** Every row moved `ms` back, as if that long had passed since. */
const aged = (ms: number) =>
  db((open) =>
    open
      .prepare(
        'UPDATE activity_spans SET from_ms = from_ms - ?1, to_ms = to_ms - ?1, seen_ms = seen_ms - ?1, idle_since_ms = idle_since_ms - ?1',
      )
      .run(ms),
  );

const words = (factory?: string) => spans(factory).map((s) => [s.state, s.to === null ? 'open' : 'ended']);

/** The run brought to its check, which the runtime reports at work, or to its gate once the check has passed. */
const atCheck = async (id: string) => {
  await stepOver(id);
  engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await stepOver(id);
  const check = tasksOf(id).find((task) => task !== `${id}-work`);
  assert.ok(check, 'the check is filed');
  engine().settle(check, 'working', { startedAt: AT, spawnedAt: AT });
  return check;
};
const atGate = async (id: string) => {
  const check = await atCheck(id);
  engine().settle(check, 'succeeded', { startedAt: AT, spawnedAt: AT, exitCode: 0 });
};

test('a check at work keeps its factory busy, and the gate after it waits on a person', async () => {
  const run = await started();
  const check = await atCheck(run.id);
  await stepOver(run.id);
  assert.deepEqual(words().at(-1), ['busy', 'open']);
  aged(1_000);
  engine().settle(check, 'succeeded', { startedAt: AT, spawnedAt: AT, exitCode: 0 });
  await stepOver(run.id);
  assert.deepEqual(words().slice(-2), [
    ['busy', 'ended'],
    ['person', 'open'],
  ]);
  assert.deepEqual(words('').at(-1), ['person', 'open'], 'all together wait on a person too');
});

test('a run whose wait node waits on a program is outside; a factory with no run and no card is empty; and a session of no run moves neither', async () => {
  createFactoryAt(ROOT, { name: 'mill', volumes: [], workflows: [], hires: {}, schedules: {} });
  const run = await started({ 'ready.md': '---\nkind: wait\nafter: work\nwaitsFor: [ready]\n---\n' }, []);
  await atGate(run.id);
  await stepOver(run.id);
  await stepOver(run.id);
  const idle = [words().at(-1), words('mill').at(-1), words('').at(-1)];
  assert.deepEqual(idle, [
    ['outside', 'open'],
    ['empty', 'open'],
    ['outside', 'open'],
  ]);
  aged(1_000);
  const base = engineOf(engine().layer);
  await runWith(base, base.file({ id: 'watch', brief: 'watch', cwd: ROOT }));
  engine().settle('watch', 'working', { startedAt: AT, spawnedAt: AT });
  await stepOver(run.id, freshWorkingSet(), ['watch']);
  assert.deepEqual([words().at(-1), words('mill').at(-1), words('').at(-1)], idle);
});

test('a pause holds a factory that waited on a person, idle since it went idle', async () => {
  const run = await started();
  await atGate(run.id);
  await stepOver(run.id);
  aged(1_000);
  const since = spans().at(-1)?.since;
  putPause(ROOT, { by: 'ann' });
  try {
    await stepOver(run.id);
    assert.deepEqual(words().at(-1), ['held', 'open']);
    assert.equal(spans().at(-1)?.since, since);
  } finally {
    resumePause(ROOT);
  }
});

test('a daemon started again within the gap goes on with the row, and one down for longer closes it where it was seen', async () => {
  const run = await started();
  await atGate(run.id);
  await stepOver(run.id);
  aged(90_000);
  const before = spans().at(-1);
  await stepOver(run.id, freshWorkingSet());
  assert.deepEqual(spans().at(-1), before);
  aged(600_000);
  const seen = db((open) => open.prepare("SELECT seen_ms FROM activity_spans WHERE factory = 'default' AND to_ms IS NULL").get()?.seen_ms);
  await stepOver(run.id, freshWorkingSet());
  assert.deepEqual(words().slice(-2), [
    ['person', 'ended'],
    ['person', 'open'],
  ]);
  assert.equal(spans().at(-2)?.to, seen);
});

test('a factory whose open run was not observed yet is left as it was', async () => {
  const run = await started();
  await atGate(run.id);
  await stepOver(run.id);
  aged(1_000);
  const before = [spans(), spans('')];
  await runWith(engineOf(engine().layer), activityWritten({ ...freshWorkingSet(), queuedIn: new Set() }));
  assert.deepEqual([spans(), spans('')], before);
});
