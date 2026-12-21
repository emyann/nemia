/**
 * Each run's summary, as the board's list gives it (`RunSummary`): its record, its steps judged in `nemia get runs`'s words (`judge`),
 * its graph, what it cost and how long it has been at work; a run whose task's journal does not read answered off its record alone
 * (`unjudged`). A run is judged once (`Judgement`) and read through the informer (`informerRead`), which the daemon's pass fills: a run
 * at rest is answered from it while nothing it was judged on has moved, a moving one within the pass that judged it, so a poll reads the
 * journals of the runs still moving and of none other. A verb: it reads the store, the engine's journals and feed through the
 * client, and where branches stand off `standing.json` (`standingSnapshot`).
 */
import path from 'node:path';
import { holdOf } from '../wait-point/wait-point.ts';
import { Effect } from 'effect';
import type { StepSpec } from '../step/step.ts';
import type { Engine } from '../runtime-client.ts';
import { runStartedAt } from '../timeline/index.ts';
import { UNREADABLE, unjudgedWord, type UnjudgedWord } from '../views/views.verb.ts';
import { isRepositoryRun, placeOf, prunedWords, type Run } from '../record/record.ts';
import { RunDoor } from '../runs/runs.store.ts';
import type { Selectors } from '../watch/selector.ts';
import { runLabelMap, selectedRuns } from '../labels/labels.ts';
import { prunedKept } from '../forget/prune/prune.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { informedSummaries, type InformerMemo, informerRead } from '../rest/informer.verb.ts';
import { type Judgements, judgementsOf, sameJudgement } from './judgement.verb.ts';
import { runGraph } from './graph.ts';
import { type RunSummary, summaryOf, unjudgedFields } from './run-summary.verb.ts';
import type { CardRun } from '../inbox/index.ts';
import { codedStep, ENGINE_REASON, type AnswerVia, type RunPhase, type StepPhase, type StepReason, type WaitOn } from '../feed/index.ts';
import { RUN_PHASE_IN_PLAY } from '../phase/phase.ts';
import { judgedSteps, stepNames, stepsJudged, tryOf, type Unreadable, type Views, workflowsOf } from './reads.verb.ts';

/** The agent each step of a run is given, by its name, off the workflow it is judged by (`judgedSteps`); null for a step given none. */
function agentsOf(run: Run, held: readonly StepSpec[] | null) {
  const steps = judgedSteps(run, held);
  return ((name) => steps.find((step) => step.name === name)?.agent?.name ?? null) satisfies (name: string) => string | null;
}

/**
 * A step's codes on a run left unjudged, off its word (`unjudgedWord`): `failed` with `Unknown` for the step a task of which does not read
 * (`unreadable`), which nothing judges; any other the engine's word for its task (`ENGINE_REASON`), `pending` for none filed.
 */
function unjudgedCodes(word: UnjudgedWord) {
  if (word === UNREADABLE)
    return { phase: 'failed', reason: 'Unknown', on: null, via: null } satisfies {
      phase: StepPhase;
      reason: StepReason;
      on: WaitOn | null;
      via: AnswerVia | null;
    };
  const { phase, reason, on, via } = codedStep(ENGINE_REASON[word]);
  return { phase, reason, on: on ?? null, via: via ?? null } satisfies {
    phase: StepPhase;
    reason: StepReason;
    on: WaitOn | null;
    via: AnswerVia | null;
  };
}

/**
 * A run a task of which does not read, or whose steps do not read (an unfrozen folder, or the steps it froze), answered off its record:
 * what it asked, where, its steps and their graph, and each step's word off the views that did read — `unreadable` for a step any task
 * of which does not, its check's or an earlier try's among them (`unjudgedWord`) — with `said` as `unreadable`. Nothing judged: the tick
 * does not advance it either, and counts it in flight, so it is `running` and moving until the journal, or the steps, read again.
 */
const unjudged = Effect.fnUntraced(function* (run: Run, views: Views, unreadable: Unreadable, said: string, home: string) {
  const folder = (yield* workflowsOf(run, home)).steps;
  const held = yield* stepsJudged(run, folder);
  const names = stepNames(run, held);
  const wordOf = unjudgedWord(views, unreadable);
  const agentOf = agentsOf(run, held);
  return {
    id: run.id,
    repo: run.repo ?? null,
    factory: run.factory ?? null,
    place: placeOf(run),
    work: isRepositoryRun(run) ? null : run.workspace,
    brief: run.brief,
    workflowDir: run.workflowDir,
    labels: runLabelMap(run),
    try: tryOf(run, home),
    createdAt: run.createdAt,
    cancelledAt: run.cancelledAt ?? null,
    pruned: run.pruned ? { said: `${prunedWords(run.pruned)}; ${prunedKept(run.pruned)}` } : null,
    after: [...(run.after ?? [])],
    context: [...(run.context ?? [])],
    ...unjudgedFields(),
    holdUntil: run.cancelledAt ? [] : [...(holdOf(run)?.until ?? [])],
    steps: names.map((name) => ({
      name,
      taskId: run.steps[name]?.taskId ?? null,
      branch: run.steps[name]?.branch ?? null,
      ...unjudgedCodes(wordOf(run.steps[name])),
      message: wordOf(run.steps[name]),
      verdict: null,
      note: null,
      roundDue: false,
      agent: agentOf(name),
      since: null,
      needs: null,
      waitingFor: null,
      approve: null,
      denied: null,
      sessionUnread: null,
      queuedFor: null,
    })),
    graph: runGraph(judgedSteps(run, held), names),
    waitingOnYou: [],
    waitingOnYouWords: [],
    unreadable: said,
  } satisfies Omit<RunSummary, 'startedAt'>;
});

