/**
 * What is done for a run's setup (`setup.ts`): a verb that takes a person's ask of a torn-down run takes its pruned mark back
 * (`broughtBack`); the pass makes each worktree a filing needs and is missing, before it files (`setUp`), cuts a ready step's
 * (`cutFor`) and brings a worktree's dependencies to its lockfile (`depsBefore`), writing each failure on the run and taking it off on a
 * success. Level-triggered: each works from the record and the disk alone, so a pass that died half way leaves the next one to finish. A
 * verb: it asks the run's place, and writes the run handed to it, which the pass writes down.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect } from 'effect';
import { isCommandNode } from '../command-node/index.ts';
import { withinEffect } from '../meter/tally.store.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun, type RepositoryRun, type Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { Conflict } from '../refusal/refusal.ts';
import type { Retry } from '../retry/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { isScript } from '../script/script.store.ts';
import type { StepSpec } from '../step/step.ts';
import type { Round } from '../status/status.ts';
import type { Filing } from '../tick/file.verb.ts';
import { stepNamed } from '../tick/told.verb.ts';
import { isWaitNode } from '../wait-node/index.ts';
import { besideHeard } from '../workspace/beside.store.ts';
import { ranShape, workspacePlan, type Provisioned } from '../workspace/workspace.ts';
import {
  cutNotes,
  keepWorktreeInstalled,
  reinstalledNotes,
  workspaceAgain,
  workspaceFor,
  type Reinstalled,
  type Uncut,
} from '../workspace/worktree.store.ts';
import { heldBySetup, nextAttempt, setupDone, setupFailed, workspaceMove } from './setup.ts';

/** How long after a prune began its removal may still be at work on a worktree that stands. */
const REMOVING_MS = 2 * 60_000;

/**
 * The pruned mark of a run taken back, for an ask judged good and about to be written: the next pass then makes its worktree again. Nothing
 * for a run nobody pruned. Refused as `Raced` while the removal that marked it may still be at work.
 * @param run The run the ask is of, as the verb read it.
 */
export const broughtBack = Effect.fn('broughtBack')(function* (run: Run) {
  if (!run.pruned) return;
  const since = (yield* Clock.currentTimeMillis) - (Date.parse(run.pruned.at) || 0);
  const standing = Object.values(run.steps).some((step) => step.workspace !== undefined && fs.existsSync(step.workspace));
  if (since < REMOVING_MS && isRepositoryRun(run) && run.isolate && standing)
    return yield* Effect.fail(
      new Conflict({
        message: `${run.id} is being pruned now: its worktrees are still being removed. Ask again in a moment.`,
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'Raced' }] },
      }),
    );
  yield* (yield* RunDoor).runs.prune(RunId.read(run.id), undefined);
});

/** What of the pass's filing the setup reads and writes. */
type Setting = Pick<Filing, 'run' | 'reads' | 'home' | 'notes' | 'mayFile'>;

/** What a pass is due to file: the tries, the rounds, the steps whose checks are due, and the ready steps. */
type Filed = {
  readonly tries: readonly Retry[];
  readonly rounds: readonly Round[];
  readonly checks: readonly string[];
  readonly ready: readonly string[];
};

/** What came of a worktree's dependencies for `step`, written on the run: a failure over the last one's, or the last one's taken off. */
const depsRecorded = Effect.fnUntraced(function* (run: Run, step: string, deps: Provisioned | undefined) {
  if (deps?.tree !== 'failed') return setupDone(run, 'dependencies', step);
  const message = `its dependencies could not be installed: ${deps.error}`;
  return setupFailed(run, 'dependencies', step, { reason: 'MakeFailed', message }, yield* Clock.currentTimeMillis);
});

/** Why a worktree was not made for `step`, written on the run over the last failure, with what to do where its branch is gone. */
const failedFor = Effect.fnUntraced(function* (run: Run, step: string, made: Uncut) {
  const failed = made.gone
    ? {
        reason: 'SourceGone' as const,
        message: `${made.why}. Put the branch back and the run goes on by itself, or start a new run: nemia start`,
      }
    : { reason: 'MakeFailed' as const, message: made.why };
  setupFailed(run, 'worktree', step, failed, yield* Clock.currentTimeMillis);
});

/**
 * A run's worktree brought to its lockfile before a step files a try, a round or a check in it (`keepWorktreeInstalled`), within the pass's
 * `act`, its notes the step's and its failure the run's: what it did, or undefined where nothing was due — and for a run that cuts no
 * worktree.
 * @param f The pass's filing.
 * @param name The step.
 * @param workspace The worktree it works in.
 * @param absentOnly Whether only a worktree with no dependencies at all is given some.
 */
export const depsBefore = Effect.fnUntraced(function* (f: Setting, name: string, workspace: string, absentOnly = false) {
  const { run } = f;
  if (!isRepositoryRun(run) || !run.isolate) return undefined;
  const again: Reinstalled | undefined = yield* withinEffect(
    'act',
    Effect.promise(() => keepWorktreeInstalled(f.home, run.id, run.repo, workspace, absentOnly)),
  );
  if (again) f.notes.push(...reinstalledNotes(run.repo, again).map((note) => `${name}: ${note}`));
  yield* depsRecorded(run, name, again?.deps);
  return again;
});

