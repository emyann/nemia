/**
 * What the pass does for a run's setup (`setup.ts`): it makes each worktree a filing needs and is missing, before it files (`setUp`), cuts
 * a ready step's (`cutFor`) and has a worktree's dependencies brought to its lockfile (`treeFor`), leaving out of the pass what waits for
 * an install at work, writing each failure on the run and taking it off on a success. Level-triggered: each works from the record and the
 * disk alone, so a pass that died half way leaves the next one to finish. A verb: it asks the run's place, and writes the run handed to
 * it, which the pass writes down.
 */
import path from 'node:path';
import { Clock, Effect } from 'effect';
import { isCommandNode } from '../command-node/index.ts';
import { dutiesHolding, dutiesIn, heldNow } from '../duty/index.ts';
import { withinEffect } from '../meter/tally.store.ts';
import { PlaceService } from '../place/place.store.ts';
import { dutyHoldersAt } from '../program/program.verb.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, type RepositoryRun, type Run, type StepRecord } from '../record/record.ts';
import type { Retry } from '../retry/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { isScript } from '../script/script.store.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import type { Round } from '../status/status.ts';
import { stepNamed, type RunRead } from '../tick/told.verb.ts';
import { isWaitNode } from '../wait-node/index.ts';
import { besideHeard } from '../workspace/beside.store.ts';
import { homeOf, ranShape, workspacePlan, type Provisioned } from '../workspace/index.ts';
import { heldByInstall, installAtWork, treeFor, type Installing, type TreeAsk } from '../workspace/install.verb.ts';
import { cutNotes, workspaceAgain, workspaceAt, workspaceFor, type Uncut } from '../workspace/worktree.store.ts';
import { heldBySetup, nextAttempt, setupDone, setupFailed, workspaceMove } from './setup.ts';
import { worktreesThere } from '../store-files/run-files.store.ts';

/** What of the pass's filing the setup reads and writes. */
export type Setting = Installing & {
  readonly reads: RunRead;
  /** Whether a task held open waits for a word, so a try may answer it in the session that signed. */
  readonly closer: { readonly awaitsWord: (taskId: string) => boolean };
};

/** What a pass is due to file: the tries, the rounds, the steps whose checks are due, and the ready steps. */
export type Filed = {
  readonly tries: readonly Retry[];
  readonly rounds: readonly Round[];
  readonly checks: readonly string[];
  readonly ready: readonly string[];
};

/**
 * What came of the dependencies of `workspace` for `step`, written on the run: a failure over the last one's, or, once they are good, the
 * last one of each step on that worktree taken off.
 */
const depsRecorded = Effect.fnUntraced(function* (run: Run, step: string, workspace: string, deps: Provisioned | undefined) {
  if (deps?.tree !== 'failed') return setupDone(run, 'dependencies', step, workspace);
  const message = `its dependencies could not be installed: ${deps.error}`;
  return setupFailed(run, 'dependencies', step, { reason: 'MakeFailed', message, workspace }, yield* Clock.currentTimeMillis);
});

/**
 * Why a worktree was not made for `step`, written on the run over the last failure, with what to do where its branch is gone; `workspace`
 * is the worktree where the record names it already.
 */
const failedFor = Effect.fnUntraced(function* (run: Run, step: string, made: Uncut, workspace?: string) {
  const failed = made.gone
    ? {
        reason: 'SourceGone' as const,
        message: `${made.why}. Put the branch back and the run goes on by itself, or start a new run: nemia start`,
      }
    : { reason: 'MakeFailed' as const, message: made.why };
  setupFailed(run, 'worktree', step, { ...failed, ...(workspace === undefined ? {} : { workspace }) }, yield* Clock.currentTimeMillis);
});

/**
 * The worktree `workspace` brought to its lockfile for what step `name` is about to file in it (`treeFor`), its failure written on the
 * run: whether it may be filed on this pass, false while an install is at work there.
 */
