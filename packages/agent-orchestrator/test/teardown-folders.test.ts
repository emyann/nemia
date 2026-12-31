/**
 * How long a finished run keeps its work folder and its transcripts, told as a story on the stage (`staged`): each checkpoint ends a run of
 * a workflow that works in a folder, moves the sweep's clock alone, and reads what stands on the disk beside what the store serves and
 * what its feed says. Which days hold, when a folder goes and how long a notice is are proved
 * (`contracts/folder-retention.contract.ts`): here is what the sweep does with them. The runtime is its stand-in, which keeps the
 * transcripts it is told (`keeps`) and removes them as the runtime does, one in the machine user's own folder left.
 */
import { runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { clockAt } from './steered.ts';
import { configGiven } from './config-given.ts';
import { readFeed } from './feed-sync.ts';
import { told } from './typed.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';
import type { FactoryRetentionSet } from 'objects';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { cancelRun, retentionSet, retryRun, runWith as runEngine, startRun } from '../src/runner.ts';
import { NotFound } from '../src/refusal/refusal.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { runCache } from '../src/store-files/paths.store.ts';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { teardownOnce } from '../src/teardown/teardown.verb.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { hold, unhold } from '../src/wait/wait.verb.ts';

const ROOT = scratch('wf-teardown-folders-');
const STARTED = Date.now();
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => STARTED + days * DAY;
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

/** The store and its settings: a checkpoint that sets one sets it here, for its own scope. */
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: '50',
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_KEEP_WORKTREES: undefined,
  WF_TEARDOWN_SUCCEEDED_DAYS: undefined,
  WF_TEARDOWN_FAILED_DAYS: undefined,
  WF_TEARDOWN_TRANSCRIPTS_DAYS: undefined,
};
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };
const engine = () => Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET), tallied: undefined });

