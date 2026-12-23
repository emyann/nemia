/**
 * The daemon's retention of worktrees (`freeOnce`, `free`): a run that is finished — landed by its ending, merged by hand, or cancelled —
 * has its worktrees removed by a sweep after the pass that found it at rest, and everything `nemia prune` keeps is kept. Told as one
 * story on `story(t)` and the stage (`staged`): one test place and one engine's stand-in for its checkpoints, since its runs share one
 * store and every pass reads them all, each sweep handed the runs of its own checkpoint alone; the daemon that frees and measures with no
 * person ends it. A sweep that fails, on a steered clock, stays a test of its own; which answers a sweep takes is a table. A worktree a
 * person locked, and a checkout on no branch, are walked on git in free-held.boundary.test.ts. A person's hold (`nemia hold`) keeps a
 * run that is not cancelled, and is said once of one that succeeded; a cancelled run is freed whatever it holds.
 *
 * The stand-in moves no task by itself: a checkpoint settles each session as its harness would end it, and a pass is given an engine
 * pass that reports nothing (`QUIET`), so each task is read off the stand-in. `WF_KEEP_WORKTREES` is unset in the test's `ENV`, its own
 * store at `ROOT`, so the rule is read at its shipped default.

 *
 * And the daemon's other sweep, of the store's disk (`disk`): that `up` forks it once its first pass answered and hands its reading on.
 */
import { markerText, plantMarker, plantRun, rewriteRun, runRecord, runsNow, runText, taskIdsOf } from '../testing.ts';
import { configGiven } from './config-given.ts';
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber, Logger, PubSub, References } from 'effect';
import type { Layer } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { clockAt, steeredClock } from './steered.ts';
import type { PlaceRequests, PlaceVerb } from '../src/place/place.ts';
import { storeConfigLayer } from '../src/config/root.store.ts';
import { approveRun, cancelRun, CONDITION, decideRun, OWNER, retryRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { free, freeOnce, freshFreeMemory, FREE_A_SWEEP, FREE_AGAIN } from '../src/forget/prune/free.verb.ts';
import { EngineService, engineOf } from '../src/runtime-client.ts';
import { freeable, freeSaid, freeTurn } from '../src/forget/prune/prune.ts';
import { up } from '../src/daemon/up.verb.ts';
import { recentPasses } from '../src/daemon/daemon.store.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';
import { hold, unhold } from '../src/wait/wait.verb.ts';
import { listedRow, stepRow, told } from './typed.ts';
import { shownNote, shownStatus, type RunsListed } from '../src/list/list.ts';
import { forgetTyped } from './forgetting.ts';
import type { RunStatusWord } from 'objects';

const ROOT = scratch('wf-free-');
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
const files = runsNow(ROOT);
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const world = () => stage.place().world;
const runPlaced = stage.runPlaced;

type Pass = Awaited<ReturnType<typeof tick>>;
type Memory = ReturnType<typeof freshFreeMemory>;

/** What the engine's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };

/** The stage's engine with a pass of its own that does nothing, and no tally: what a whole-store pass asks of the engine first. */
const engine = () => Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET), tallied: undefined });
/** A task still at work, which the daemon's controller ticks the runtime for on each interval. */
const unsettled = [{ id: 'at-work', phase: 'running' }] as unknown as (typeof QUIET)['views'];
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