const treeReady = Effect.fnUntraced(function* (f: Setting, name: string, workspace: string, ask: TreeAsk) {
  const tree = yield* treeFor(f, name, workspace, ask);
  if (tree.state === 'waiting') {
    heldByInstall(f.run, name, workspace);
    return false;
  }
  yield* depsRecorded(f.run, name, workspace, tree.again?.deps);
  return true;
});

/**
 * What this pass's setup did to the dependencies of `workspace` before anything was filed in it, for a session's brief and a check's
 * first line: undefined where nothing was due.
 * @param f The pass's filing.
 * @param workspace The worktree.
 */
export const depsGiven = (f: Pick<Setting, 'trees'>, workspace: string) => {
  const tree = f.trees.get(workspace)?.tree;
  return tree?.state === 'ready' ? tree.again?.deps : undefined;
};

/**
 * Whether the setup of this pass left something out of it to wait for an install.
 * @param f The pass's filing, with the trees it read.
 */
export const installsAwaited = (f: Pick<Setting, 'trees'>) => [...f.trees.values()].some(({ tree }) => tree.state === 'waiting');

/** Whether a ready step runs with no session of its own, in the workspace of a step before it where there is one: a script or a command. */
const inParents = (step: StepSpec) => isScript(step) || isCommandNode(step);

/**
 * The workspace a ready step starts in where the record names one: the one it continues, a command's being its home's (`homeOf`) and a
 * script's its first parent's, or its own from before a round; else undefined.
 */
const readyIn = (f: Setting, step: StepSpec) => {
  const { run, reads } = f;
  if (isWaitNode(step)) return undefined;
  if (isCommandNode(step)) return (homeOf(run, reads.steps, step) ?? run.steps[step.name])?.workspace;
  const { steps, step: ran, shared } = ranShape(run, reads.steps, step);
  const plan = workspacePlan(steps, ran, shared);
  const [first] = [...step.after].sort();
  const from = isScript(step) ? first : plan.kind === 'inherit' ? plan.from : step.name;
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
    yield* failedFor(run, name, made, workspace);
    return false;
  }
  setupDone(run, 'worktree', name, workspace);
  f.notes.push(
    `${name}: ${workspace} made again from its branch, without the files git ignores`,
    ...made.notes.map((n) => `${name}: ${n}`),
  );
  return true;
});

/** Whether `name` may be filed on the workspace `named` for it: a worktree of the run's own that is gone is made again first. */
const readyOn = Effect.fnUntraced(function* (f: Setting, run: RepositoryRun, name: string, named: string | undefined, now: number) {
  const workspace = named !== undefined && ownWorktree(f.home, run, named) ? named : undefined;
  const stands = workspace !== undefined && worktreesThere(f.home, run.id, path.basename(workspace));
  const move = workspaceMove({ recorded: workspace !== undefined, stands, waiting: now < nextAttempt(run, name) });
  if (move === 'use' && workspace !== undefined) setupDone(run, 'worktree', name, workspace);
  if (move === 'remake' && workspace !== undefined) return yield* remade(f, run, name, workspace);
  return move !== 'wait';
});

/**
 * The setup duties of the run's programs asked, before anything of it is made, and whether one keeps it from filing. A run whose teardown
 * duties were asked has every duty opened again first, since what its setup made may be gone. Who holds each is read now and written where
 * it moved, so a duty no program declares any more holds nothing. The run handed in carries the duties as they are left.
 */
const heldByDuties = Effect.fnUntraced(function* (f: Setting, now: number) {
  const { run } = f;
  if (!run.duties?.length) return false;
  const { duties } = yield* RunDoor;
  const id = RunId.read(run.id);
  if (dutiesIn(run, 'teardown').some((duty) => duty.mark !== 'idle')) run.duties = yield* duties.reopen(id);
  const open = dutiesIn(run, 'setup').filter((duty) => duty.mark !== 'done');
  if (open.length === 0) return false;
  const holders = (yield* dutyHoldersAt(f.home))(run.factory);
  if (open.some((duty) => duty.mark === 'idle' || heldNow(duty, holders) !== duty))
    run.duties = (yield* duties.ask(id, 'setup', holders)) ?? run.duties;
  return dutiesHolding(dutiesIn(run, 'setup'), now, null).length > 0;
});

