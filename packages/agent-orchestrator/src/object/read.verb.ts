/**
 * One read of a run, shared by its object (`runObject`) and its sub-resources (the tries, a try, its closeout, what a
 * step was told): the views of its tasks over one look at the harnesses, each saying when it was filed, what the run is judged as off
 * them, its checks and its clock — each read once, and each step's current try and its tries judged off them alike.
 */
import { Effect } from 'effect';
import { timeline, type Timeline } from '../timeline/index.ts';
import { closeoutAsked, closeoutReader, exitVerdicts } from '../views/views.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { type Engine, EngineService } from '../runtime-client.ts';
import { realReleasesDir } from '../release/release.store.ts';
import { type RaiseReads, stepRaise } from '../retry/index.ts';
import { runNamespace } from '../run-list/index.ts';
import { mergeReads } from '../merge/merge.verb.ts';
import { sendBackOf } from '../merge/merge.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import { stepBlocker } from '../step-ways/step-ways.ts';
import type { AssessRead } from '../tick/assess.ts';
import { bare, type FolderRead, type Views, workflowsOf } from '../summary/reads.verb.ts';
import { stepSaid } from '../summary/judged.verb.ts';
import { type JudgedOrWhy, type Judgement, judgementsOf, sameJudgement } from '../summary/judgement.verb.ts';
import { informedJudgements, Informer, informerRead } from '../rest/informer.verb.ts';
import { setting } from '../config/config.store.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Run, StepStatus } from '../record/record.ts';
import type { BranchReader } from '../branches/branches.store.ts';
import type { StepSpec } from '../step/step.ts';
import { type CheckStderr, checksOf, decidingCheck, refusedStderr, severalChecks, type StepCheck } from '../resource/checks.verb.ts';
import { commandPrinted, type CommandPrintedRead } from '../command-node/command-node.verb.ts';
import { attemptsIn, closeoutIn, type StepTry, triesOf, unreadableIn } from '../resource/tries.verb.ts';

/**
 * What the package judges of `run` (`Judgement`): read through this process's informer, this run's stamp alone, where it keeps
 * one (`Informer`), served from what the tick's pass or an earlier request judged while every input it was judged on holds
 * (`informedJudgements`), and kept on a miss; judged on demand where it keeps none (`judgementsOf`), as an in-process read is. Where its
 * branches stand is read off `standing.json` (`standingSnapshot`), and the reader it was read through is given beside the judgement
 * (`git`), so a read beside it asks the same reading.
 */
const judgedOn = Effect.fnUntraced(function* (e: Engine, home: string, run: Run) {
  const git = standingReader(yield* standingSnapshot());
  const informer = yield* Informer;
  const read = informer ? yield* informerRead(e, informer, yield* setting('verifyRest'), git, sameJudgement, [run.id]) : undefined;
  const judged = read ? yield* informedJudgements(e, home, [run], read, git) : yield* judgementsOf(e, home, [run], git);
  const one = judged.runs.get(run.id);
  return { one: one ?? (yield* Effect.die(new Error(`Run ${run.id} was handed to its judgement and not judged.`))), git };
});

/** What `stepsReading` read once of a run: its steps judged, their checks, and none of the clock. */
export type StepsReading = Judgement & {
  readonly e: Engine;
  readonly home: string;
  /** The workflow folder as it loads now, or why it does not (`workflowsOf`). */
  readonly folder: FolderRead;
  /** The steps a page shows the workflow of: the frozen steps, else the folder; null where neither reads. */
  readonly source: readonly StepSpec[] | null;
  readonly checks: ReadonlyMap<string, readonly StepCheck[]>;
  readonly stderr: CheckStderr;
  /** What each ended command try printed last, by its task (`commandPrinted`): empty where the read is a list's. */
  readonly printed: CommandPrintedRead;
  /** The store's real releases folder, which a step's attempt is placed under to say the release it ran on (`realReleasesDir`). */
  readonly releases: string;
  /**
   * The branch reader the run was judged through (`standingReader`, off `standing.json`): what a read beside the judgement — the cap's
   * parents, the collisions, the branches a decision shows — asks, so it reads no other reading than the judgement did.
   */
  readonly git: BranchReader;
};

/** What `stepReading` read once of a run for one of its steps: the run judged, and the steps a page shows the workflow of. */
type StepReading = Judgement & Pick<StepsReading, 'e' | 'home' | 'source'>;

/** What a step's tries are read off (`triesIn`): the run judged, and the streams of that step's checks and command, or of every step's. */
type TriesReading = StepReading & Pick<StepsReading, 'checks' | 'stderr' | 'printed' | 'releases'>;

/** What `runReading` read once of a run: its steps (`StepsReading`), and its timeline off their views. */
export type RunReading = StepsReading & { readonly clock: Timeline };