/** `work → ship`, the ending landed by the run on its check: the run reads its checkout's merge through the place's `status`. */
const CHECKED = fs.mkdtempSync(path.join(ROOT, 'wf-checked-'));
fs.writeFileSync(path.join(CHECKED, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(CHECKED, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');
fs.writeFileSync(
  path.join(CHECKED, 'ship.md'),
  '---\nkind: step\nafter: work\nplace: git\ngate: true\ncheck: "true"\nharness: claude\n---\nShip it.\n',
);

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

/** `work`, gated once it has run: its session signs off, and the step waits at its gate on a person, as a design's does. */
const GATED = fs.mkdtempSync(path.join(ROOT, 'wf-gated-'));
fs.writeFileSync(path.join(GATED, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(GATED, 'work.md'), '---\nkind: step\nplace: git\ngate: true\nharness: codex\n---\nwork it\n');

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

/** The stage's test place, every question noted in `asked`, with its door, before it is answered. */
const counting = (asked: Asked) =>
  PlaceService.layer({
    declared: stage.place().place.declared,
    ask: (verb, request, options) => {
      asked.push({ verb, request, door: 'ask' });
      return stage.place().place.ask(verb, request, options);
    },
    askNow: (verb, request, options) => {
      asked.push({ verb, request, door: 'askNow' });
      return stage.place().place.askNow(verb, request, options);
    },
  });

const tick = (memo?: ReturnType<typeof freshWorkingSet>) =>
  stage.runWith(engine(), tickRun({ repo: ROOT, ...(memo ? { workingSet: memo } : {}) }));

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

/**
 * One sweep over what `pass` answered of the runs `ids`, in that order, with what it logged and what it asked of the place: refused
 * here, for every checkpoint, when a question went through `askNow`.
 */
async function sweep(pass: Pass, ids: readonly string[], memory: Memory, clock?: Layer.Layer<never>) {
  const asked: Asked = [];
  const logged: string[] = [];
  const keeper = Logger.make(({ message }) => void logged.push((Array.isArray(message) ? message : [message]).join(' ')));
  const answers = ids.flatMap((id) => answerOf(pass, id) ?? []);
  const done = await runEngine(
    engine(),
    freeOnce(answers, memory).pipe(
      Effect.provide(configGiven(ROOT, ENV)),
      Effect.provide(counting(asked)),
      Effect.provide(Logger.layer([keeper])),
      Effect.provideService(References.MinimumLogLevel, 'Info'),
      (program) => (clock ? Effect.provide(program, clock) : program),
    ),
  );
  assert.deepEqual(
    asked.filter((a) => a.door === 'askNow').map((a) => a.verb),
    [],
    'a sweep asks its place nothing that holds the process: every question goes off the loop',
  );
  return { ...done, logged, asked, verbs: asked.map((a) => a.verb) };
}

const lane = (id: string, step = 'work') => runRecord(ROOT, id).steps[step].workspace!;
const whole = (id: string) => fs.existsSync(lane(id)) && markerText(ROOT, id, 'pruned') === undefined;
const gone = (id: string) => !fs.existsSync(path.join(ROOT, 'worktrees', id));

/** A run of `folder` started on `repo`, its `work` at work in its worktree. */
async function started(folder: string, repo = aRepo(), more: { after?: string[] } = {}) {
  const run = await runPlaced(startRun({ brief: 'do it', repo, workflowDir: folder, ...more }));
  return { id: run.id, repo };
}

/** `work` does its work on its branch — a file of the run's own — and signs off; passes until its session is over. */
async function worked(id: string, outcome: 'done' | 'blocked' = 'done') {
  await ticked(() => atWork(id), `${id}'s work at work`);
  const at = lane(id);
  fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
  world().commit(at, `work of ${id}`);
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

/** A run of `work → ship` whose ending has signed off and is approved, its branch then merged by hand: finished, on its base. */
async function land(id: string, repo: string) {
  await worked(id);
  return shipped(id, repo);
}

/** The ending of a run whose work is done and signed off: approved, its branch merged by hand; passes until the run rests, succeeded. */
async function shipped(id: string, repo: string) {
  await stage.runWith(engine(), approveRun(id, 'ship'));
  mergedIn(repo, runRecord(ROOT, id).steps.work.branch!, `land ${id}`);
  return ticked((pass) => rests(pass, id, 'succeeded'), `${id} merged and at rest`);
}

/** What `nemia get runs` answers (`RunsListed`) over the stage's engine. */
const listed = async () => (await stage.main(['ls'], engine())) as RunsListed;

describe(
  'after a landing, the sweeps free what is finished and leave what is not \u2014 and the daemon frees and measures with no person',
  WAITED,
  () => {
    const s = story(test);
    s.test(
      'a run lands by its ending, and a later sweep frees its worktree: marked, said, and its record, branch and files kept',
      async () => {
        const { id, repo } = await started(ENDING);
        await land(id, repo);
        const wt = lane(id);
        const branch = runRecord(ROOT, id).steps.work.branch!;
        const tip = world().tip(repo, branch);
        assert.ok(tip, 'the run has its branch');
        const record = runText(ROOT, id) ?? '';
        assert.ok(fs.existsSync(wt), 'landed, its worktree is still there: no pass removes it');

        const pass = await tick();
        assert.ok(rests(pass, id, 'succeeded'), 'the pass answers the landed run at rest: what a sweep is fed');
        const done = await sweep(pass, [id], freshFreeMemory());

        assert.deepEqual(
          done.freed.map((p) => [p.id, p.kind, p.worktrees.map((w) => w.path)]),
          [[id, 'pruned', [wt]]],
        );
        assert.ok(!fs.existsSync(wt) && gone(id), 'the worktree and worktrees/<id> are gone');
        const mark = JSON.parse(markerText(ROOT, id, 'pruned') ?? '') as {
          at: string;
          worktrees: { path: string; bytes: number }[];
        };
        assert.ok(!Number.isNaN(Date.parse(mark.at)), 'the mark says when');
        assert.deepEqual(
          mark.worktrees.map((w) => [w.path, typeof w.bytes, w.bytes > 0]),
          [[wt, 'number', true]],
          'and each worktree with what it freed',
        );
        assert.match(
          done.logged.join('\n'),
          new RegExp(`^${id}  freed: removed 1 worktree, .+; its record, branches and files are kept$`, 'm'),
        );
        assert.deepEqual(
          done.verbs,
          ['inventory', 'standing', 'remove'],
          'one inventory, one standing and one remove, every one off the loop',
        );

        assert.equal(runText(ROOT, id) ?? '', record, 'the sweep wrote nothing on the run record');
        assert.equal(world().tip(repo, branch), tip, 'its branch is kept');
        assert.ok(fs.existsSync(path.join(ROOT, 'runs', id)), 'and its files under runs/<id>/');
        assert.equal((await stage.runWith(engine(), decideRun(id))).decision.kind, 'merged');
        const row = (await listed()).runs.find((r) => r.run.id === id);
        assert.ok(row?.run.pruned, `nemia get runs answers ${id} pruned`);
        assert.deepEqual(
          (await sweep(await tick(), [id], freshFreeMemory())).verbs,
          [],
          'freed, it is no candidate: nothing is asked again',
        );
      },
    );
    s.test(
      'a run that ends on a wait with no branch on its record, and whose refused try left a check unfiled, rests and is freed once merged',
      async () => {
        const { id, repo } = await started(LANDING);
        await ticked((pass) => {
          if (atWork(id)) sign(id);
          return Boolean(answerOf(pass, id)?.run.steps.land?.check);
        }, `${id}'s landing waiting`);
        const at = lane(id);
        fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
        world().commit(at, `work of ${id}`);
        const write = (condition: string, status: 'True' | 'False', n: number) =>
          stage.runWith(
            engine(),
            CONDITION.handler({ runId: id, step: 'land', condition, status, try: n, message: 'said', caller: OWNER }),
          );
        const checked = (status: string) =>
          ticked((pass) => {
            for (const [taskId, task] of tasksOf(id)) {
              if (task.phase === 'succeeded' || task.phase === 'failed') continue;
              stage.board().settle(taskId, status === 'failed' ? 'failed' : 'succeeded', { exitCode: status === 'failed' ? 1 : 0 });
            }
            return answerOf(pass, id)?.status === status;
          }, `${id} ${status}`);
        await write('turn', 'False', 1);
        await checked('failed');
        await stage.runWith(engine(), retryRun(id, 'land', { mode: 'recheck' }));
        await tick();
        await write('turn', 'True', 2);
        await write('landed', 'True', 2);
        await checked('succeeded');
        const run = runRecord(ROOT, id);
        const unfiled = run.steps.land?.tries?.[0]?.check?.tasks?.landed;
        assert.ok(unfiled && !stage.board().tasks.has(unfiled), 'the check behind the refused one was never filed');
        const { branch: _none, ...land } = run.steps.land;
        run.steps.land = land;
        rewriteRun(ROOT, run);
        assert.deepEqual((await sweep(await tick(), [id], freshFreeMemory())).freed, [], 'not merged yet, so it is left');
        assert.ok(whole(id));

        mergedIn(repo, run.steps.work.branch!, `land ${id}`);
        const pass = await tick();
        assert.ok(rests(pass, id, 'succeeded'), 'a check never filed keeps no finished run from rest');
        const done = await sweep(pass, [id], freshFreeMemory());
        assert.deepEqual([done.freed.map((p) => p.id), gone(id)], [[id], true]);
        assert.equal((await stage.runWith(engine(), decideRun(id))).decision.kind, 'merged');
      },
    );
    s.test(
      'a cancelled run whose tasks have settled is freed; one cancelled with a task still at work is left whole, and its place asked nothing',
      async () => {
        const settled = await started(ENDING);
        await worked(settled.id);
        await stage.runWith(engine(), cancelRun(settled.id));
        const inFlight = await started(WORK);
        await ticked(() => atWork(inFlight.id), 'the second run at work');
        await stage.runWith(engine(), cancelRun(inFlight.id));
        const pass = await ticked((p) => rests(p, settled.id, 'cancelled'), 'the settled run cancelled and at rest');
        assert.equal(answerOf(pass, inFlight.id)?.status, 'cancelled');
        assert.notEqual(answerOf(pass, inFlight.id)?.feed.atRest, true, 'a task of it is still at work: not at rest');

        const left = await sweep(pass, [inFlight.id], freshFreeMemory());
        assert.deepEqual([left.verbs, left.freed, whole(inFlight.id)], [[], [], true]);
        const done = await sweep(pass, [settled.id], freshFreeMemory());
        assert.deepEqual([done.freed.map((p) => p.id), gone(settled.id)], [[settled.id], true]);
        assert.equal(runRecord(ROOT, settled.id).pruned?.worktrees.length, 1);
      },
    );
    s.test(
      'REFUSED at shipped defaults: a run at its gate, a run that signed off blocked and a run in flight are each left whole by three sweeps, and nothing is asked of their place',
      async () => {
        const gated = await started(ENDING);
        await worked(gated.id);
        const failed = await started(WORK);
        await worked(failed.id, 'blocked');
        const flying = await started(WORK);
        await ticked(() => atWork(flying.id), 'the third run at work');
        const ids = [gated.id, failed.id, flying.id];
        const memory = freshFreeMemory();
        for (let k = 0; k < 3; k++) {
          const pass = await tick();
          assert.deepEqual(
            ids.map((id) => answerOf(pass, id)?.status),
            ['awaiting approval', 'waiting', 'running'],
            'a gate waiting on a person reads so, and a blocked step blocked: neither failed',
          );
          assert.equal(answerOf(pass, gated.id)?.feed.atRest, true, 'and the gated run is at rest: its status alone keeps it');
          const done = await sweep(pass, ids, memory);
          assert.deepEqual([done.verbs, done.freed, done.logged], [[], [], []]);
        }
        assert.deepEqual(ids.map(whole), [true, true, true]);
      },
    );
    s.test(
      'a run left unmerged is judged once: a second sweep with nothing written asks no inventory and lists no worktree, until its stamp moves or the backstop comes',
      async () => {
        const run = await started(WORK);
        await worked(run.id);
        const pass = await ticked((p) => rests(p, run.id, 'succeeded'), 'the run succeeded and at rest');
        const time = { now: 0 };
        const clock = { layer: clockAt(time) };
        const memory = freshFreeMemory();
        const first = await sweep(pass, [run.id], memory, clock.layer);
        assert.ok(first.verbs.includes('inventory'), 'the first sweep judges the run: its place is asked what it holds');
        assert.deepEqual(first.freed, [], 'unmerged, so left whole');
        const listing = vi.spyOn(fs, 'readdirSync');
        try {
          const second = await sweep(pass, [run.id], memory, clock.layer);
          assert.deepEqual(second.verbs, [], 'nothing written: the judgement stands, and the place is asked nothing');
          assert.deepEqual(
            listing.mock.calls.filter(([at]) => String(at).startsWith(path.join(ROOT, 'worktrees', run.id))),
            [],
            'and no folder of its worktree is listed',
          );
        } finally {
          listing.mockRestore();
        }
        plantMarker(ROOT, run.id, 'said/1', 'a word');
        const moved = await sweep(pass, [run.id], memory, clock.layer);
        assert.ok(moved.verbs.includes('inventory'), 'a marker written moves its stamp: it is judged again');
        time.now = FREE_AGAIN;
        const due = await sweep(pass, [run.id], memory, clock.layer);
        assert.ok(due.verbs.includes('inventory'), 'after the backstop it is judged again though nothing moved');
      },
    );
    s.test(
      'a run held, then cancelled at its gate — as ebky was — is freed at shipped defaults, and nemia get runs says its gate can never be approved',
      async () => {
        const { id } = await started(GATED);
        await worked(id);
        await stage.runWith(engine(), hold(id, []));
        await stage.runWith(engine(), cancelRun(id));
        assert.ok(markerText(ROOT, id, 'hold') !== undefined, 'the hold stands, cancelled');
        const work = stepRow(listedRow(await listed(), id), 'work');
        const gate = `${shownStatus(work)} · ${shownNote(work) ?? ''}`;
        assert.ok(!gate.includes('nemia approve'), `no verb a cancelled run refuses is offered: ${gate}`);
        assert.match(gate, /never can be/);

        const pass = await ticked((p) => rests(p, id, 'cancelled'), 'held, cancelled at its gate, and at rest');
        const done = await sweep(pass, [id], freshFreeMemory());
        assert.deepEqual([done.freed.map((p) => p.id), gone(id)], [[id], true]);
        assert.equal(runRecord(ROOT, id).pruned?.worktrees.length, 1);
      },
    );
    s.test(
      'REFUSED at shipped defaults: the same run held at its gate and not cancelled is left whole by three sweeps, and nothing is asked of its place or said',
      async () => {
        const { id } = await started(GATED);
        await worked(id);
        await stage.runWith(engine(), hold(id, []));
        const memory = freshFreeMemory();
        for (let k = 0; k < 3; k++) {
          const pass = await tick();
          assert.notEqual(answerOf(pass, id)?.status, 'cancelled');
          assert.notEqual(answerOf(pass, id)?.feed.atRest, true, 'held and not cancelled, its pass reads the hold: not at rest');
          const done = await sweep(pass, [id], memory);
          assert.deepEqual([done.verbs, done.freed, done.logged], [[], [], []]);
        }
        assert.ok(whole(id));
      },
    );
    s.test(
      'REFUSED at shipped defaults: a held run whose work is done is no finished run, and nothing is said of it; a finished run whose record froze no steps is left out of the pass, and freed by hand',
      async () => {
        const { id, repo } = await started(WORK);
        await ticked(() => atWork(id), `${id}'s work at work`);
        await stage.runWith(engine(), hold(id, []));
        const at = lane(id);
        fs.writeFileSync(path.join(at, `${id}.txt`), 'work\n');
        world().commit(at, `work of ${id}`);
        sign(id);
        await ticked(() => !atWork(id), `${id}'s work signed off, held`);
        const memory = freshFreeMemory();
        for (let k = 0; k < 2; k++) {
          const pass = await tick();
          assert.equal(answerOf(pass, id)?.status, 'running', 'a hold is no decision about the work: the run reads running');
          const done = await sweep(pass, [id], memory);
          assert.deepEqual([done.freed, done.verbs, done.logged], [[], [], []]);
        }

        await stage.runWith(engine(), unhold(id));
        await ticked((p) => rests(p, id, 'succeeded'), 'the hold lifted, succeeded and at rest');
        mergedIn(repo, runRecord(ROOT, id).steps.work.branch!, 'by hand');
        const record = runRecord(ROOT, id);
        delete record.stepsFiles;
        plantRun(ROOT, id, JSON.stringify(record, null, 2));
        const logged: string[] = [];
        const said: string[] = [];
        for (let k = 0; k < 3; k++) {
          const pass = await tick();
          assert.equal(answerOf(pass, id), undefined, 'a record that froze no steps is left out of the pass, never at rest');
          const done = await sweep(pass, [id], memory);
          assert.deepEqual([done.freed, done.verbs], [[], []], 'nothing is asked of its place');
          logged.push(...done.logged);
          said.push(...(pass.unreadable ?? []).filter((line) => line.startsWith(`${id} `)));
        }
        assert.deepEqual(logged, [], 'the sweep says nothing of a run the pass left out');
        assert.equal(said.length, 3, 'the pass says it each time it reads it');
        assert.ok(said[0]?.includes(`nemia delete runs/${id}`), said[0]);
        assert.ok(whole(id));

        const pruned = await forgetTyped((effect) => stage.runWith(engine(), effect), ROOT, ['prune', id, '--yes']);
        assert.ok(pruned.printed.join('\n').includes(`nemia delete runs/${id}`), 'a prune says what frees it: the delete');
        assert.ok(whole(id), 'and frees nothing');
        await forgetTyped((effect) => stage.runWith(engine(), effect), ROOT, ['rm', id]);
        assert.ok(gone(id), 'the delete forgets it whole');
      },
    );
    s.test(
      "REFUSED at shipped defaults: a run that succeeded with a person's merge left is judged, left whole and nothing is said; merged by hand, a later sweep frees it",
      async () => {
        const { id, repo } = await started(WORK);
        await worked(id);
        const memory = freshFreeMemory();
        const time = { now: 0 };
        const pass = await ticked((p) => rests(p, id, 'succeeded'), 'succeeded and at rest');
        const first = await sweep(pass, [id], memory, clockAt(time));
        assert.deepEqual(
          first.verbs.filter((v) => v === 'inventory' || v === 'remove'),
          ['inventory'],
          'judged, never removed',
        );
        assert.deepEqual([first.freed, first.said, first.logged, whole(id)], [[], [], [], true]);

        mergedIn(repo, runRecord(ROOT, id).steps.work.branch!, 'by hand');
        const waiting = await sweep(await tick(), [id], memory, clockAt(time));
        assert.deepEqual([waiting.verbs, waiting.freed], [[], []], 'a merge on the base writes nothing to the store: the judgement stands');
        time.now = FREE_AGAIN;
        const done = await sweep(await tick(), [id], memory, clockAt(time));
        assert.deepEqual([done.freed.map((p) => p.id), gone(id)], [[id], true], 'on its base now, it is finished, once the backstop came');
      },
    );
    s.test(
      'a restart between the landing and the sweep changes nothing: a daemon that remembers nothing frees the run on its first pass and sweep',
      async () => {
        const { id, repo } = await started(ENDING);
        await land(id, repo);
        const pass = await tick(freshWorkingSet());
        assert.ok(rests(pass, id, 'succeeded'), 'judged in full by a pass with no memo, it is at rest');
        const done = await sweep(pass, [id], freshFreeMemory());
        assert.deepEqual([done.freed.map((p) => p.id), gone(id)], [[id], true]);
      },
    );
    s.test(
      'a removal cut short — the run marked pruned, its worktree still on disk — is finished by the next sweep, and the mark lists it',
      async () => {
        const { id } = await merged();
        const wt = lane(id);
        files.runs.prune(id, { at: '2026-10-11T10:00:00.000Z', worktrees: [] });
        const done = await sweep(await tick(freshWorkingSet()), [id], freshFreeMemory());
        assert.deepEqual([done.freed.map((p) => p.id), gone(id)], [[id], true]);
        assert.deepEqual(
          runRecord(ROOT, id).pruned?.worktrees.map((w) => w.path),
          [wt],
        );
      },
    );
    s.test('a chain: a run waiting --after a landed, freed run starts from main, lands, and is freed in its turn', async () => {
      const a = await started(ENDING);
      const b = await started(ENDING, a.repo, { after: [a.id] });
      await worked(a.id);
      assert.ok(!runRecord(ROOT, b.id).steps.work?.taskId, 'B waits while A has not landed');
      const landed = await shipped(a.id, a.repo);
      const memory = freshFreeMemory();
      assert.deepEqual(
        (await sweep(landed, [a.id, b.id], memory)).freed.map((p) => p.id),
        [a.id],
      );
      assert.ok(gone(a.id), "A's worktree is gone before B has done any work");

      await land(b.id, b.repo);
      assert.ok(fs.existsSync(path.join(lane(b.id), `${a.id}.txt`)), "B's worktree was cut from main, with A's work on it");
      assert.deepEqual(
        (await sweep(await tick(), [a.id, b.id], memory)).freed.map((p) => p.id),
        [b.id],
      );
      assert.ok(gone(b.id));
    });
    s.test(
      'REFUSED at shipped defaults: a store with more finished runs than a sweep may free is freed over several, one remove a repository; a run that stays is judged once a sweep at most',
      async () => {
        const repo = aRepo();
        const runs: string[] = [];
        for (let k = 0; k < 2 * FREE_A_SWEEP + 1; k++) runs.push((await merged(repo)).id);
        const kept = await merged(repo);
        fs.writeFileSync(path.join(lane(kept.id), 'left.txt'), 'not committed\n');
        const ids = [...runs, kept.id];
        const memory = freshFreeMemory();
        const sweeps: Awaited<ReturnType<typeof sweep>>[] = [];
        for (let k = 0; k < 5; k++) sweeps.push(await sweep(await tick(), ids, memory));
        const count = (verb: PlaceVerb) => sweeps.map((s) => s.verbs.filter((v) => v === verb).length);

        assert.deepEqual(
          sweeps.map((s) => s.freed.map((p) => p.id)),
          [runs.slice(0, FREE_A_SWEEP), runs.slice(FREE_A_SWEEP, 2 * FREE_A_SWEEP), runs.slice(2 * FREE_A_SWEEP), [], []],
          'a sweep frees FREE_A_SWEEP runs and no more',
        );
        assert.deepEqual(
          count('inventory'),
          [FREE_A_SWEEP, FREE_A_SWEEP, 2, 0, 0],
          'and judges no more: the run that stays is judged once, and not again while nothing it read moved',
        );
        assert.deepEqual(count('remove'), [1, 1, 1, 0, 0], 'one remove a repository, whatever the runs');
        const first = sweeps[0].asked.find((a) => a.verb === 'remove')!.request as PlaceRequests['remove'];
        assert.deepEqual(
          [first.repo, first.workspaces.length, first.branches],
          [repo, FREE_A_SWEEP, []],
          'carrying every worktree, and no branch',
        );
        assert.ok(whole(kept.id));
      },
    );
    s.test('runs of two repositories freed by one sweep: the place is asked one remove each', async () => {
      const [here, there] = [aRepo(), aRepo()];
      const ids = [(await merged(here)).id, (await merged(here)).id, (await merged(there)).id];
      const done = await sweep(await tick(), ids, freshFreeMemory());
      assert.deepEqual(new Set(done.freed.map((p) => p.id)), new Set(ids));
      const removes = done.asked.filter((a) => a.verb === 'remove').map((a) => a.request as PlaceRequests['remove']);
      assert.deepEqual(
        removes.map((r) => `${r.repo} ${r.workspaces.length}`).sort((a, b) => a.localeCompare(b)),
        [`${here} 2`, `${there} 1`].sort((a, b) => a.localeCompare(b)),
      );
    });
    s.test('REFUSED at shipped defaults: with WF_KEEP_WORKTREES=1 a sweep asks nothing and frees nothing; unset, it frees', async (t) => {
      const { id } = await merged();
      const pass = await tick();
      ENV.WF_KEEP_WORKTREES = '1';
      t.onTestFinished(() => {
        ENV.WF_KEEP_WORKTREES = undefined;
      });
      const keptWhole = await sweep(pass, [id], freshFreeMemory());
      assert.deepEqual([keptWhole.verbs, keptWhole.freed, whole(id)], [[], [], true]);
      ENV.WF_KEEP_WORKTREES = undefined;
      assert.deepEqual(
        (await sweep(pass, [id], freshFreeMemory())).freed.map((p) => p.id),
        [id],
      );
    });
    s.test('the daemon frees a finished run with no person: `up` forks the sweep beside its passes', async (t) => {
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
      await until(t, () => gone(id), `the daemon frees ${id}`, { everyMs: 50 });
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
  },
);

test(
  'REFUSED at shipped defaults: a sweep that fails ends nothing — the loop warns once while its words stand, sweeps on, and frees once the cause is gone',
  WAITED,
  async (t) => {
    const { id } = await merged();
    const pass = await tick();
    const warned: string[] = [];
    const keeper = Logger.make(({ message }) => void warned.push((Array.isArray(message) ? message : [message]).join(' ')));
    let sweeps = 0;
    const answers = () => {
      sweeps++;
      return pass.runs.filter((a) => a.run.id === id);
    };
    ENV.WF_KEEP_WORKTREES = 'yes';
    t.onTestFinished(() => {
      ENV.WF_KEEP_WORKTREES = undefined;
    });
    const clock = steeredClock();
    const loop = Effect.runFork(
      free(answers).pipe(
        Effect.provide(storeConfigLayer(ENV)),
        Effect.provide(EngineService.layer(engine())),
        Effect.provide(stage.place().layer),
        Effect.provide(Logger.layer([keeper])),
        Effect.provide(clock.layer),
      ),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    const ended = Effect.runPromise(Fiber.join(loop)).then(() => assert.fail('the loop ended'));
    const rested = (times: number) =>
      Promise.race([until(t, () => clock.asked.length === times, `the loop is at rest ${times}`, { bell: clock.bell }), ended]);
    await rested(1);
    assert.deepEqual([clock.asked, sweeps], [[5_000], 1], 'the rest is the shipped five seconds');
    await clock.adjust(4_999);
    assert.deepEqual([clock.woken, clock.asked, sweeps], [[], [5_000], 1], 'a millisecond before its rest ends, no sweep');
    await clock.adjust(1);
    await rested(2);
    assert.deepEqual([clock.woken, sweeps], [[5_000], 2], 'at five seconds, the next sweep');
    for (const times of [3, 4]) {
      await clock.adjust(5_000);
      await rested(times);
    }
    assert.equal(sweeps, 4);
    assert.deepEqual(
      warned,
      [
        'The worktrees of finished runs could not be freed this sweep: WF_KEEP_WORKTREES=yes is neither 1 nor 0. It keeps the worktrees of every finished run, which the daemon otherwise removes: WF_KEEP_WORKTREES=1 — or 0, or unset, to have them freed.',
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
    free(answers, passes).pipe(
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

describe('the rule as data: which answers are candidates, which a sweep takes, and what is said of one left', () => {
  const answer = (id: string, status: RunStatusWord, atRest: boolean, repo = true) => ({
    run: (repo ? { id, repo: '/r' } : { id, place: { kind: 'folder' } }) as never,
    status,
    feed: atRest ? { atRest: true as const } : {},
  });
  test('`freeable`: the runs at rest that succeeded or were cancelled, of a repository', () => {
    assert.deepEqual(
      freeable([
        answer('merged', 'succeeded', true),
        answer('cancelled', 'cancelled', true),
        answer('gated', 'failed', true),
        answer('flying', 'running', false),
        answer('settling', 'cancelled', false),
        answer('folder', 'succeeded', true, false),
      ]),
      ['merged', 'cancelled'],
    );
  });
  test('`freeTurn`: the bound of those never judged, then the one whose judgement no longer stands', () => {
    const at = (id: string, judged: { stamp: string | null; at: number } | null = null, stamp: string | null = id) => ({
      id,
      stamp,
      judged,
    });
    const all = ['a', 'b', 'c', 'd', 'e'].map((id) => at(id));
    assert.deepEqual(freeTurn(all, 2, 0, 100), ['a', 'b'], 'the bound, of those never judged');
    const judged = ['a', 'b', 'c', 'd', 'e'].map((id, k) => at(id, { stamp: id, at: k }, id));
    assert.deepEqual(freeTurn(judged, 2, 102, 100), ['a'], 'past the backstop, the one judged longest ago among those due');
    assert.deepEqual(freeTurn([at('a', { stamp: 'a', at: 0 }, 'moved'), ...judged.slice(1)], 2, 50, 100), ['a'], 'a stamp that moved');
    assert.deepEqual(freeTurn([at('a', { stamp: null, at: 0 }, null)], 2, 1, 100), ['a'], 'a stamp that cannot be read never stands');
  });
  test('`freeSaid`: what is said of a run a sweep left — a place unread or a hold of git, never a rule of the run', () => {
    const facts = { decided: 'merged' as const, held: null, owed: [], worktrees: [] };
    assert.equal(freeSaid(undefined, 'the place did not answer'), 'the place did not answer');
    assert.equal(freeSaid(facts, 'locked'), 'locked');
    assert.equal(freeSaid({ ...facts, decided: 'cancelled' }, 'locked'), 'locked');
    assert.equal(freeSaid({ ...facts, decided: 'awaiting' }, 'not merged'), null, "a merge left is the rule's boundary");
    assert.equal(freeSaid({ ...facts, decided: 'running' }, 'not over'), null);
    assert.equal(freeSaid({ ...facts, held: 'an ask no pass has spent' }, 'held'), null);
    assert.equal(freeSaid({ ...facts, owed: ['work'] }, 'owed'), null);
  });
});