/**
 * Why the tree of `name`'s worktree is asked for on this pass, or undefined where nothing it files there runs on this machine's tree: a
 * check's command and a try or a round of a session here need one brought to its lockfile; a session held open that is answered, and a
 * command, keep the tree they find, and need one only where there is none. A ready session's is asked as its workspace is cut (`cutFor`).
 */
const treeAsked = (f: Setting, name: string, due: Filed) => {
  const step = stepNamed(f, name);
  if (isWaitNode(step)) return undefined;
  const tried = due.tries.find((r) => r.step === name && !r.stopFirst);
  const checked = due.checks.includes(name) || tried?.mode === 'recheck';
  if (checked && stepChecks(step).some((check) => check.condition === undefined)) return 'filing' satisfies TreeAsk;
  if (inParents(step)) return 'absent' satisfies TreeAsk;
  if (isRemoteHarness(step.harness) || checked) return undefined;
  const taskId = f.run.steps[name]?.taskId;
  if (tried)
    return tried.by === 'ask' && tried.mode === 'continue' && taskId && f.closer.awaitsWord(taskId)
      ? ('absent' satisfies TreeAsk)
      : ('filing' satisfies TreeAsk);
  return due.rounds.some((r) => r.target === name) ? ('filing' satisfies TreeAsk) : undefined;
};

/** Whether `due` holds anything the setup comes before: a try that only stops what came before it needs none. */
const filesAnything = (due: Filed) =>
  due.tries.some((r) => !r.stopFirst) || due.rounds.length > 0 || due.checks.length > 0 || due.ready.length > 0;

/** Of `due`, the tries that only stop what came before them: what is left of a pass that may file nothing. */
const onlyStops = (due: Filed) => ({ tries: due.tries.filter((r) => r.stopFirst), rounds: [], checks: [], ready: [] }) satisfies Filed;

/** The steps `due` files anything for, each once: those filed again, and those ready for the first time. */
const stepsOf = (due: Filed) => {
  const tried = due.tries.filter((r) => !r.stopFirst).map((r) => r.step);
  const filed = new Set([...tried, ...due.rounds.map((r) => r.target), ...due.checks]);
  return { filed, all: new Set([...filed, ...due.ready]) };
};

/** Why nothing more is filed for a run stored while one could work in the repository's checkout. */
const IN_CHECKOUT = "it works in the repository's own checkout, and a run no longer does: start it again with nemia start";

/** `IN_CHECKOUT` written on `run` for each step due, once: where a failure stands already the run is left as it is. */
const neverInCheckout = (run: Run, due: Filed, now: number) => {
  for (const name of stepsOf(due).all)
    if (run.setup?.worktree?.[name] === undefined) setupFailed(run, 'worktree', name, { reason: 'MakeFailed', message: IN_CHECKOUT }, now);
};

/**
 * The setup of a pass, before it files: nothing filed for a run stored as working in the checkout (`neverInCheckout`); the duties its
 * programs hold asked, and nothing filed while one the run needs is not done (`heldByDuties`); then each worktree a filing due needs and
 * is not on disk made again from its branch, at its path (`workspaceMove`), its dependencies brought to its lockfile, and what of the
 * filing is ready to go: a step whose worktree failed is left out until its next attempt, and one whose worktree an install is at work in
 * until that ends. A ready step's new worktree is cut as it is filed (`cutFor`). A run of folders, and one whose worktrees all stand,
 * files as it was due.
 * @param f The pass's filing, whose run is written.
 * @param due What the pass is due to file.
 */