/** A workflow that works in a folder, of the steps given by name. */
const workflow = (steps: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [name, more] of Object.entries(steps))
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\nplace: folder\nharness: codex\n${more}---\nwork it\n`);
  return dir;
};
const ONE = workflow({ work: '' });
const GATED = workflow({ work: 'gate: true\n', ship: 'after: work\n' });

const tick = () => stage.runWith(engine(), tickRun({ repo: ROOT }));
const tasksOf = (id: string) => [...stage.board().tasks].filter(([task]) => task.startsWith(`${id}-`)).map(([task]) => task);
const filed = async (id: string) => {
  for (let k = 0; k < 6 && tasksOf(id).length === 0; k++) await tick();
  const [task] = tasksOf(id).slice(-1);
  assert.ok(task, `${id} has a task`);
  return task;
};

/** A run of `folder`, its first step at work, with a file in its work folder and a product; its session keeps a transcript of 30 bytes. */
async function started(folder = ONE, more: { after?: string[] } = {}) {
  const { id } = await stage.runPlaced(startRun({ brief: 'do it', workflowDir: folder, ...more }));
  const task = await filed(id);
  const work = runRecord(ROOT, id).steps.work.workspace!;
  fs.mkdirSync(work, { recursive: true });
  fs.writeFileSync(path.join(work, 'draft.md'), 'x'.repeat(100));
  const product = path.join(ROOT, 'runs', id, 'artifacts', 'work', 'report.md');
  fs.mkdirSync(path.dirname(product), { recursive: true });
  fs.writeFileSync(product, 'kept');
  await keeps(id, task, `s-${id}`);
  return { id, task, work, product };
}

/**
 * The runtime told that `task` keeps the transcript of `session`, with a record of the same session in the user's own folder and another
 * session wholly there, and the first given its row.
 */
const keeps = async (id: string, task: string, session: string) => {
  stage.board().keeps(task, {
    records: 50,
    sessions: [
      { name: task, sessionId: session, place: 'Handed', bytes: 30 },
      { name: task, sessionId: session, place: 'UsersOwn', bytes: 20 },
      { name: task, sessionId: `own-${session}`, place: 'UsersOwn', bytes: 20 },
    ],
  });
  await transcriptsSeen(id, [{ session, task, size: 30 }]);
};

/** The records the runtime still keeps of `task`, each by its place and its session. */
const recordsOf = async (task: string) => {
  const { tasks } = await stage.runWith(
    engine(),
    Effect.flatMap(EngineService, (e) => e.kept()),
  );
  return tasks.find((one) => one.taskId === task)?.sessions?.map(({ place, sessionId }) => `${place} ${sessionId}`);
};

/** What the sweep of the disk read of the run's transcripts written as it writes it. */
const transcriptsSeen = (id: string, transcripts: { session: string; task: string; size: number }[]) =>
  stage.runWith(
    engine(),
    Effect.gen(function* () {
      const door = yield* RunDoor;
      const stamp = yield* door.runs.stamp(RunId.read(id));
      yield* door.products.measured(id, { stamp: stamp ?? '', sizes: new Map(), transcripts });
    }),
  );

/** The task of the run's step settled, and passes until the run rests. */
const settled = async (id: string, how: 'succeeded' | 'failed' = 'succeeded') => {
  const task = await filed(id);
  stage.board().settle(task, how, how === 'failed' ? {} : { outcome: 'done', summary: 'did it', artifacts: [], needs: null });
  for (let k = 0; k < 4; k++) await tick();
};
const finished = async (how: 'succeeded' | 'failed' = 'succeeded') => {
  const run = await started();
  await settled(run.id, how);
  return run;
};

/** The daemon's sweeps of a few seconds at `at`, over the stage's place: each judges a few folders alone. */
const sweep = async (at: number) => {
  await tick();
  await tick();
  const once = teardownOnce().pipe(
    Effect.provide(configGiven(ROOT, ENV)),
    Effect.provide(stage.place().layer),
    Effect.provide(clockAt({ now: at })),
  );
  for (let k = 0; k < 3; k++) await runEngine(engine(), once);
};

/** The run as the list serves it. */
const statusOf = async (id: string) => {
  const { items } = await stage.runWith(engine(), runList({ limit: 200 }));
  const run = items.find((r) => r.metadata.name === id);
  assert.ok(run, `${id} is listed`);
  return run.status;
};
const dutyOf = async (id: string, name: string) => (await statusOf(id)).teardown?.duties.find((duty) => duty.name === name);

/** Which transcripts of the run its rows say are there. */
const transcriptsOf = (id: string) =>
  rows<{ name: string }>("SELECT name FROM run_folders WHERE run = ? AND kind = 'transcript' AND state = 'there'", id);
const rows = <T extends object>(sql: string, ...at: (string | number)[]) =>
  Effect.runPromise(Effect.flatMap(keyspaceAt(keyspaceFile(ROOT)), (ks) => ks.rows.all<T>(sql, at)));

/** Whether the run has its work folder and its transcript, in that order. */
const has = async (run: { id: string; work: string }) => [fs.existsSync(run.work), (await transcriptsOf(run.id)).length > 0];
/** The lines of the feed about the run for `reason`: a folder to go, or gone. */
const linesOf = (id: string, reason: string) =>
  readFeed(ROOT).lines.flatMap((line) => ('reason' in line && line.reason === reason && line.note?.startsWith(id) ? [line.note] : []));
const said = (id: string, reason: string) => linesOf(id, reason).length;

/** The days the factory of every run here sets for its own, by `nemia retention`; a clock left out follows the server. */
const factoryKeeps = (own: FactoryRetentionSet) =>
  stage.runWith(engine(), retentionSet(DEFAULT_NAMESPACE, { succeeded: 'server', failed: 'server', transcripts: 'server', ...own }, false));

/** The run given a date before which none of its folders goes, as the migration gives one that had ended. */
const given = async (id: string, at: number) => {
  const ks = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
  await Effect.runPromise(
    ks.within((tx) => tx.rows.run('UPDATE runs SET folders_not_before = ?, teardown_due = 0 WHERE name = ?', [at, id])),
  );
};

describe('a finished run lets its work folder and its transcripts go once their days are over', () => {
  const s = story(test);
  s.test('three days after a success its work folder goes, its files, inputs and result kept, and a retry is refused', async () => {
    const run = await finished();
    await sweep(inDays(2));
    assert.deepEqual(await has(run), [true, true]);
    const due = await dutyOf(run.id, 'work');
    assert.ok(due?.dueAt && Date.parse(due.dueAt) >= inDays(3) && Date.parse(due.dueAt) < inDays(3.1), `it says the day: ${due?.dueAt}`);
    await sweep(inDays(3.2));
    assert.deepEqual(await has(run), [false, true], 'the work folder alone went');
    assert.equal(fs.readFileSync(run.product, 'utf8'), 'kept');
    await tick();
    const status = await statusOf(run.id);
    assert.deepEqual([status.status, status.onDisk.work, (status.pruned?.work?.bytes ?? 0) >= 100], ['succeeded', false, true]);
    assert.equal(said(run.id, 'FoldersGone'), 1);
    await assert.rejects(stage.runWith(engine(), retryRun(run.id, 'work', { mode: 'fresh' })));
    await sweep(inDays(29));
    assert.deepEqual(await has(run), [false, true]);
    await sweep(inDays(31));
    assert.deepEqual(await has(run), [false, false], 'thirty days on, its transcript too');
    const duty = await dutyOf(run.id, 'transcripts');
    assert.deepEqual([duty?.state, duty?.message, said(run.id, 'FoldersGone')], ['done', null, 2]);
    const own = [`UsersOwn s-${run.id}`, `UsersOwn own-s-${run.id}`];
    assert.deepEqual(await recordsOf(run.task), own, "the person's own transcripts stay, and are no failure");
  });
  s.test('seven days after a failure, and after a cancel', async () => {
    const failed = await finished('failed');
    const off = await started();
    await stage.runWith(engine(), cancelRun(off.id));
    stage.board().settle(off.task, 'stopped', {});
    for (let k = 0; k < 4; k++) await tick();
    await sweep(inDays(6.5));
    for (const run of [failed, off]) assert.deepEqual(await has(run), [true, true]);
    await sweep(inDays(7.2));
    for (const run of [failed, off]) assert.deepEqual(await has(run), [false, true]);
  });
  s.test('a run at a gate loses nothing, however long it waits', async () => {
    const run = await started(GATED);
    await settled(run.id);
    await sweep(inDays(400));
    const { status, teardown } = await statusOf(run.id);
    assert.deepEqual([status, teardown, ...(await has(run))], ['awaiting approval', null, true, true]);
  });
  s.test('a run in flight loses nothing', async () => {
    const run = await started();
    await sweep(inDays(400));
    assert.deepEqual([(await statusOf(run.id)).teardown, ...(await has(run))], [null, true, true]);
  });
  s.test('a held run, cancelled or failed, loses nothing until it is let go', async () => {
    const run = await started(GATED);
    await settled(run.id);
    const lost = await finished('failed');
    for (const { id } of [run, lost]) await stage.runWith(engine(), hold(id, []));
    await stage.runWith(engine(), cancelRun(run.id));
    await tick();
    await sweep(inDays(400));
    for (const each of [run, lost]) assert.deepEqual(await has(each), [true, true]);
    assert.equal((await dutyOf(run.id, 'work'))?.dueAt, undefined);
    for (const { id } of [run, lost]) await stage.runWith(engine(), unhold(id));
    await tick();
    await sweep(inDays(400.1));
    for (const each of [run, lost]) assert.deepEqual(await has(each), [false, false]);
  });
  s.test('a run a later run was started after loses nothing until that one is over', async () => {
    const run = await finished();
    const later = await started(ONE, { after: [run.id] });
    await sweep(inDays(400));
    assert.deepEqual(await has(run), [true, true]);
    await settled(later.id);
    await sweep(inDays(400.1));
    assert.deepEqual(await has(run), [false, false]);
  });
  s.test("a factory's own days hold over the server's, shorter and longer, for the folder and for the transcript", async () => {
    const run = await finished();
    await factoryKeeps({ succeeded: 10, transcripts: 40 });
    await sweep(inDays(9));
    assert.deepEqual(await has(run), [true, true], "past the server's three days, inside the factory's ten");
    await factoryKeeps({ succeeded: 1, transcripts: 40 });
    await sweep(inDays(2));
    assert.deepEqual(await has(run), [false, true], "inside the server's three days, past the factory's one");
    await sweep(inDays(35));
    assert.deepEqual(await has(run), [false, true]);
    await factoryKeeps({ transcripts: 1 });
    await sweep(inDays(2));
    assert.deepEqual(await has(run), [false, false]);
    await factoryKeeps({});
  });
  s.test('never keeps each with no date, set by the server or by the factory', async (t) => {
    const run = await finished();
    const lost = await finished('failed');
    t.onTestFinished(() => void Object.assign(ENV, { WF_TEARDOWN_SUCCEEDED_DAYS: undefined, WF_TEARDOWN_TRANSCRIPTS_DAYS: undefined }));
    Object.assign(ENV, { WF_TEARDOWN_SUCCEEDED_DAYS: 'never', WF_TEARDOWN_TRANSCRIPTS_DAYS: 'never' });
    await factoryKeeps({ failed: 99_999 });
    await sweep(inDays(4000));
    for (const each of [run, lost]) assert.deepEqual(await has(each), [true, true]);
    assert.deepEqual([(await dutyOf(run.id, 'work'))?.dueAt, (await dutyOf(run.id, 'transcripts'))?.dueAt], [undefined, undefined]);
    await factoryKeeps({});
  });
  s.test('a transcript something else removed is said gone, and no error', async () => {
    const run = await finished();
    await transcriptsSeen(run.id, []);
    await sweep(inDays(1));
    const duty = await dutyOf(run.id, 'transcripts');
    assert.deepEqual([duty?.state, runRecord(ROOT, run.id).letGo?.early], ['done', true]);
    assert.match(duty?.message ?? '', /before their time/);
  });
  s.test('where its transcript went and its folder stands, a retry that continues is refused and a fresh one is taken', async () => {
    const run = await finished('failed');
    await factoryKeeps({ failed: 99_999, transcripts: 0 });
    await sweep(inDays(1));
    assert.deepEqual(await has(run), [true, false]);
    await assert.rejects(
      stage.runWith(engine(), retryRun(run.id, 'work', { mode: 'continue' })),
      (err: { details?: { causes?: { reason: string }[] } }) => {
        assert.deepEqual(
          err.details?.causes?.map((cause) => cause.reason),
          ['TranscriptGone'],
        );
        return true;
      },
    );
    await stage.runWith(engine(), retryRun(run.id, 'work', { mode: 'fresh' }));
    await factoryKeeps({});
    await tick();
    await settled(run.id);
  });
  s.test(
    'a run past its days when they first came is announced once, with its size, stands on the sixth day and goes a week later',
    async () => {
      const run = await finished();
      await given(run.id, inDays(107));
      await sweep(inDays(100));
      assert.deepEqual([...(await has(run)), said(run.id, 'FoldersDue')], [true, true, 2], 'the folder and the transcript, each said');
      assert.match(linesOf(run.id, 'FoldersDue').join('\n'), /its work folder, \d/);
      await sweep(inDays(106));
      assert.deepEqual([...(await has(run)), said(run.id, 'FoldersDue')], [true, true, 2]);
      await sweep(inDays(107.1));
      assert.deepEqual([...(await has(run)), said(run.id, 'FoldersGone')], [false, false, 2]);
    },
  );
  s.test('more announced runs than one sweep lets go of all go in the sweeps after their day, each announced once', async () => {
    const runs = [];
    for (let k = 0; k < 23; k++) runs.push(await finished());
    for (const day of [4, 4.1, 4.2]) await sweep(inDays(day));
    for (const { id } of runs) await given(id, inDays(107));
    for (const day of [100, 107.1]) await sweep(inDays(day));
    for (const run of runs) assert.deepEqual([...(await has(run)), said(run.id, 'FoldersDue')], [false, false, 1]);
  });
  s.test('a dry run of new days says who sets each and what is past them, and changes nothing', async () => {
    const run = await finished();
    const preview = await stage.runWith(engine(), retentionSet(DEFAULT_NAMESPACE, { succeeded: 0, transcripts: 'never' }, true));
    assert.deepEqual(preview.retention, {
      succeeded: { days: 0, by: 'factory' },
      failed: { days: 7, by: 'server' },
      transcripts: { days: null, by: 'factory' },
    });
    assert.ok(preview.past.runs >= 1);
    await sweep(inDays(1));
    assert.deepEqual(await has(run), [true, true]);
    const held = await stage.runWith(engine(), retentionSet(DEFAULT_NAMESPACE, {}, true));
    assert.deepEqual(held.retention.succeeded, { days: 3, by: 'server' });
    await assert.rejects(stage.runWith(engine(), retentionSet('nowhere', {}, false)), NotFound);
  });
  s.test('announced late, as by a daemon that was off, it still has its whole week', async () => {
    const run = await finished();
    await given(run.id, inDays(107));
    await sweep(inDays(120));
    assert.deepEqual(await has(run), [true, true]);
    await sweep(inDays(126.9));
    assert.deepEqual(await has(run), [true, true]);
    await sweep(inDays(127.1));
    assert.deepEqual(await has(run), [false, false]);
  });
  s.test('a daemon stopped between a mark and its removal: the next sweep finishes, whatever the days', async () => {
    const run = await finished();
    await sweep(inDays(0.1));
    await stage.runWith(
      engine(),
      Effect.gen(function* () {
        const { runs } = yield* RunDoor;
        const id = RunId.read(run.id);
        const at = new Date().toISOString();
        yield* runs.prune(id, { at, worktrees: [], work: { at, bytes: 100 } });
        yield* runs.letGo(id, { at, tasks: [run.task], bytes: 30 }, (yield* runs.stamp(id)) ?? '');
      }),
    );
    await sweep(inDays(0.2));
    assert.deepEqual(await has(run), [false, false]);
    assert.equal((await statusOf(run.id)).teardown?.state, 'done');
  });
  s.test('a daemon stopped once the work folder went and before its cache: the next sweep removes the cache', async () => {
    const run = await finished();
    const cache = runCache(ROOT, run.id);
    fs.rmSync(path.dirname(run.work), { recursive: true });
    fs.mkdirSync(cache, { recursive: true });
    await stage.runWith(
      engine(),
      Effect.gen(function* () {
        const at = new Date().toISOString();
        yield* (yield* RunDoor).runs.prune(RunId.read(run.id), { at, worktrees: [], work: { at, bytes: 100 } });
      }),
    );
    await sweep(inDays(0.2));
    assert.equal(fs.existsSync(cache), false);
  });
});