/** Whether a ready step runs in its first parent's workspace, with no session of its own: a script or a command. */
const inParents = (step: StepSpec) => isScript(step) || isCommandNode(step);

/** The workspace a ready step starts in where the record names one: its first parent's, or its own from before a round; else undefined. */
const readyIn = (f: Setting, step: StepSpec) => {
  const { run, reads } = f;
  if (isWaitNode(step)) return undefined;
  const { steps, step: ran } = ranShape(run, reads.steps, step);
  const plan = workspacePlan(steps, ran);
  const [first] = [...step.after].sort();
  const from = inParents(step) ? first : plan.kind === 'inherit' ? plan.from : step.name;
  return from === undefined ? undefined : run.steps[from]?.workspace;
};

/** Whether `workspace` is one the run cut for itself, by its path, and so one the run may make again. */
const ownWorktree = (home: string, run: Run, workspace: string) => path.dirname(workspace) === path.join(home, 'worktrees', run.id);

/** `workspace` made again for `step` from its branch: whether it stands now, its failure written on the run where it does not. */
const remade = Effect.fnUntraced(function* (f: Setting, run: RepositoryRun, name: string, workspace: string) {
  if (!(yield* f.mayFile)) return false;
  const made = yield* withinEffect('act', workspaceAgain(f.home, run, workspace, yield* PlaceService));
  if ('uncut' in made) {
    f.notes.push(`${name}: ${made.uncut}`);
    yield* failedFor(run, name, made);
    return false;
  }
  setupDone(run, 'worktree', name);
  f.notes.push(
    `${name}: ${workspace} made again from its branch, without the files git ignores`,
    ...made.notes.map((n) => `${name}: ${n}`),
  );
  if (inParents(stepNamed(f, name))) yield* depsBefore(f, name, workspace);
  return true;
});

/** Whether `name` may be filed on the workspace `named` for it: a worktree of the run's own that is gone is made again first. */
const readyOn = Effect.fnUntraced(function* (f: Filing, run: RepositoryRun, name: string, named: string | undefined, now: number) {
  const workspace = named !== undefined && ownWorktree(f.home, run, named) ? named : undefined;
  const stands = workspace !== undefined && fs.existsSync(workspace);
  const move = workspaceMove({ recorded: workspace !== undefined, stands, waiting: now < nextAttempt(run, name) });
  if (move === 'use') setupDone(run, 'worktree', name);
  if (move === 'remake' && workspace !== undefined) return yield* remade(f, run, name, workspace);
  return move !== 'wait';
});

/**
 * The setup of a pass, before it files: each worktree a filing due needs and is not on disk made again from its branch, at its path
 * (`workspaceMove`), and what of the filing is ready to go, a step whose worktree failed left out until its next attempt. A ready step's
 * new worktree is cut as it is filed (`cutFor`). A run that cuts no worktree, and one whose worktrees all stand, files as it was due.
 * @param f The pass's filing, whose run is written.
 * @param due What the pass is due to file.
 */
export const setUp = Effect.fn('setUp')(function* (f: Filing, due: Filed) {
  const { run } = f;
  if (!isRepositoryRun(run) || !run.isolate) return due;
  const now = yield* Clock.currentTimeMillis;
  const held = new Set<string>();
  const tried = due.tries.filter((r) => !r.stopFirst).map((r) => r.step);
  const filed = new Set([...tried, ...due.rounds.map((r) => r.target), ...due.checks]);
  for (const name of new Set([...filed, ...due.ready])) {
    const named = filed.has(name) ? run.steps[name]?.workspace : readyIn(f, stepNamed(f, name));
    if (!(yield* readyOn(f, run, name, named, now))) held.add(name);
  }
  if (!held.size) return due;
  return {
    tries: due.tries.filter((r) => r.stopFirst || !held.has(r.step)),
    rounds: due.rounds.filter((r) => !held.has(r.target)),
    checks: due.checks.filter((name) => !held.has(name)),
    ready: due.ready.filter((name) => !held.has(name)),
  } satisfies Filed;
});

/**
 * The workspace cut for a ready step (`workspaceFor`), and what it needs besides itself (`besideHeard`): undefined, and noted, where the
 * place gave either no answer, or where a duty the run needs failed. What came of the worktree and of its dependencies is written on the
 * run.
 * @param home The store's root.
 * @param f The pass's filing, whose run is written.
 * @param step The ready step.
 */
export const cutFor = Effect.fnUntraced(function* (home: string, f: Filing, step: StepSpec) {
  const made = yield* withinEffect('act', workspaceFor(home, f.run, f.reads.steps, step, yield* PlaceService));
  f.notes.push(...cutNotes(step.name, made));
  if (!('cut' in made)) {
    yield* failedFor(f.run, step.name, made);
    return undefined;
  }
  setupDone(f.run, 'worktree', step.name);
  yield* depsRecorded(f.run, step.name, made.cut.deps);
  if (heldBySetup(f.run, step.name) !== undefined) return undefined;
  const beside = yield* besideHeard(f, step, made.cut.workspace);
  return beside && { place: made.cut, beside };
});