/**
 * The run's steps read once (`StepsReading`): its judgement (`judgedOn`), the informer's where it serves one, else judged off the views of
 * its tasks over one look at the harnesses; or, when its steps do not read or a task it reads does not, why it is not judged,
 * in the words the list says it with (`{ unjudged }`). The folder, whose words a page shows, is read now, and a refused check's streams
 * through the engine's `output`, which observes nothing, on each read. No feed is read. One step alone is read by `stepReading`.
 */
export const stepsReading = Effect.fnUntraced(function* (run: Run) {
  const e = yield* EngineService;
  const home = yield* StoreRoot;
  const folder = yield* workflowsOf(run, home);
  const { one, git } = yield* judgedOn(e, home, run);
  const printed =
    'unjudged' in one ? undefined : yield* Effect.promise(() => commandPrinted(e, run, one.judgement.steps, one.judgement.views));
  return yield* stepsReadingOf(e, home, run, one, folder, git, printed);
});

/**
 * What the remedies of each step's current try are offered for: the run and its namespace, whether the step waits on a person by the run's
 * one reading, and, for one that does alone, whether another try of it must raise its cap (`stepRaise`) and the loop its work can be sent
 * back to (`sendBackOf`).
 */
const offeredFor =
  (run: Run, { steps, views, judged }: Judgement) =>
  (step: StepSpec) => {
    const waitsOnPerson = judged.waitingOnYou.includes(step.name) || tornDownOnCheck(run, judged.assessed.stepWords.get(step.name));
    const raise = waitsOnPerson ? stepRaise(step, run, steps, raiseReads(run, views, steps), judged.spendOf) : null;
    return {
      runId: run.id,
      namespace: runNamespace(run.factory),
      current: true,
      waitsOnPerson,
      pastCap: raise?.by === 'retry',
      loop: waitsOnPerson ? loopSentBack(judged.read, step) : null,
    };
  };

/**
 * Whether a step of a run torn down with its files kept stands on a check that did not pass: nobody is named as waited on there, and a
 * person's try still cuts its worktree again, as it does for a step that stops for itself (`stepStop`).
 */
const tornDownOnCheck = (run: Run, stood: { readonly own: StepStatus } | undefined) =>
  !run.cancelledAt && run.pruned !== undefined && !run.pruned.artifacts && stood !== undefined && stepMeaningOf(stood.own).checkFailed;

/** The loop a failed step's work can be sent back to (`sendBackOf`), or null. */
const loopSentBack = ({ steps, run, phaseOf, signedOff, asked, spendOf, verdictOf, roundAsks }: AssessRead, step: StepSpec) =>
  sendBackOf(steps, run, step, mergeReads(steps, run, phaseOf, signedOff, asked, spendOf, verdictOf), roundAsks);

/**
 * What stops the step `name` for itself, with its ways out (`stepBlocker`), or undefined where nothing of its own does.
 * @param at The run judged.
 * @param name The step's name.
 */
export const stepStop = (at: Judgement, name: string) => {
  const { run, steps, judged } = at;
  const step = steps.find((s) => s.name === name);
  const stood = judged.assessed.stepWords.get(name);
  if (step === undefined || stood === undefined) return undefined;
  const loop = stepMeaningOf(stood.own).sessionFailed ? loopSentBack(judged.read, step) : null;
  return stepBlocker(step, stood, judged.read, { namespace: runNamespace(run.factory), loop });
};

/**
 * The run's steps read once (`StepsReading`) off its judgement in hand (`one`, or why it is not judged) and its `folder` as it loads now,
 * as `stepsReading` reads them: what the RunList builds each run of its page from, having judged the page in one batch.
 */
export const stepsReadingOf = Effect.fnUntraced(function* (
  e: Engine,
  home: string,
  run: Run,
  one: JudgedOrWhy,
  folder: FolderRead,
  git: BranchReader,
  printed: CommandPrintedRead = new Map(),
) {
  if ('unjudged' in one) return { unjudged: one.unjudged, saidBy: one.saidBy, steps: one.steps };
  const { judgement } = one;
  const { stderr, checks } = yield* checksRead(e, run, judgement);
  const source = run.stepsFiles !== undefined || folder.steps !== null ? judgement.steps : null;
  const at: StepsReading = { ...judgement, run, e, home, folder, source, checks, stderr, printed, releases: realReleasesDir(home), git };
  return at;
});

/**
 * The checks of the judged run's steps, each that did not pass with its ways out (`offeredFor`), and what each refused one printed,
 * through the engine's `output`.
 * @param e The engine the streams are read through.
 * @param run The run's record.
 * @param judgement The run judged, whose steps and views the checks are read by.
 * @param name The one step whose checks are read, every step's where none is given.
 */
const checksRead = Effect.fnUntraced(function* (e: Engine, run: Run, judgement: Judgement, name?: string) {
  const { steps, views, judged } = judgement;
  const own = name === undefined ? steps : steps.filter((s) => s.name === name);
  const stderr = yield* Effect.promise(() => refusedStderr(e, run, views, name === undefined ? undefined : [name]));
  const checks = yield* Effect.promise(() => checksOf(e, run, own, views, stderr, judged.awaited, offeredFor(run, judgement)));
  return { stderr, checks };
});

