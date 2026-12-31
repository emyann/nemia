/**
 * A run's judgement (`Judgement`): the views of its tasks, its steps, and what the package judges of it off them (`judge`), with the
 * branches git was asked about for it — the one reading the runs list's row (`summaryOf`), the run's object and its sub-resources
 * (`stepsReading`) are each built from, so the list and the object say a run alike (Q18). Judged for many runs off one listing of their
 * tasks (`judgementsOf`), and read through the informer (`informedJudgements` in rest/informer.verb.ts) where a process keeps one, so the
 * tick's pass judges a run once and the requests answer from that. A verb: it reads the engine's journals through the client, the
 * store's workflow folders and where branches stand as its `git` gives them.
 */
import { StoreRoot } from '../config/root.store.ts';
import { isDeepStrictEqual } from 'node:util';
import { holdOf } from '../wait-point/wait-point.ts';
import { Clock, Effect } from 'effect';
import { dutyLateMs } from '../duty/duty.verb.ts';
import type { Engine } from '../runtime-client.ts';
import type { BranchReader } from '../branches/branches.store.ts';
import { doneWith } from '../views/views-words.ts';
import { runOver } from '../run-ending/run-ending.ts';
import { runTasks, type Run } from '../record/record.ts';
import { judgedTasks } from '../workspace/index.ts';
import type { StepSpec } from '../step/step.ts';
import { namesPrograms, programsStanding } from '../program/program.verb.ts';
import type { ProgramStanding } from '../program/index.ts';
import {
  judgedSteps,
  stepsJudged,
  judgedUnlessUnreadable,
  seenBy,
  stepNames,
  type TaskView,
  type Unreadable,
  type Views,
  viewsFor,
  viewsOf,
  workflowsOf,
} from './reads.verb.ts';
import { type GitAsked, judge, standingsOf } from './judged.verb.ts';
import { unjudgedWord, type Parents } from '../views/views.verb.ts';
import type { SecretsStanding } from '../secret/index.ts';
import { mayAwaitSecret, secretsStanding } from '../secret/standing.verb.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';

/**
 * What stands in place of a task's brief in the views a run is judged on. Every reader of a judgement tells only whether a task was filed
 * by its brief; the one that prints it (`stepTold`) reads the task from the engine. A judgement view's brief is never text.
 */
export const BRIEF_LEFT_OUT = '(brief left out of the judgement: read the task from the engine)';

/**
 * The views `run` is judged on: those of its own tasks, of the installs that keep a step of it from being filed (`judgedTasks`) and of
 * the tasks of the runs it waits on or is held until, each with its brief left out (`BRIEF_LEFT_OUT`), so a kept judgement holds none of
 * the listing's other views nor any brief.
 * @param run The run judged.
 * @param tasksOf The tasks of each run the listing read, by run id.
 * @param views The listing's views of every task it read.
 */
const judgedViews = (run: Run, tasksOf: ReadonlyMap<string, readonly string[]>, views: Views) => {
  const ids = [
    ...judgedTasks(run),
    ...[...(run.after ?? []), ...(run.cancelledAt ? [] : (holdOf(run)?.until ?? []))].flatMap((id) => tasksOf.get(id) ?? []),
  ];
  const out = new Map<string, TaskView>();
  for (const id of ids) {
    const view = views.get(id);
    if (view) out.set(id, view.state.brief ? { ...view, state: { ...view.state, brief: BRIEF_LEFT_OUT } } : view);
  }
  return out satisfies Views;
};

/** What the run is judged as (`judge`), when it is. */
type JudgedRun = Extract<Effect.Success<ReturnType<typeof judge>>, object>;

/**
 * A run judged: the run as it was read, its steps by name in the order the run started with them (`stepNames`), the steps it is judged by
 * (`judgedSteps`), the views of its tasks — and of the runs it waits on, and of no other run's — it was judged off, each with its brief
 * left out (`BRIEF_LEFT_OUT`), the judgement, and what the informer keeps it against besides: the branches git was asked about for it
 * (`GitAsked`), and where the programs of its factory stood, undefined where what is said of it names none (`namesPrograms`).
 */
export type Judgement = {
  readonly run: Run;
  readonly names: readonly string[];
  readonly steps: readonly StepSpec[];
  readonly views: Views;
  readonly judged: JudgedRun;
  readonly asked: GitAsked;
  readonly programs: readonly ProgramStanding[] | undefined;
  /** Where its factory's Secrets stood, undefined for a run that may wait on none (`mayAwaitSecret`). */
  readonly secrets: SecretsStanding | undefined;
};

