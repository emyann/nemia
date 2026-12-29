/**
 * What the daemon's pass records of a run's observed status (`runStatusesObserved`, `/registry/runstatus/<id>`): a step finishing moves the
 * run's revision, so a watch from before it is handed the run once, MODIFIED; and a status that did not change across passes writes
 * nothing, a run going measured at a later instant included (the times measured to the read are left out of what is compared). Walked
 * through the pass (`tickRun`) over the test engine and the test place, with the informer a daemon keeps.
 *
 * On a store of its own at `ROOT`, given as `ENV`.
 */
import { emptyRuns, plantRun, runRecord, runText } from '../../testing.ts';
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runGiven, runOver } from '../../test/placed.ts';
import { advanceRun, startRun, runWith as runEngine } from '../runner.ts';
import { tickRun } from './tick.verb.ts';
import { freshWorkingSet } from './working-set.verb.ts';
import { dropInformed, Informer, informerMemo, type InformerMemo } from '../rest/informer.verb.ts';
import { engineOf } from '../runtime-client.ts';
import { keyspaceHead } from '../list-watch/kind-watch.store.ts';
import { runList } from '../run-list/run-list.verb.ts';
import { runStatusesPassed } from '../run-status/run-status.verb.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { keyspaceFile } from '../keyspace/keyspace.store.ts';
import { readFeed } from '../../test/feed-sync.ts';
import { isRunLine } from '../feed/index.ts';

const ROOT = scratch('wf-run-status-pass-');
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '0',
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
const e = () =>
  Object.assign(engineOf(engine().layer), {
    tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [] }),
    tallied: undefined,
  });

