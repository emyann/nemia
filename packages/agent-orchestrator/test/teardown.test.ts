/**
 * A run's teardown, told as a story on `story(t)` and the stage (`staged`): one test place and one engine's stand-in for its checkpoints,
 * since its runs share one store and a sweep reads every row that is due. Each checkpoint ends a run, moves the sweep's clock alone, and
 * reads what the store serves (`status.teardown`) beside what stands on the disk. When a teardown is due, the order of its reasons and when
 * the sweep looks again are proved (`contracts/run-teardown.contract.ts`): here is what the sweep does with them. What only git shows — a
 * worktree locked, on no branch or holding changes, a branch deleted on the remote — is walked in teardown-held.boundary.test.ts, and a
 * process that works in one in left-behind.boundary.test.ts.
 *
 * And what `up` forks beside it: the journals' import, and the sweep of the store's disk (`disk`).
 */
import { runRecord, runText, taskIdsOf } from '../testing.ts';
import { configGiven } from './config-given.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect, Fiber, Layer, Logger, PubSub, References } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { clockAt, steeredClock } from './steered.ts';
import { runCache } from '../src/record/places.store.ts';
import type { PlaceOutcome, PlaceRequests, PlaceVerb } from '../src/place/place.ts';
import { storeConfigLayer } from '../src/config/root.store.ts';
import { approveRun, cancelRun, CONDITION, decideRun, OWNER, retryRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { LIST_PAGE } from 'objects';
import { tickRun } from '../src/tick/tick.verb.ts';
import { workingSetOf } from '../src/tick/working-set.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { TEARDOWN_A_SWEEP, teardown, teardownOnce } from '../src/teardown/teardown.verb.ts';
import { TEARDOWN_AGAIN, teardownOf } from '../src/teardown/teardown.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { teardownIn } from '../src/runs/run-lists.store.ts';
import { RunDoor, type RunDoorShape } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { freeingMany, judgingMany, prune } from '../src/forget/prune/prune.verb.ts';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { up } from '../src/daemon/up.verb.ts';
import { recentPasses } from '../src/daemon/daemon.store.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';
import { hold, unhold } from '../src/wait/wait.verb.ts';
import { told } from './typed.ts';

const ROOT = scratch('wf-teardown-');

/** The moment this file began, which every later moment a sweep is given is counted from, and an hour. */
const STARTED = Date.now();
const HOUR = 3_600_000;
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

/** The test's store and its settings: a checkpoint that reads `WF_KEEP_WORKTREES` sets it here, for its own scope. */
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: '50',
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_KEEP_WORKTREES: undefined,
};
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const world = () => stage.place().world;
const runPlaced = stage.runPlaced;

type Pass = Awaited<ReturnType<typeof tick>>;

/** What the engine's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };

/** The stage's engine with a pass of its own that does nothing, and no tally: what a whole-store pass asks of the engine first. */
const engine = () => Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET), tallied: undefined });
/** A task still at work, which the daemon's controller ticks the runtime for on each interval. */
const unsettled = [{ id: 'at-work', phase: 'running', state: { attempts: [] } }] as unknown as (typeof QUIET)['views'];
/** The stage's engine, with a pass that leaves a task at work: a daemon that passes more than once. */
const engineAtWork = () => Object.assign(engine(), { tick: () => Effect.succeed({ ...QUIET, views: unsettled }) });

/** A repository with one commit on main. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, { 'README.md': 'readme\n' });
  return repo;
};

/** `branch` merged into `repo`'s checkout and committed under `message`, as a person or an ending's session merges it. */
const mergedIn = (repo: string, branch: string, message: string) => {
  world().stage(repo, branch);
  world().commit(repo, message);
};