/** A step of a run left unjudged: its word off the views that did read (`unjudgedWord`), and its branch, null where it has none. */
export type UnjudgedStep = { readonly name: string; readonly message: string; readonly branch: string | null };

/**
 * A run judged (`judgement`), or why it is not, in the words the list says it with (`unjudged`) and in a reader's own (`saidBy`), with
 * each step's word off its record (`steps`).
 */
export type JudgedOrWhy = { judgement: Judgement } | { unjudged: string; saidBy: (by: string) => string; steps: readonly UnjudgedStep[] };

/** What `judgementsOf` read: each run's judgement or why it has none, and the views and unreadable journals of the one listing. */
export type Judgements = { readonly runs: ReadonlyMap<string, JudgedOrWhy>; readonly views: Views; readonly unreadable: Unreadable };

/** Each of `names` of `run` as a run left unjudged words it (`unjudgedWord`), off the views that did read, with its branch. */
const unjudgedSteps = (run: Run, names: readonly string[], views: Views, unreadable: Unreadable) => {
  const wordOf = unjudgedWord(views, unreadable);
  return names.map((name) => ({ name, message: wordOf(run.steps[name]), branch: run.steps[name]?.branch ?? null }));
};

/**
 * What a run is judged on, read once for one or many: the views of the tasks (`viewsFor`), the tasks of each run they cover, and the
 * journals that did not read.
 */
type Listed = { readonly views: Views; readonly tasksOf: ReadonlyMap<string, readonly string[]>; readonly unreadable: Unreadable };

/**
 * What the runs of one listing are judged on beside their tasks, each read once for the first that needs it: the programs' standing
 * (`namesPrograms`, `programsStanding`), and by factory where its Secrets stand (`mayAwaitSecret`, `secretsStanding`).
 */
export type StandingsHeld = { current?: ReadonlyMap<string, readonly ProgramStanding[]>; secrets?: Map<string, SecretsStanding> };

/** Where the Secrets of the factory of `run` stand, read once into `held`; undefined where none of `steps` may wait on one. */
const secretsOf = Effect.fnUntraced(function* (home: string, run: Run, steps: readonly StepSpec[], held: StandingsHeld) {
  if (!mayAwaitSecret(steps)) return undefined;
  const factory = run.factory ?? DEFAULT_NAMESPACE;
  const known = held.secrets?.get(factory);
  if (known !== undefined) return known;
  const read = yield* Effect.provideService(secretsStanding(factory), StoreRoot, home);
  (held.secrets ??= new Map()).set(factory, read);
  return read;
});

/** One run judged off `listed`, or why it is not (`JudgedOrWhy`): what `judgementsOf` does for each run and `judgementOfRead` for one. */
const judgedOne = Effect.fnUntraced(function* (
  e: Engine,
  home: string,
  run: Run,
  { views: listed, tasksOf, unreadable }: Listed,
  git: BranchReader,
  programs: StandingsHeld,
  store?: () => readonly Run[],
  parents?: Parents,
) {
  const folder = run.stepsFiles === undefined ? (yield* workflowsOf(run, home)).steps : null;
  const held = yield* stepsJudged(run, folder);
  const names = stepNames(run, held);
  const waits = namesPrograms(run, judgedSteps(run, held), { now: yield* Clock.currentTimeMillis, lateMs: yield* dutyLateMs });
  if (waits && programs.current === undefined) programs.current = yield* programsStanding(e, home);
  const standing = waits ? (programs.current?.get(run.factory ?? 'default') ?? []) : undefined;
  const secrets = yield* secretsOf(home, run, judgedSteps(run, held), programs);
  const asked: GitAsked = { branches: [], failed: false };
  const views = judgedViews(run, tasksOf, listed);
  const reader = seenBy(e, views);
  const one = yield* judgedUnlessUnreadable(run, unreadable, () =>
    judge(run, names, held, views, {
      reader,
      git,
      standings: (status, steps) => standingsOf(run, steps, status, git, asked),
      programs: standing,
      secrets,
      ...(store ? { store } : {}),
      ...(parents ? { parents } : {}),
    }),
  );
  return 'judged' in one
    ? ({
        judgement: { run, names, steps: judgedSteps(run, held), views, judged: one.judged, asked, programs: standing, secrets },
      } satisfies JudgedOrWhy)
    : ({ unjudged: one.unreadable, saidBy: one.saidBy, steps: unjudgedSteps(run, names, views, unreadable) } satisfies JudgedOrWhy);
});