/** Each of `runs` summarized off what was judged of it, or off its record where it was not judged (`unjudged`). */
const summariesOf = Effect.fnUntraced(function* (runs: readonly Run[], judged: Judgements, home: string) {
  const out = new Map<string, Omit<RunSummary, 'startedAt'>>();
  for (const run of runs) {
    const one = judged.runs.get(run.id);
    if (one === undefined) continue;
    out.set(
      run.id,
      'judgement' in one ? summaryOf(one.judgement, home) : yield* unjudged(run, judged.views, judged.unreadable, one.unjudged, home),
    );
  }
  return out;
});

/**
 * Runs judged now, as the list judges them and never from the informer: for a write that must know whether one still moves (a try
 * started from an agent's page).
 * @param e The engine the tasks are read through.
 * @param home The store's root folder.
 * @param some The runs to judge.
 * @param store The runs they wait on are found among, where the caller holds them; the store's list where none.
 */
export const judgedNow = Effect.fn('judgedNow')(function* (e: Engine, home: string, some: readonly Run[], store?: () => readonly Run[]) {
  const git = standingReader(yield* standingSnapshot());
  const summaries = yield* summariesOf(some, yield* judgementsOf(e, home, some, git, store), home);
  return some.flatMap((run) => {
    const summary = summaries.get(run.id);
    return summary ? [summary] : [];
  });
});

/**
 * How the list reads: `home`, the store a person's files are read from; `memo`, the informer it answers from and keeps in (a fresh one
 * for a caller that keeps none, which judges every run); `verify`, whether each answer from memory is judged afresh too
 * (`WF_VERIFY_REST`); and `selectors`, the runs it lists, those whose whole map one of them takes (`selectedRuns`), every run where none
 * is given.
 */
export type SummaryHow = {
  home: string;
  memo: InformerMemo;
  verify: boolean;
  selectors?: Selectors;
};

/**
 * The store listed through the informer `memo`, as the list and the inbox read it: where branches stand, the informer's read, and every
 * run (the Run door hands back a run whose row stamps as it did, its record not read). Every listed run stays in the informer, and
 * no other.
 */
const listedThrough = Effect.fnUntraced(function* (e: Engine, memo: InformerMemo, verify: boolean) {
  const git = standingReader(yield* standingSnapshot());
  const read = yield* informerRead(e, memo, verify, git, sameJudgement);
  const all = yield* (yield* RunDoor).runs.list();
  read.only(all.map((run) => run.id));
  return { git, read, all };
});

/**
 * Every run's summary, in the store's order, as the board's list answers it: through `e`, each run's judgement read through the informer
 * `how.memo` (`informedJudgements`) — the one the daemon's pass fills and the run's object reads — and summarized off it (`summaryOf`),
 * verified as `how.verify` says, each run's start off the views of its judgement (`runStartedAt`). Dies where a verified answer differs
 * from the informer's (`answered`).
 *
 * The store is listed through the Run door, which hands back a run whose row stamps as it did, its record not read, so a warm read costs
 * the stamp walk and the records of the runs still moving alone. A verified read reads every record afresh.
 */
export const runsSummarized = Effect.fn('runsSummarized')(function* (e: Engine, { home, memo, verify, selectors }: SummaryHow) {
  const { git, read, all } = yield* listedThrough(e, memo, verify);
  const runs = selectedRuns(all, selectors);
  const judged = yield* informedSummaries(e, home, runs, read, git, () => all);
  return yield* Effect.forEach(runs, (run) =>
    Effect.gen(function* () {
      const one = judged.runs.get(run.id);
      if (one === undefined) return [] satisfies RunSummary[];
      if ('summary' in one) return [one.summary] satisfies RunSummary[];
      const summary = yield* unjudged(run, judged.views, judged.unreadable, one.unjudged, home);
      return [{ ...summary, startedAt: runStartedAt(run, NO_VIEWS) }] satisfies RunSummary[];
    }),
  ).pipe(Effect.map((rows) => rows.flat()));
});

/** The views of a run left unjudged: none, so its start is its `createdAt` once it has started (`runStartedAt`). */
const NO_VIEWS: Views = new Map();

/**
 * The runs of `all` that belong to some card's work: those started from a card (`from.inbox`), and each run a workflow node of one of
 * them started that carries no card of its own (`startedBy`), and so on.
 * @param all Every run the store lists, or the rows the status memory holds of them.
 */