/**
 * The run read once for one of its steps (`StepReading`): its judgement (`judgedOn`), the informer's where it serves one; or why it is
 * not judged (`{ unjudged }`). The workflow folder is read only for a run that froze no steps, whose steps are the folder's; no stream is
 * read (`triesReading` reads the step's), so once the run's judgement is held, one step's read does not grow with the store, the
 * factory's library or the run's other steps.
 * @param run The run's record.
 */
export const stepReading = Effect.fnUntraced(function* (run: Run) {
  const e = yield* EngineService;
  const home = yield* StoreRoot;
  const { one } = yield* judgedOn(e, home, run);
  if ('unjudged' in one) return { unjudged: one.unjudged };
  const { judgement } = one;
  const shown = run.stepsFiles !== undefined || (yield* workflowsOf(run, home)).steps !== null;
  const at: StepReading = { ...judgement, run, e, home, source: shown ? judgement.steps : null };
  return at;
});

/**
 * What the tries of the step `name` are read off (`TriesReading`): the run as `stepReading` read it, with the streams of that step's own
 * checks and command, and no other step's.
 * @param at The run read once for one of its steps.
 * @param name The step's name.
 */
export const triesReading = Effect.fnUntraced(function* (at: StepReading, name: string) {
  const { e, run, steps, views, home } = at;
  const own = steps.filter((s) => s.name === name);
  const printed = yield* Effect.promise(() => commandPrinted(e, run, own, views));
  const read: TriesReading = { ...at, ...(yield* checksRead(e, run, at, name)), printed, releases: realReleasesDir(home) };
  return read;
});

/**
 * Whether a read of `at` failed where it would read again: a refused check's stream the engine did not give (`unreadable`). What is built
 * on such a read is served once and never kept, since the run's inputs may not move until it reads.
 */
export const readFailed = ({ checks, stderr }: StepsReading) =>
  [...stderr.values()].some((said) => typeof said === 'string') ||
  [...checks.values()].some((list) => list.some((check) => check.refused?.unreadable != null));

/**
 * The run read once (`RunReading`): its steps (`stepsReading`), then its timeline off their views; or why it is not judged
 * (`{ unjudged }`).
 */
export const runReading = Effect.fnUntraced(function* (run: Run) {
  const steps = yield* stepsReading(run);
  if ('unjudged' in steps) return steps;
  return runReadingOf(steps);
});

/**
 * The run read once (`RunReading`) off its steps read (`StepsReading`): its timeline off the judgement's views, which hold every try's
 * task and check (`viewsFor`), each saying when it was filed.
 * @param steps The run's steps read once, judged.
 */
export const runReadingOf = (steps: StepsReading) => ({
  ...steps,
  clock: timeline(steps.run, steps.views, steps.steps),
});

/**
 * What a step's raise and status word are read from, off the views already read (`RaiseReads`), as `nemia decide` reads them: the
 * closeouts with the run's `steps`, so a script condition's answer is read as its closeout.
 * @param run The run's record.
 * @param views The views of the run's tasks, already read.
 * @param steps The run's steps, whose closeouts are read with them.
 */
export const raiseReads = (run: Run, views: Views, steps: readonly StepSpec[]) =>
  ({
    phaseOf: (taskId) => phaseOfView(views.get(taskId)),
    closeoutOf: closeoutReader(views, run, steps),
    askedCloseout: closeoutAsked(views),
    verdictOf: exitVerdicts(views, run, steps),
  }) satisfies RaiseReads;

/**
 * The step `name`'s current try as judged: its codes and word, its check, its closeout or why it does not read, and its attempts.
 * @param home The store's root.
 * @param name The step's name.
 */
export const currentOf = (home: string, { run, source, steps, views, judged, checks, printed, releases }: TriesReading, name: string) => {
  const taskId = run.steps[name]?.taskId ?? null;
  const step = source?.find((s) => s.name === name);
  return {
    ...stepSaid(judged, name),
    check: decidingCheck(checks.get(name) ?? []),
    ...severalChecks(checks.get(name) ?? []),
    closeout: closeoutIn(home, run, name, step ?? bare(name), taskId, views, steps, printed),
    unreadable: unreadableIn(taskId, views),
    attempts: attemptsIn(taskId, views, releases),
  };
};

/**
 * The step `name`'s tries, earliest first, the current one last (`triesOf`), with its current try as judged (`currentOf`).
 * @param home The store's root.
 * @param at The run read once and judged, with that step's streams at least.
 * @param name The step's name.
 * @param current The step's current try as judged, `currentOf`'s where none is given.
 */
export const triesIn = (home: string, at: TriesReading, name: string, current = currentOf(home, at, name)) =>
  triesOf(
    home,
    at.run,
    name,
    at.steps,
    at.views,
    current,
    at.judged.answers,
    at.stderr,
    at.printed,
    at.releases,
  ) satisfies StepTry[] as StepTry[];