/**
 * `runs` judged, off one listing of their tasks and of the runs they wait on, found among `store` (`viewsFor`), through a reader that
 * answers each task off it (`seenBy`), where their branches stand as `git` gives them: each with the branches it asked git about. A run
 * whose steps do not read or a task of which does not read is not judged, and says why (`judgedUnlessUnreadable`). The folder
 * is read only for a run that froze no steps: one that froze its own is judged by them (`judgedSteps`, `stepNames`), never the folder.
 * Each run judged gives the event loop up (`Effect.yieldNow`): a list judges every run cold, and a pass every moving one, synchronously.
 */
export const judgementsOf = Effect.fn('judgementsOf')(function* (
  e: Engine,
  home: string,
  runs: readonly Run[],
  git: BranchReader,
  store?: () => readonly Run[],
  parents?: Parents,
) {
  const listed = yield* viewsFor(e, runs, store, parents);
  const out = new Map<string, JudgedOrWhy>();
  const programs: StandingsHeld = {};
  for (const run of runs) {
    out.set(run.id, yield* judgedOne(e, home, run, listed, git, programs, store, parents));
    yield* Effect.yieldNow;
  }
  return { runs: out, views: listed.views, unreadable: listed.unreadable } satisfies Judgements;
});

/**
 * `run` judged off the views a tick's pass read of its tasks (`RunRead`), where they are every task it has — a run's tries and checks
 * (`judgedTasks`) — and it waits on no run and is held until none, whose tasks the pass did not read: the same judgement `judgementsOf`
 * makes (`judgedOne`) without listing the tasks again. Undefined where the pass's views fall short of that, so the caller judges it
 * off a listing as it always did.
 * @param e The engine, which a task the views lack is viewed through.
 * @param home The store's root folder.
 * @param run The run, as the pass listed it.
 * @param read The views the pass read of the run's tasks.
 * @param git Where the run's branches stand.
 * @param store The runs of the store, which a gate's wait on another run is read among.
 * @param programs The programs' standing as the pass's judgements share it, read once for all of them.
 */
export const judgementOfRead = Effect.fn('judgementOfRead')(function* (
  e: Engine,
  home: string,
  run: Run,
  read: { readonly views: ReadonlyMap<string, TaskView> },
  git: BranchReader,
  store?: () => readonly Run[],
  programs: StandingsHeld = {},
) {
  if (run.after?.length || (holdOf(run) && !run.cancelledAt)) return undefined;
  if (!judgedTasks(run).every((id) => read.views.has(id))) return undefined;
  const listed: Listed = { views: read.views, tasksOf: new Map(), unreadable: new Map() };
  const one = yield* judgedOne(e, home, run, listed, git, programs, store);
  return one.judgement !== undefined && waitsAtGate(one.judgement.judged) ? undefined : one;
});

/** Whether a step at its gate asks a wait still open, so what the run says moves with work of others' no write of its own tells. */
const waitsAtGate = (judged: Judgement['judged']) => [...judged.asking.values()].some((gate) => gate.waits > 0);

/**
 * Whether a judgement may be kept across passes: a run at rest, which nothing but a person, git or the engine's journals can move. Its
 * status not `running` or the run pruned, nothing of it moving, waited on or held, every task it has filed settled, the workflow it is
 * judged by frozen on its record — a folder on disk is watched by nothing — and git's every answer given. The tick's own test (`atRest`
 * in rest.ts) reads what a pass would file; this reads what the run is judged as.
 */
export const restingOf = Effect.fnUntraced(function* (e: Engine, { run, judged, asked, views }: Judgement) {
  if (
    run.stepsFiles === undefined ||
    holdOf(run) ||
    asked.failed ||
    judged.moving ||
    judged.waiting ||
    judged.holding ||
    judged.joining ||
    waitsAtGate(judged)
  )
    return false;
  if (!run.pruned && judged.status === 'running') return false;
  return [...(yield* viewsOf(run, seenBy(e, views))).values()].every((view) => doneWith(view, runOver(judged.status)));
});

/**
 * What two judgements of a run are compared by under `WF_VERIFY_REST`: everything but the functions the judgement carries — its spend
 * reader, and the read it was made on, whose views and standings are compared already, through `views` and what was decided on them.
 */
const comparable = ({ run, names, steps, views, judged, asked }: Judgement) => {
  const { spendOf: _, read: __, ...said } = judged;
  return { run: JSON.stringify(run), names, steps, views: runTasks(run).map((id) => views.get(id)), said, asked };
};

/**
 * Whether a judgement from memory and one made afresh say the same of the run.
 * @param kept The judgement kept in memory.
 * @param fresh The judgement made afresh.
 */
export const sameJudgement = (kept: Judgement, fresh: Judgement) => isDeepStrictEqual(comparable(kept), comparable(fresh));