beforeEach(() => {
  fs.rmSync(path.join(ROOT, 'runs'), { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
});

/**
 * A run of one step, `work`, advanced one pass so its step is filed, its session at work; with a gate on `work`, its step signed and
 * waiting at it.
 */
const atWork = async (gates: string[] = []) => {
  const dir = scratch('wf-run-status-team-');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'work.md'), '---\nkind: step\nplace: folder\n---\nwork it\n');
  const repo = scratch('wf-run-status-repo-');
  stand().world.repository(repo, {});
  const run = await runPlaced(startRun({ brief: 'record me', repo, workflowDir: dir, gates }));
  await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  if (gates.length === 0) engine().settle(`${run.id}-work`, 'working', { startedAt: AT, spawnedAt: AT });
  else {
    engine().settle(`${run.id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
    await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  }
  return run;
};

/** One pass of the daemon over the store, through the informer `memo`. */
const pass = (memo: InformerMemo) =>
  runWith(e(), tickRun({ repo: ROOT, workingSet: freshWorkingSet(), verifyRest: false }).pipe(Effect.provideService(Informer, memo)));

test('a step finishing moves the run: its status record is written at a revision past the one before', async () => {
  const run = await atWork();
  const memo = informerMemo();
  await pass(memo);
  const before = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.ok(before !== undefined, 'the pass recorded the run it judged');
  const head = await runPlaced(keyspaceHead());
  engine().settle(`${run.id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await pass(memo);
  const moved = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.ok(moved !== undefined && moved.revision > before.revision, 'its status record moved');
  assert.ok(head > 0 && moved.revision > head, "the run's status record moved after the head a watch would resume from");
});

test('a status unchanged across passes writes nothing, a run going measured at a later instant included', async () => {
  const run = await atWork();
  const memo = informerMemo();
  await pass(memo);
  await pass(memo);
  const first = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.ok(first !== undefined);
  await pass(memo);
  const second = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.equal(second?.revision, first.revision);
});

test('a run waiting at its gate, unchanged across passes, keeps its record at the revision it had', async () => {
  const run = await atWork(['work']);
  const memo = informerMemo();
  await pass(memo);
  const first = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.equal(first?.record.status.state, 'waiting');
  await pass(memo);
  await pass(memo);
  const later = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.equal(later?.revision, first?.revision);
});

/** The runs list as the api reads it, plain or asked by state, through `memo`. */
const listed = (fieldSelector?: string) => runWith(e(), Effect.andThen(runStatusesPassed(e()), runList({ fieldSelector })));

/** `answer` without what a read measures or stamps: the instant, the clocks, and each run's revision. */
const unstamped = (answer: object) =>
  JSON.parse(
    JSON.stringify(answer, (key, value) => (['asOf', 'clock', 'wallMs', 'resourceVersion'].includes(key) ? undefined : value)),
  ) satisfies object;

test('a run served from the record the pass wrote is the run judged on demand, in a plain list and in a list asked by state', async () => {
  await atWork(['work']);
  const memo = informerMemo();
  const plain = unstamped(await listed());
  const byState = unstamped(await listed('status.state=waiting'));
  await pass(memo);
  assert.deepEqual(unstamped(await listed()), plain);
  assert.deepEqual(unstamped(await listed('status.state=waiting')), byState);
});

test('a process with no informer records the status of the runs it reconciles, with their metadata', async () => {
  const run = await atWork();
  await runWith(e(), tickRun({ repo: ROOT, workingSet: freshWorkingSet(), verifyRest: false }));
  const held = (await runPlaced(runStatusesHeld())).get(run.id);
  assert.ok(held !== undefined, 'the status is recorded though the process keeps no informer');
  assert.equal(held.record.metadata.name, run.id);
  assert.equal(held.record.metadata.namespace, 'default');
  assert.equal(held.record.metadata.labels.factory, 'default');
});

/** A run whose one step is signed and done, advanced until it is finished. */
const finishedRun = async () => {
  const run = await atWork();
  engine().settle(`${run.id}-work`, 'succeeded', { closeout: SIGNED, startedAt: AT, spawnedAt: AT });
  await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  return run;
};

/** One pass of the daemon through the informer `memo` and the rest memo `rest`, both kept across passes. */
const passOver = (memo: InformerMemo, rest: ReturnType<typeof freshWorkingSet>) =>
  runWith(e(), tickRun({ repo: ROOT, workingSet: rest, verifyRest: false }).pipe(Effect.provideService(Informer, memo)));

test('a finished run is written once: the passes after build and write nothing of it, and what moves it brings it back', async () => {
  const done = [await finishedRun(), await finishedRun(), await finishedRun()];
  const open = await atWork();
  const memo = informerMemo();
  const rest = freshWorkingSet();
  await passOver(memo, rest);
  const held = await runPlaced(runStatusesHeld());
  assert.equal(held.get(done[0].id)?.record.status.state, 'finished');
  assert.equal(held.get(open.id)?.record.status.state, 'inFlight');
  await passOver(memo, rest);
  const head = await runPlaced(keyspaceHead());
  await passOver(memo, rest);
  assert.equal(await runPlaced(keyspaceHead()), head, 'nothing is written');
  const neighbour = memo.runs.get(done[1].id);
  assert.ok(neighbour !== undefined, 'the informer holds a finished neighbour');
  dropInformed(memo, done[0].id);
  assert.equal(memo.runs.has(done[0].id), false);
  plantRun(ROOT, done[0].id, runText(ROOT, done[0].id) ?? '');
  await passOver(memo, rest);
  assert.ok(memo.runs.has(done[0].id), 'a run a write names comes back, is judged again and observed again');
  assert.equal(memo.runs.get(done[1].id), neighbour, 'its neighbours stay out of the working set');
});

test('a finished run whose facts row holds another clock has the row written once, with the clock its list says, and a quiet pass leaves it', async () => {
  const run = await finishedRun();
  await passOver(informerMemo(), freshWorkingSet());
  const db = new DatabaseSync(keyspaceFile(ROOT));
  const reopened = () => db.prepare("UPDATE runs SET open = 1 WHERE namespace = '' AND name = ?").run(run.id);
  const row = () => {
    const held = db.prepare('SELECT day, doc FROM run_facts WHERE run = ?').get(run.id);
    return { day: held?.day, clock: JSON.parse(String(held?.doc)).clock };
  };
  try {
    const { clock } = row();
    assert.deepEqual(clock, (await runPlaced(runStatusesHeld())).get(run.id)?.record.status.clock);
    db.prepare("UPDATE run_facts SET day = 'stale', doc = json_set(doc, '$.clock.checksMs', 7) WHERE run = ?").run(run.id);
    reopened();
    await passOver(informerMemo(), freshWorkingSet());
    assert.deepEqual(row().clock, clock);
    assert.notEqual(row().day, 'stale');
    db.prepare("UPDATE run_facts SET day = 'untouched' WHERE run = ?").run(run.id);
    reopened();
    await passOver(informerMemo(), freshWorkingSet());
    assert.equal(row().day, 'untouched');
  } finally {
    db.close();
  }
});

describe('a finished run a release reopens to count its clock again writes no line in the feed for a step an older release', () => {
  test.each([
    ['noted otherwise', { note: 'the run landed on main as 39e376f' }],
    ['worded otherwise under the same reason', { word: 'sent → ' }],
  ])('%s', async (_, said) => {
    const run = await finishedRun();
    await passOver(informerMemo(), freshWorkingSet());
    const linesOf = () => readFeed(ROOT, 0).lines.filter((l) => isRunLine(l) && l.run === run.id);
    const db = new DatabaseSync(keyspaceFile(ROOT));
    const checksMs = () => db.prepare("SELECT json_extract(doc, '$.clock.checksMs') AS ms FROM run_facts WHERE run = ?").get(run.id)?.ms;
    try {
      const counted = checksMs();
      const reworded = db
        .prepare(
          "UPDATE feed SET line = json_patch(line, ?) WHERE json_extract(line, '$.run') = ? AND json_extract(line, '$.step') = 'work' AND json_extract(line, '$.reason') = 'Succeeded'",
        )
        .run(JSON.stringify(said), run.id);
      assert.equal(reworded.changes, 1, 'the feed holds the step as an older release said it');
      db.prepare("UPDATE run_facts SET doc = json_set(doc, '$.clock.checksMs', 7) WHERE run = ?").run(run.id);
      db.prepare("UPDATE runs SET open = 1 WHERE namespace = '' AND name = ?").run(run.id);
      const before = linesOf();
      await passOver(informerMemo(), freshWorkingSet());
      assert.equal(checksMs(), counted, 'the pass counted the clock again');
      assert.deepEqual(linesOf(), before);
    } finally {
      db.close();
    }
  });
});