/** A workflow of one step, `work`. */
const WORK = fs.mkdtempSync(path.join(ROOT, 'wf-work-'));
fs.writeFileSync(path.join(WORK, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(WORK, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');

/** `work → ship`: an ending at its gate, whose own session merges the run's branch in the repository's checkout. */
const ENDING = fs.mkdtempSync(path.join(ROOT, 'wf-ending-'));
fs.writeFileSync(path.join(ENDING, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(ENDING, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');
fs.writeFileSync(path.join(ENDING, 'ship.md'), '---\nkind: step\nafter: work\nplace: git\ngate: true\nharness: codex\n---\nShip it.\n');

/** `work → land`: a landing a program makes, a wait on the conditions `turn` and `landed` with no session of its own. */
const LANDING = fs.mkdtempSync(path.join(ROOT, 'wf-landing-'));
fs.writeFileSync(path.join(LANDING, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(LANDING, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');
fs.writeFileSync(path.join(LANDING, 'land.md'), '---\nkind: wait\nafter: work\nwaitsFor: [turn, landed]\n---\n');

/** A workflow of one step that works in a folder of the run's own. */
const FOLDER = fs.mkdtempSync(path.join(ROOT, 'wf-folder-'));
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nkind: step\nplace: folder\nharness: codex\n---\nwork it\n');

/** The tasks of the run `id` the stand-in holds, by id. */
const tasksOf = (id: string) => [...stage.board().tasks].filter(([taskId]) => taskId.startsWith(`${id}-`));

/** Whether a task of the run `id` is filed and not settled: a session of it at work, or about to be. */
const atWork = (id: string) => tasksOf(id).some(([, t]) => !['succeeded', 'failed', 'stopped'].includes(t.phase));

/** Each task of the run `id` not settled signs off, `done` unless told `blocked`, as its harness ends a session that signed. */
const sign = (id: string, outcome: 'done' | 'blocked' = 'done') => {
  for (const [taskId, t] of tasksOf(id)) {
    if (['succeeded', 'failed', 'stopped'].includes(t.phase)) continue;
    stage.board().settle(taskId, 'succeeded', { outcome, summary: 'did it', artifacts: [], needs: outcome === 'done' ? null : 'a person' });
  }
};

/** What the place was asked, verb by verb, and through which door: `ask`, off the loop, or `askNow`, which holds the process. */
type Asked = Array<{ verb: PlaceVerb; request: PlaceRequests[PlaceVerb]; door: 'ask' | 'askNow' }>;

/** What a place answers in place of the stage's own, verb by verb; the verbs it leaves out are the stage's. */
type Instead = { readonly [V in PlaceVerb]?: (request: PlaceRequests[V]) => Effect.Effect<PlaceOutcome<V>> };

/** The stage's test place, every question noted in `asked`, with its door, before `instead` or the stage answers it. */
const counting = (asked: Asked, instead: Instead) =>
  PlaceService.layer({
    declared: stage.place().place.declared,
    ask: (verb, request, options) => {
      asked.push({ verb, request, door: 'ask' });
      const own = instead[verb];
      return own ? own(request) : stage.place().place.ask(verb, request, options);
    },
    askNow: (verb, request, options) => {
      asked.push({ verb, request, door: 'askNow' });
      return stage.place().place.askNow(verb, request, options);
    },
  });

const tick = () => stage.runWith(engine(), tickRun({ repo: ROOT }));

/** One pass over a place that answers `instead` for the verbs it names. */
const tickOver = (instead: Instead) => stage.runWith(engine(), tickRun({ repo: ROOT }).pipe(Effect.provide(counting([], instead))));

/** Passes until `ok` holds of one, a dozen at most. */
async function ticked(ok: (pass: Pass) => boolean, what: string) {
  for (let k = 0; k < 12; k++) {
    const pass = await tick();
    if (ok(pass)) return pass;
  }
  return assert.fail(`twelve passes, and never: ${what}`);
}

const answerOf = (pass: Pass, id: string) => pass.runs.find((a) => a.run.id === id);
const rests = (pass: Pass, id: string, status: string) => answerOf(pass, id)?.status === status && answerOf(pass, id)?.feed.atRest === true;

/** A day, in milliseconds. */
const DAY = 24 * 60 * 60 * 1000;

/** `days` from now, by the clock a sweep is given. */
const inDays = (days: number) => STARTED + days * DAY;

/** The Run door, with `first` run once before the first read of a pruned mark, which a prune makes right before it puts its own. */
const askedFirst = (door: RunDoorShape, first?: () => Promise<unknown>) => {
  let left = first;
  return {
    ...door,
    runs: {
      ...door.runs,
      pruned: (id) => {
        const now = left;
        left = undefined;
        return now === undefined ? door.runs.pruned(id) : Effect.andThen(Effect.promise(now), door.runs.pruned(id));
      },
    },
  } satisfies RunDoorShape;
};

/**
 * One sweep of the store at `at`, after the passes that let each run at rest leave the working set as the daemon's do, with what it
 * logged and what it asked of the place; `beforeMark` runs once, right before the first mark is put, as the worktrees were just measured.
 * Refused here, for every checkpoint, when a question went through `askNow`.
 */
async function sweep(at: number = Date.now(), instead: Instead = {}, beforeMark?: () => Promise<unknown>) {
  await tickOver(instead);
  await tickOver(instead);
  const asked: Asked = [];
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const done = await runEngine(
    engine(),
    Effect.flatMap(RunDoor, (door) => Effect.provideService(teardownOnce(), RunDoor, askedFirst(door, beforeMark))).pipe(
      Effect.provide(configGiven(ROOT, ENV)),
      Effect.provide(counting(asked, instead)),
      Effect.provide(Logger.layer([keeper])),
      Effect.provideService(References.MinimumLogLevel, 'Info'),
      Effect.provide(clockAt({ now: at })),
    ),
  );
  assert.deepEqual(
    asked.filter((a) => a.door === 'askNow').map((a) => a.verb),
    [],
    'a sweep asks its place nothing that holds the process: every question goes off the loop',
  );
  return { ...done, logged, asked, verbs: asked.map((a) => a.verb) };
}

/** The run `id`'s status as the list of runs serves it, on its longest page: the stories make more runs than the default page holds. */
const statusOf = async (id: string) => {
  const list = await stage.runWith(engine(), runList({ limit: LIST_PAGE.most }));
  const run = list.items.find((r) => r.metadata.name === id);
  assert.ok(run, `${id} is listed`);
  return run.status;
};

/** The run `id`'s teardown as it is served. */
const served = async (id: string) => (await statusOf(id)).teardown;

/** Where the run `id`'s teardown stands and why, as it is served. */
const stands = async (id: string) => {
  const teardown = await served(id);
  return teardown === null ? null : [teardown.state, teardown.reason];
};

/** The run `id`'s row as the sweep reads it, where it has ended. */
const endedRow = async (id: string) => {
  const [row] = await stage.runWith(
    engine(),
    Effect.flatMap(RunDoor, (door) => door.runs.ended([id])),
  );
  return row;
};

/** What the run `id`'s result reads as: its status, phase and outcome. */
const resultOf = async (id: string) => {
  const { status, phase, outcome } = await statusOf(id);
  return [status, phase, outcome];
};

const lane = (id: string, step = 'work') => runRecord(ROOT, id).steps[step].workspace!;
const whole = (id: string) => fs.existsSync(lane(id)) && runRecord(ROOT, id).pruned === undefined;
const gone = (id: string) => !fs.existsSync(path.join(ROOT, 'worktrees', id));

/** A run of `folder` started on `repo`, its `work` at work in its worktree. */
async function started(folder: string, repo = aRepo(), more: { after?: string[] } = {}) {
  const run = await runPlaced(startRun({ brief: 'do it', repo, workflowDir: folder, ...more }));
  return { id: run.id, repo };
}

/** `work` does its work on its branch — a file of the run's own — and signs off; passes until its session is over. */
async function worked(id: string, outcome: 'done' | 'blocked' = 'done', commits = true) {
  await ticked(() => atWork(id), `${id}'s work at work`);
  if (commits) {
    const at = lane(id);
    fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
    world().commit(at, `work of ${id}`);
  }
  sign(id, outcome);
  return ticked((pass) => {
    if (atWork(id)) sign(id, outcome);
    return !atWork(id) && answerOf(pass, id)?.status !== 'running';
  }, `${id} past its work`);
}

/** A one-step run that succeeded, its branch merged into main by hand: finished, with no ending. */
async function merged(repo = aRepo()) {
  const run = await started(WORK, repo);
  await worked(run.id);
  mergedIn(repo, runRecord(ROOT, run.id).steps.work.branch!, `merge ${run.id}`);
  return run;
}

/** A run of `work → ship`, its ending approved and its branch merged by hand: at rest, succeeded, on its base. */
async function landed(repo = aRepo()) {
  const { id } = await started(ENDING, repo);
  await worked(id);
  await stage.runWith(engine(), approveRun(id, 'ship'));
  mergedIn(repo, runRecord(ROOT, id).steps.work.branch!, `land ${id}`);
  await ticked((pass) => rests(pass, id, 'succeeded'), `${id} merged and at rest`);
  return { id, repo };
}

/** A one-step run that succeeded and that nobody merged. */
async function unmerged(repo = aRepo()) {
  const run = await started(WORK, repo);
  await worked(run.id);
  return run;
}

/** A one-step run whose session failed. */
async function failed(repo = aRepo()) {
  const run = await started(WORK, repo);
  await ticked(() => atWork(run.id), `${run.id}'s work at work`);
  await ticked((pass) => {
    for (const [taskId, task] of tasksOf(run.id))
      if (!['succeeded', 'failed', 'stopped'].includes(task.phase)) stage.board().settle(taskId, 'failed', {});
    return answerOf(pass, run.id)?.status === 'failed';
  }, `${run.id} failed`);
  await tick();
  return run;
}

/** `mark` put on the run `id` as a prune puts it, before it removes anything. */
const marked = (id: string, mark = runRecord(ROOT, id).pruned) =>
  stage.runWith(
    engine(),
    Effect.flatMap(RunDoor, (door) => door.runs.prune(RunId.read(id), mark)),
  );

/** The mark a prune cut short right after it was put leaves. */
const begun = () => ({ at: new Date().toISOString(), worktrees: [] });

/** Where what was left beside the run `id`'s worktrees is kept, over every move. */
const besideOf = (id: string) => path.join(ROOT, 'runs', id, 'artifacts', '.beside-worktree');

/** The files kept of what was left beside the run `id`'s worktrees, each by its path under the move that took it, with its text, sorted. */
const besideFiles = (id: string) =>
  fs
    .readdirSync(besideOf(id))
    .flatMap((move) =>
      fs
        .readdirSync(path.join(besideOf(id), move), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const at = path.join(entry.parentPath, entry.name);
          return `${path.relative(path.join(besideOf(id), move), at)}: ${fs.readFileSync(at, 'utf8')}`;
        }),
    )
    .sort((a, b) => a.localeCompare(b));

describe('an ended run gives back its worktree once it is due, and says what it owes until then', WAITED, () => {
  const s = story(test);
  s.test('merged, it is torn down by the next sweep: marked, said, and its result, record, branch and files kept', async () => {
    const { id, repo } = await landed();
    const wt = lane(id);
    const branch = runRecord(ROOT, id).steps.work.branch!;
    const tip = world().tip(repo, branch);
    const result = await resultOf(id);
    assert.ok(fs.existsSync(wt), 'landed, its worktree is still there: no pass removes it');
    fs.mkdirSync(path.join(runCache(ROOT, id), 'npm'), { recursive: true });
    assert.deepEqual((await served(id))?.duties, [
      { name: 'worktree', holder: 'nemia', required: true, state: 'pending', reason: 'NotAsked', message: null },
    ]);

    const done = await sweep();

    assert.deepEqual([done.freed, gone(id)], [[id], true]);
    assert.equal(fs.existsSync(runCache(ROOT, id)), false, 'what its walled commands cached goes with it');
    assert.deepEqual(
      runRecord(ROOT, id).pruned?.worktrees.map((w) => [w.path, w.bytes > 0]),
      [[wt, true]],
      'the mark says the worktree and what it freed',
    );
    assert.ok(done.logged.some((line) => line.startsWith(`${id}  torn down: `)));
    assert.deepEqual([await stands(id), (await served(id))?.duties[0]?.state], [['done', null], 'done']);
    assert.deepEqual(await resultOf(id), result, 'its result is unchanged');
    assert.equal(world().tip(repo, branch), tip, 'its branch is kept');
    assert.ok(fs.existsSync(path.join(ROOT, 'runs', id)), 'and its files');
    assert.equal((await stage.runWith(engine(), decideRun(id))).decision.kind, 'merged');
    assert.deepEqual((await sweep(inDays(30))).verbs, [], 'done, it is never looked at again');
  });
  s.test('a run whose last step has no branch, never merged, is torn down three days after its last activity and not before', async () => {
    const { id } = await started(LANDING);
    await ticked((pass) => {
      if (atWork(id)) sign(id);
      return Boolean(answerOf(pass, id)?.run.steps.land?.check);
    }, `${id}'s last step waits`);
    const at = lane(id);
    fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
    world().commit(at, `work of ${id}`);
    for (const condition of ['turn', 'landed'])
      await stage.runWith(
        engine(),
        CONDITION.handler({ runId: id, step: 'land', condition, status: 'True', try: 1, message: 'said', caller: OWNER }),
      );
    await ticked((pass) => {
      for (const [taskId, task] of tasksOf(id))
        if (task.phase !== 'succeeded' && task.phase !== 'failed') stage.board().settle(taskId, 'succeeded', { exitCode: 0 });
      return rests(pass, id, 'succeeded');
    }, `${id} succeeded`);
    await sweep(inDays(2.9));
    assert.deepEqual([await stands(id), whole(id)], [['waiting', 'NotDue'], true]);
    assert.deepEqual([(await sweep(inDays(3.1))).freed, gone(id)], [[id], true]);
  });
  s.test('a failed run and a cancelled one wait seven days, their place asked nothing before', async () => {
    const broken = await failed();
    const off = await started(ENDING);
    await worked(off.id);
    await stage.runWith(engine(), cancelRun(off.id));
    await ticked((pass) => rests(pass, off.id, 'cancelled'), 'cancelled and at rest');

    assert.deepEqual((await sweep(inDays(6.9))).verbs, []);
    for (const { id } of [broken, off]) {
      assert.deepEqual([await stands(id), whole(id)], [['waiting', 'NotDue'], true]);
      const due = new Date((await endedRow(id)).activeAt + 7 * DAY).toISOString();
      assert.equal((await served(id))?.dueAt, due, 'the moment its worktree goes is served while the delay runs');
    }
    const late = await sweep(inDays(7.1));
    assert.deepEqual([new Set(late.freed), gone(broken.id), gone(off.id)], [new Set([broken.id, off.id]), true, true]);
  });
  s.test('it has left the memory of the daemon while it waits, and comes due with the clock alone', async () => {
    const ids = [(await unmerged()).id, (await failed()).id];
    await tick();
    assert.deepEqual(
      ids.map((id) => workingSetOf(engine()).runs.has(id)),
      [false, false],
    );
    await sweep();
    const read = ids.map((id) => runText(ROOT, id));
    assert.deepEqual(new Set((await sweep(inDays(7.1))).freed), new Set(ids));
    assert.deepEqual(
      ids.map((id) => runText(ROOT, id)),
      read,
      'and no sweep wrote a record',
    );
  });
  s.test('a run in flight, at its gate or cancelled with a task at work owes nothing yet, and is left whole', async () => {
    const flying = await started(WORK);
    await ticked(() => atWork(flying.id), 'at work');
    const gated = await started(ENDING);
    await worked(gated.id);
    const settling = await started(WORK);
    await ticked(() => atWork(settling.id), 'the third at work');
    await stage.runWith(engine(), cancelRun(settling.id));
    await tick();
    assert.deepEqual((await sweep(inDays(30))).verbs, []);
    assert.deepEqual([await stands(flying.id), await stands(gated.id)], [null, null]);
    assert.deepEqual([flying.id, gated.id, settling.id].map(whole), [true, true, true]);
  });
  s.test(
    'a retry inside the delay finds the worktree and what no commit has as they were, and its next end starts the delay again',
    async () => {
      const { id } = await failed();
      fs.writeFileSync(path.join(lane(id), 'half-done.txt'), 'not committed\n');
      const before = await endedRow(id);
      await sweep(inDays(6.9));
      assert.deepEqual(await stands(id), ['waiting', 'NotDue']);

      await stage.runWith(engine(), retryRun(id, 'work', { mode: 'continue' }));
      await ticked(() => atWork(id), 'tried again');
      assert.equal(await served(id), null, 'going again, it owes nothing');
      assert.equal(fs.readFileSync(path.join(lane(id), 'half-done.txt'), 'utf8'), 'not committed\n');
      sign(id);
      await ticked((pass) => rests(pass, id, 'succeeded'), 'succeeded on its second try');
      const after = await endedRow(id);
      assert.ok(before && after && after.activeAt > before.activeAt, 'its last activity is its second end');
      assert.equal(after.found, null, 'and what was found of it before is gone');
      await sweep(inDays(3.1));
      assert.ok(gone(id), 'what it left was committed on its branch as it ended, so it goes in its turn');
    },
  );
  s.test('a daemon stopped after the mark and before the removal: the next one finishes at once, whatever the delay', async () => {
    const { id } = await unmerged();
    await marked(id, begun());
    assert.ok(fs.existsSync(lane(id)));
    assert.deepEqual([(await sweep(STARTED + HOUR)).freed, gone(id), await stands(id)], [[id], true, ['done', null]]);
    assert.equal(runRecord(ROOT, id).pruned?.worktrees.length, 1);
  });
  s.test('a held run, one held then cancelled, and WF_KEEP_WORKTREES each keep the worktree and say so; lifted, it goes', async (t) => {
    const held = await failed();
    const off = await started(ENDING);
    await worked(off.id);
    for (const { id } of [held, off]) await stage.runWith(engine(), hold(id, []));
    await stage.runWith(engine(), cancelRun(off.id));
    await tick();
    assert.deepEqual((await sweep(inDays(30))).verbs, [], 'nothing is asked of its place');
    assert.deepEqual([await stands(off.id), whole(off.id)], [['kept', 'Held'], true]);
    assert.equal((await served(off.id))?.dueAt, null, 'kept, it is due at no moment');
    assert.deepEqual([await stands(held.id), whole(held.id)], [null, true], 'held and not cancelled, a run has not ended');

    for (const { id } of [held, off]) await stage.runWith(engine(), unhold(id));
    await tick();
    await tick();
    ENV.WF_KEEP_WORKTREES = '1';
    t.onTestFinished(() => {
      ENV.WF_KEEP_WORKTREES = undefined;
    });
    await sweep(inDays(30));
    for (const { id } of [held, off]) assert.deepEqual([await stands(id), whole(id)], [['kept', 'KeepWorktrees'], true]);
    ENV.WF_KEEP_WORKTREES = undefined;
    assert.deepEqual(new Set((await sweep(inDays(31))).freed), new Set([held.id, off.id]));
  });
  s.test('a removal git refuses is owed: its words served, said once while they stand, tried again after its wait', async () => {
    const { id } = await landed();
    const result = await resultOf(id);
    const refusing: Instead = {
      remove: ({ workspaces }) =>
        Effect.succeed({ answer: { removed: [], left: workspaces.map((at) => ({ path: at, said: 'busy' })), deleted: [], kept: [] } }),
    };
    const at = Date.now();
    const first = await sweep(at, refusing);
    assert.deepEqual([await stands(id), fs.existsSync(lane(id))], [['owed', 'RemoveFailed'], true]);
    const [duty] = (await served(id))?.duties ?? [];
    assert.deepEqual([duty?.state, duty?.reason, duty?.message?.includes('busy')], ['failed', 'Failed', true]);
    assert.deepEqual((await sweep(at + 1_000, refusing)).verbs, [], 'not before its wait');
    const second = await sweep(at + TEARDOWN_AGAIN, refusing);
    assert.ok(second.verbs.includes('remove'));
    assert.deepEqual([first.said.length, second.said.length], [1, 0]);
    assert.deepEqual(await resultOf(id), result, 'its result is unchanged');
    assert.deepEqual([(await sweep(at + 3 * TEARDOWN_AGAIN)).freed, await stands(id)], [[id], ['done', null]]);
  });
  s.test(
    "files left beside a removed worktree are kept with the run's files, move after move, and a retry makes the worktree again",
    async () => {
      const { id } = await failed();
      const wt = lane(id);
      fs.writeFileSync(path.join(wt, `${id}.txt`), 'work\n');
      world().commit(wt, `work of ${id}`);
      await stage.runWith(engine(), prune(id, { unmerged: true, yes: true }));
      assert.ok(gone(id));
      fs.mkdirSync(wt, { recursive: true });
      fs.writeFileSync(path.join(wt, 'draft.md'), 'a draft');
      fs.writeFileSync(path.join(path.dirname(wt), 'check.log'), 'a log');

      await sweep(STARTED + HOUR);
      const first = ['check.log: a log', `${path.join(path.basename(wt), 'draft.md')}: a draft`];
      assert.deepEqual([gone(id), besideFiles(id)], [true, first]);
      assert.ok((await served(id))?.message?.includes(besideOf(id)), 'the run says where they are');

      await stage.runWith(engine(), retryRun(id, 'work', { mode: 'continue' }));
      await ticked(() => atWork(id), 'tried again');
      assert.ok(fs.existsSync(path.join(wt, `${id}.txt`)), 'its worktree is made again, with its work');
      fs.writeFileSync(path.join(path.dirname(wt), 'second.log'), 'another log');
      sign(id);
      await ticked((pass) => rests(pass, id, 'succeeded'), 'succeeded again');
      await sweep(inDays(3.1));
      assert.deepEqual([gone(id), new Set(besideFiles(id))], [true, new Set([...first, 'second.log: another log'])]);

      await stage.runWith(engine(), prune(id, { unmerged: true, yes: true, artifacts: true }));
      assert.equal(fs.existsSync(besideOf(id)), false, 'nemia prune --artifacts removes them with the rest');
    },
  );
  s.test('a run whose worktree was already gone, torn down with no mark, is listed with no folder of worktrees', async () => {
    const { id } = await failed();
    fs.rmSync(lane(id), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'worktrees', id, 'check.log'), 'a log');
    const before = (await statusOf(id)).onDisk.worktrees;
    await sweep(inDays(7.1));
    await tick();
    assert.deepEqual([gone(id), besideFiles(id), runRecord(ROOT, id).pruned], [true, ['check.log: a log'], undefined]);
    assert.deepEqual([before, await stands(id), (await statusOf(id)).onDisk], [true, ['done', null], { worktrees: false, files: true }]);
  });
  s.test('a prune moves what is in a folder of worktrees with none listed only once the run is over and not held', async () => {
    const { id } = await started(WORK);
    const log = path.join(ROOT, 'worktrees', id, 'check.log');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, 'a log');
    const pruned = async () => {
      const did = await stage.runWith(engine(), prune(id, { yes: true }));
      return [did.kind, did.beside?.entries, fs.existsSync(log)];
    };
    assert.deepEqual(await pruned(), ['nothing', undefined, true], 'still going');
    await stage.runWith(engine(), hold(id, []));
    await stage.runWith(engine(), cancelRun(id));
    await tick();
    await tick();
    assert.deepEqual(await pruned(), ['nothing', undefined, true], 'cancelled, and held');
    await stage.runWith(engine(), unhold(id));
    await tick();
    assert.deepEqual([await pruned(), besideFiles(id)], [['nothing', 1, false], ['check.log: a log']], 'over, it is moved and said');
  });
  s.test('a prune of many says what it moved of a run another prune freed since the listing', async () => {
    const { id } = await unmerged();
    const listed = await stage.runWith(engine(), judgingMany([id], { unmerged: true }));
    await stage.runWith(engine(), prune(id, { unmerged: true, yes: true }));
    fs.mkdirSync(path.join(ROOT, 'worktrees', id), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'worktrees', id, 'check.log'), 'a log');
    const [done] = await stage.runWith(engine(), freeingMany(listed, { unmerged: true }));
    assert.equal(done && 'pruning' in done && done.pruning.beside?.entries, 1);
    assert.deepEqual([gone(id), besideFiles(id)], [true, ['check.log: a log']]);
  });
  s.test('where the place does not answer, nothing is moved or removed and the run says so', async () => {
    const { id } = await landed();
    const log = path.join(ROOT, 'worktrees', id, 'check.log');
    fs.writeFileSync(log, 'a log');
    await sweep(inDays(3.1), { inventory: () => Effect.succeed({ refused: 'the repository is not there' }) });
    assert.deepEqual(
      [await stands(id), whole(id), fs.existsSync(log), fs.existsSync(besideOf(id))],
      [['kept', 'Unread'], true, true, false],
    );
    await sweep(inDays(3.2));
    assert.deepEqual([gone(id), besideFiles(id)], [true, ['check.log: a log']]);
  });
  s.test('a run written while it is judged keeps its worktree, nothing is written over it, and it is judged again', async () => {
    const { id } = await failed();
    const place = stage.place().place;
    await sweep(inDays(7.1), {
      inventory: (request) =>
        Effect.andThen(
          Effect.promise(() => stage.runWith(engine(), hold(id, []))),
          place.ask('inventory', request),
        ),
    });
    assert.deepEqual([whole(id), (await served(id))?.at ?? null], [true, null]);
    await sweep(inDays(7.1));
    assert.ok(whole(id), 'held, it is judged again and kept');
    await stage.runWith(engine(), unhold(id));
    await tick();
    await tick();
    await sweep(inDays(7.1));
    assert.ok(gone(id));
  });
  s.test('work a refused hand-off left uncommitted never lets the run rest: it is looked at, kept as unsaved and counted', async () => {
    const refusing: Instead = { handoff: () => Effect.succeed({ refused: 'the hook of the repository failed' }) };
    const { id } = await started(WORK);
    await ticked(() => atWork(id), 'at work');
    fs.writeFileSync(path.join(lane(id), 'half-done.txt'), 'not committed\n');
    stage.board().settle(tasksOf(id)[0][0], 'failed', {});
    for (let k = 0; k < 4; k++) await tickOver(refusing);
    assert.equal((await endedRow(id))?.closed, false, 'its row is open: the run never comes to rest');

    const swept = await sweep(inDays(7.1), refusing);
    assert.deepEqual([await stands(id), whole(id)], [['kept', 'Unsaved'], true]);
    assert.ok(swept.logged.some((line) => line.startsWith(`${id}  not torn down: `)));
    const count = () =>
      stage.runWith(
        engine(),
        Effect.flatMap(RunDoor, (door) => door.runs.unsaved()),
      );
    const kept = await count();
    assert.ok(kept.runs >= 1 && kept.bytes > 0);

    await sweep(inDays(7.2));
    await sweep(inDays(15));
    assert.deepEqual([gone(id), (await count()).runs], [true, kept.runs - 1], 'handed off, it goes in its turn');
  });
  s.test('a retry asked while the worktrees are measured keeps its worktree: the mark is not put over it', async () => {
    const { id } = await failed();
    await sweep(inDays(7.1), {}, () => stage.runWith(engine(), retryRun(id, 'work', { mode: 'continue' })));
    assert.deepEqual([whole(id), runRecord(ROOT, id).pruned], [true, undefined]);
    await ticked(() => atWork(id), 'tried again');
    assert.ok(whole(id));
    sign(id);
    await ticked((pass) => rests(pass, id, 'succeeded'), 'succeeded on its second try');
  });
  s.test('a run in a folder is done as it ends, with no duty', async () => {
    const run = await runPlaced(startRun({ brief: 'do it', workflowDir: FOLDER }));
    await worked(run.id, 'done', false);
    await sweep();
    const teardown = await served(run.id);
    assert.deepEqual([teardown?.state, teardown?.duties], ['done', []]);
  });
  s.test('a prune by hand inside the delay removes the worktree, and the next sweep says it done', async () => {
    const { id } = await unmerged();
    await sweep();
    assert.deepEqual(await stands(id), ['waiting', 'NotDue']);
    await stage.runWith(engine(), prune(id, { unmerged: true, yes: true }));
    assert.ok(gone(id));
    await sweep(STARTED + HOUR);
    assert.deepEqual(await stands(id), ['done', null]);
  });
  s.test('a mark of prune is no activity of the run and clears nothing, but has it looked at again', async () => {
    const { id } = await unmerged();
    await sweep();
    const before = await endedRow(id);
    await marked(id, begun());
    const after = await endedRow(id);
    assert.deepEqual([after?.activeAt, after?.found, after?.stamp === before?.stamp], [before?.activeAt, before?.found, false]);
    await sweep(STARTED + HOUR);
    assert.ok(gone(id));
  });
  s.test('several due at once go a few a sweep, by one removal a repository', async () => {
    const [here, there] = [aRepo(), aRepo()];
    const ids: string[] = [];
    for (const repo of [here, here, there, there, there]) ids.push((await merged(repo)).id);
    await tick();
    const first = await sweep();
    assert.equal(first.freed.length, TEARDOWN_A_SWEEP);
    const removes = first.asked.flatMap((a) => (a.verb === 'remove' ? [(a.request as PlaceRequests['remove']).repo] : []));
    assert.equal(removes.length, new Set(removes).size, 'one remove a repository');
    await sweep();
    assert.ok(ids.every(gone));
  });
  s.test('the daemon tears a merged run down with no person: `up` forks the sweep beside its passes', async (t) => {
    const { id } = await merged();
    assert.ok(whole(id));
    const daemon = Effect.runFork(
      Effect.scoped(up(engine(), { every: 20, repo: ROOT, holder: 'up' })).pipe(
        Effect.provide(stage.place().layer),
        Effect.provide(storeConfigLayer(ENV)),
        Effect.provide(Logger.layer([])),
      ),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(daemon)));
    await until(t, () => gone(id), `the daemon tears down ${id}`, { everyMs: 50 });
    await Effect.runPromise(Fiber.interrupt(daemon));
    assert.equal(runRecord(ROOT, id).pruned?.worktrees.length, 1);
  });
  s.test('the daemon imports the journals of before at its start, before its first pass: the rows hold the task then', async (t) => {
    const tasks = path.join(ROOT, 'engine', 'tasks');
    fs.mkdirSync(tasks, { recursive: true });
    const planted = 'planted-journal-task';
    fs.writeFileSync(
      path.join(tasks, `${planted}.jsonl`),
      `${JSON.stringify({ kind: 'filed', at: '2026-12-10T10:00:00.000Z', brief: 'Do it.' })}\n`,
    );
    const from = new Date().toISOString();
    const daemon = Effect.runFork(
      Effect.scoped(up(engine(), { every: 20, repo: ROOT, holder: 'up' })).pipe(
        Effect.provide(stage.place().layer),
        Effect.provide(storeConfigLayer(ENV)),
        Effect.provide(Logger.layer([])),
      ),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(daemon)));
    await until(t, () => recentPasses(ROOT).some((pass) => pass.at >= from), 'the daemon has passed once', { everyMs: 20 });
    assert.ok(taskIdsOf(ROOT).includes(planted), 'by its first pass the journal on disk is rows');
    assert.equal(fs.existsSync(path.join(tasks, `${planted}.jsonl`)), false, 'and the file is moved aside');
    await Effect.runPromise(Fiber.interrupt(daemon));
  });
  s.test(
    'the daemon measures the store with no person: `up` forks the sweep once its first pass answered, and hands each pass after its reading',
    async (t) => {
      const { id } = await started(WORK);
      const from = new Date().toISOString();
      const turn = Effect.promise(() => new Promise<void>((next) => setImmediate(next)));
      const turns = Effect.forEach(Array.from({ length: 200 }), () => turn, { discard: true });
      const daemon = Effect.runFork(
        Effect.scoped(up(engineAtWork(), { every: 20, repo: ROOT, holder: 'up', onTaken: () => turns })).pipe(
          Effect.provide(stage.place().layer),
          Effect.provide(storeConfigLayer(ENV)),
          Effect.provide(Logger.layer([])),
        ),
      );
      t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(daemon)));
      const kept = () => recentPasses(ROOT).filter((pass) => pass.at >= from);
      const read = await until(t, () => kept().find((pass) => pass.disk), 'a pass of the daemon keeps a reading of the disk', {
        everyMs: 20,
      });
      const first = kept()[0];
      assert.equal(
        first.disk,
        undefined,
        'REFUSED: a sweep before the first pass answered, which the fibers forked had two hundred turns to start, and which knows no run and so no factory',
      );
      assert.ok(first.at < read.at);
      const ours = read.disk!.entries.find((entry) => entry.part === 'runs' && entry.factory === DEFAULT_NAMESPACE);
      assert.ok(ours?.bytes, `the runs the pass answered, ${id} among them, are their factory's: ${JSON.stringify(read.disk!.entries)}`);
      await Effect.runPromise(Fiber.interrupt(daemon));
      assert.equal(
        runRecord(ROOT, id).factory,
        undefined,
        'a run of no factory is the default factory’s once a pass answered it, and no factory’s before',
      );
      assert.ok(read.disk!.size >= read.disk!.free && read.disk!.free > 0, 'with the room on its file system');
    },
  );
});

test(
  'REFUSED at shipped defaults: a sweep that fails ends nothing — the loop warns once while its words stand, sweeps on, and frees once the cause is gone',
  WAITED,
  async (t) => {
    const { id } = await merged();
    await tick();
    const warned: string[] = [];
    const keeper = Logger.make(({ message }) => void warned.push((Array.isArray(message) ? message : [message]).join(' ')));
    ENV.WF_KEEP_WORKTREES = 'yes';
    t.onTestFinished(() => {
      ENV.WF_KEEP_WORKTREES = undefined;
    });
    const clock = steeredClock();
    const start = Date.now();
    const fromNow = Layer.effect(Clock.Clock)(
      Effect.map(Clock.Clock, (steered) => ({
        currentTimeMillisUnsafe: () => start + steered.currentTimeMillisUnsafe(),
        currentTimeMillis: Effect.map(steered.currentTimeMillis, (ms) => start + ms),
        monotonicTimeNanosUnsafe: () => steered.monotonicTimeNanosUnsafe(),
        monotonicTimeNanos: steered.monotonicTimeNanos,
        currentTimeNanosUnsafe: () => steered.currentTimeNanosUnsafe(),
        currentTimeNanos: steered.currentTimeNanos,
        sleep: (duration) => steered.sleep(duration),
      })),
    );
    const loop = Effect.runFork(
      teardown(() => []).pipe(
        Effect.provide(storeConfigLayer(ENV)),
        Effect.provide(EngineService.layer(engine())),
        Effect.provide(stage.place().layer),
        Effect.provide(Logger.layer([keeper])),
        Effect.provide(fromNow),
        Effect.provide(clock.layer),
      ),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    const ended = Effect.runPromise(Fiber.join(loop)).then(() => assert.fail('the loop ended'));
    const rested = (times: number) =>
      Promise.race([until(t, () => clock.asked.length === times, `the loop is at rest ${times}`, { bell: clock.bell }), ended]);
    await rested(1);
    assert.deepEqual(clock.asked, [5_000], 'the rest is the shipped five seconds');
    await clock.adjust(4_999);
    assert.deepEqual([clock.woken, clock.asked], [[], [5_000]], 'a millisecond before its rest ends, no sweep');
    await clock.adjust(1);
    await rested(2);
    assert.deepEqual(clock.woken, [5_000], 'at five seconds, the next sweep');
    for (const times of [3, 4]) {
      await clock.adjust(5_000);
      await rested(times);
    }
    assert.deepEqual(
      warned,
      [
        'The worktrees of ended runs could not be torn down this sweep: WF_KEEP_WORKTREES=yes is neither 1 nor 0. It keeps the worktrees of every finished run, which the daemon otherwise removes: WF_KEEP_WORKTREES=1 — or 0, or unset, to have them freed.',
      ],
      'said once across four failed sweeps',
    );
    assert.ok(whole(id));
    ENV.WF_KEEP_WORKTREES = undefined;
    await clock.adjust(5_000);
    await Promise.race([until(t, () => gone(id), `the loop frees ${id} once its switch reads`, { bell: clock.bell }), ended]);
  },
);

test('a run pass wakes the sweep at the floor, before its five seconds; with no pass, the timer alone sweeps', WAITED, async (t) => {
  const passes = Effect.runSync(PubSub.sliding<string>(1));
  let sweeps = 0;
  const answers = () => {
    sweeps++;
    return [];
  };
  const clock = steeredClock();
  const loop = Effect.runFork(
    teardown(answers, passes).pipe(
      Effect.provide(storeConfigLayer(ENV)),
      Effect.provide(EngineService.layer(engine())),
      Effect.provide(stage.place().layer),
      Effect.provide(Logger.layer([])),
      Effect.provide(clock.layer),
    ),
  );
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
  const rested = (times: number) => until(t, () => clock.asked.length >= times, `the loop has asked ${times} rests`, { bell: clock.bell });
  await rested(1);
  Effect.runSync(PubSub.publish(passes, 'pass'));
  await rested(2);
  assert.deepEqual([clock.asked, sweeps], [[5_000, 1_000], 1], 'the pass brings the next sweep at the floor');
  await clock.adjust(1_000);
  await rested(3);
  assert.deepEqual([clock.asked.at(-1), sweeps], [5_000, 2], 'swept at one second, before the five');
  await clock.adjust(4_999);
  assert.equal(sweeps, 2, 'no pass, no sweep before its timer');
  await clock.adjust(1);
  await rested(4);
  assert.equal(sweeps, 3, 'and the timer alone sweeps at five seconds');
});

test('a row a sweep wrote before the due moment was kept reads as it did, and serves none', () => {
  const found = teardownIn(JSON.stringify({ state: 'waiting', reason: 'NotDue', at: '2026-12-01T00:00:00.000Z', message: 'it failed' }));
  const teardown = teardownOf({ ended: true, left: 'worktree', found }, { run: 'r-1', ended: true, now: STARTED, lateMs: HOUR });
  assert.deepEqual([teardown?.state, teardown?.reason, teardown?.dueAt], ['waiting', 'NotDue', null]);
});