export const cardWorkRuns = <R extends { readonly id: string; readonly from?: unknown; readonly startedBy?: { readonly run: string } }>(
  all: readonly R[],
) => {
  const inWork = new Set(all.filter((run) => run.from !== undefined).map((run) => run.id));
  for (let grew = true; grew;) {
    grew = false;
    for (const run of all)
      if (!inWork.has(run.id) && run.from === undefined && run.startedBy !== undefined && inWork.has(run.startedBy.run)) {
        inWork.add(run.id);
        grew = true;
      }
  }
  return all.filter((run) => inWork.has(run.id));
};

/**
 * Each run of a card's work (`cardWork`): those started from it (`from.inbox`) and those its workflow nodes started, with its phase as
 * the list judges it now, read through the informer `how.memo` as `runsSummarized` reads it. It lists every run whole, so it is the read
 * of a write that must judge now (resend), never of the cards list, which reads the status memory (`cardRunsObserved`). A run that could
 * not be judged reads `running`, as the list counts it (`unjudgedFields`).
 */
export const cardRuns = Effect.fn('cardRuns')(function* (e: Engine, { home, memo, verify }: SummaryHow) {
  const { git, read, all } = yield* listedThrough(e, memo, verify);
  const fromCards = cardWorkRuns(all);
  const judged = yield* informedSummaries(e, home, fromCards, read, git, () => all);
  return fromCards.flatMap((run) => {
    const one = judged.runs.get(run.id);
    if (one === undefined) return [] satisfies CardRun[];
    const phase = 'summary' in one ? one.summary.phase : unjudgedFields().phase;
    return [
      {
        id: run.id,
        ...(run.from === undefined ? {} : { from: run.from }),
        ...(run.startedBy === undefined ? {} : { startedBy: run.startedBy }),
        createdAt: run.createdAt,
        phase,
      },
    ] satisfies CardRun[];
  });
});

/**
 * One run's phase as the list judges it, through the informer `how.memo` as `cardRuns` reads a card's runs: undefined where the run is not
 * listed. A run that could not be judged reads `running` (`unjudgedFields`).
 * @param e The engine.
 * @param how The store's root, the informer and whether its answers are verified.
 * @param id The run's id.
 */
export const runPhaseOf = Effect.fn('runPhaseOf')(function* (e: Engine, { home, memo, verify }: SummaryHow, id: string) {
  const { git, read, all } = yield* listedThrough(e, memo, verify);
  const one = all.filter((run) => run.id === id);
  const judged = yield* informedSummaries(e, home, one, read, git, () => all);
  const found = judged.runs.get(id);
  return found === undefined ? undefined : 'summary' in found ? found.summary.phase : unjudgedFields().phase;
});

/**
 * The id of each run of the factory `factory` still in play whose repository is `repo`, judged through the informer `how.memo` as the
 * cards' runs are (`cardRuns`): the runs a volume's removal, or its turning read-only, would leave on a repository their factory no
 * longer works on. A run that could not be judged reads `running`, in play (`unjudgedFields`); one the informer keeps none of is not read.
 * @param e The engine.
 * @param how The store's root, the informer and whether its answers are verified.
 * @param factory The factory's name.
 * @param repo The repository, by its whole path.
 */
export const runsWorkingOn = Effect.fn('runsWorkingOn')(function* (e: Engine, how: SummaryHow, factory: string, repo: string) {
  const { git, read, all } = yield* listedThrough(e, how.memo, how.verify);
  const on = all.filter((run) => run.factory === factory && run.repo !== undefined && path.resolve(run.repo) === repo);
  const judged = yield* informedSummaries(e, how.home, on, read, git, () => all);
  return on
    .filter((run) => {
      const one = judged.runs.get(run.id);
      return one !== undefined && RUN_PHASE_IN_PLAY['summary' in one ? one.summary.phase : unjudgedFields().phase];
    })
    .map((run) => run.id)
    .sort();
});

/** A run whose record mounts volumes, as a Volume's status reads it: its id, its factory, its phase and the folders it mounts. */
export type MountingRun = Pick<Run, 'id' | 'factory'> & { phase: RunPhase; volumes: readonly { path: string; readOnly: boolean }[] };

/**
 * Every run whose record mounts a volume, judged through the informer `how.memo` as the cards' runs are (`cardRuns`): its phase, and the
 * volumes its record holds.
 */
export const mountingRuns = Effect.fn('mountingRuns')(function* (e: Engine, { home, memo, verify }: SummaryHow) {
  const { git, read, all } = yield* listedThrough(e, memo, verify);
  const mounting = all.filter((run) => (run.volumes?.length ?? 0) > 0);
  const judged = yield* informedSummaries(e, home, mounting, read, git, () => all);
  return mounting.flatMap((run) => {
    const one = judged.runs.get(run.id);
    if (one === undefined) return [] satisfies MountingRun[];
    const phase = 'summary' in one ? one.summary.phase : unjudgedFields().phase;
    return [
      { id: run.id, ...(run.factory === undefined ? {} : { factory: run.factory }), phase, volumes: run.volumes ?? [] },
    ] satisfies MountingRun[];
  });
});