export const setUp = Effect.fn('setUp')(function* (f: Setting, due: Filed) {
  const { run } = f;
  const now = yield* Clock.currentTimeMillis;
  if (isRepositoryRun(run) && !run.isolate) {
    neverInCheckout(run, due, now);
    return onlyStops(due);
  }
  if (filesAnything(due) && (yield* f.mayFile) && (yield* heldByDuties(f, now))) return onlyStops(due);
  if (!isRepositoryRun(run)) return due;
  const held = new Set<string>();
  const { filed, all } = stepsOf(due);
  for (const name of all) {
    const named = filed.has(name) ? run.steps[name]?.workspace : readyIn(f, stepNamed(f, name));
    const ask = treeAsked(f, name, due);
    const stands = yield* readyOn(f, run, name, named, now);
    if (!stands || (named !== undefined && ask !== undefined && !(yield* treeReady(f, name, named, ask)))) held.add(name);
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
 * place gave either no answer, where a duty the run needs failed, or while an install of its dependencies is at work, when the place is
 * asked for nothing. What came of the worktree and of its dependencies is written on the
 * run.
 * @param home The store's root.
 * @param f The pass's filing, whose run is written.
 * @param step The ready step.
 */
export const cutFor = Effect.fnUntraced(function* (home: string, f: Setting, step: StepSpec) {
  const at = workspaceAt(home, f.run, f.reads.steps, step);
  if (at !== undefined && (yield* installAtWork(f, at))) {
    heldByInstall(f.run, step.name, at);
    return undefined;
  }
  const made = yield* withinEffect('act', workspaceFor(home, f.run, f.reads.steps, step, yield* PlaceService));
  f.notes.push(...cutNotes(step.name, made));
  if (!('cut' in made)) {
    yield* failedFor(f.run, step.name, made);
    return undefined;
  }
  setupDone(f.run, 'worktree', step.name, made.cut.workspace);
  const { workspace } = made.cut;
  const inherited = Object.values(f.run.steps).some((record) => record.workspace === workspace);
  const tree = yield* treeFor(f, step.name, workspace, inherited ? 'filing' : 'cut');
  if (tree.state === 'waiting') {
    heldByInstall(f.run, step.name, workspace);
    return undefined;
  }
  const deps = tree.again?.deps ?? tree.deps;
  if (isRepositoryRun(f.run)) yield* depsRecorded(f.run, step.name, workspace, deps);
  if (heldBySetup(f.run, step.name) !== undefined) return undefined;
  const beside = yield* besideHeard(f, step, made.cut.workspace);
  return beside && { place: { ...made.cut, ...(deps ? { deps } : {}) }, beside };
});

/**
 * Where a command node runs, and what that workspace needs besides itself (`besideHeard`): where it ran before, for a try of one whose
 * record says it; else the workspace of the nearest step before it that stood in one of the run's (`homeOf`); else one cut for it as a
 * first session step's is (`cutFor`), off the run's base and never off the steps it waits on, none of which stood in any. Undefined,
 * and noted, where the place did not answer or what it is cut from is not ready. Never the repository's own checkout.
 * @param f The pass's filing, whose run is written where one is cut.
 * @param step The command node.
 * @param tried The record of the try behind it, for a try; absent for a node filed for the first time.
 */
export const commandPlaceFor = Effect.fnUntraced(function* (f: Setting, step: StepSpec, tried?: StepRecord) {
  const ran = tried?.workspace === undefined ? undefined : { workspace: tried.workspace, branch: tried.branch };
  const { workspace, branch } = ran ?? homeOf(f.run, f.reads.steps, step) ?? {};
  if (workspace === undefined) return yield* cutFor(f.home, f, { ...step, after: [] });
  const beside = yield* besideHeard(f, { name: step.name }, workspace);
  return beside && { place: { workspace, branch }, beside };
});
