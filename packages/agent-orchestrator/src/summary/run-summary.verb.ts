/**
 * A run's summary as the board's list gives it (`RunSummary`), built off the run's judgement (`summaryOf`) or off its record alone where
 * nothing judges it (`unjudgedFields`). Apart from `summary.verb.ts` so the informer, which keeps the summary of a run at rest in place
 * of its whole judgement (`informer.verb.ts`), builds it without importing the readers that go through the informer. Pure but for
 * `home`, where a try's agent is read from.
 */
import { holdOf } from '../wait-point/wait-point.ts';
import type { RunJoining } from 'objects';
import type { Judgement } from './judgement.verb.ts';
import { runGraph, type RunGraph } from './graph.ts';
import { atWork, type AtWork, checkWaitsOf, runTokens, type RunTokens } from '../timeline/index.ts';
import { isRepositoryRun, type PlaceKind, placeOf, prunedWords, type Run } from '../record/record.ts';
import type { Labels } from '../labels/labels.ts';
import { runLabelMap } from '../labels/labels.ts';
import { prunedKept } from '../forget/prune/prune.ts';
import type { AnswerVia, RunPhase, RunReason, StepPhase, StepReason, WaitOn } from '../feed/index.ts';
import type { CheckVerdict } from '../check/index.ts';
import type { StepSpec } from '../step/step.ts';
import { tryOf, type Views } from './reads.verb.ts';
import {
  needsOf,
  type RunAssignee,
  type RunHolding,
  type RunStatus,
  type RunToDecide,
  type RunWaiting,
  type Spent,
  runSaid,
  stepSaid,
  type StepNeeds,
} from './judged.verb.ts';

export type RunSummary = {
  id: string;
  /** The repository a repository run is about; null for a folder run (`place`), which has none. */
  repo: string | null;
  /** The factory the run was started in, as its record names it; null for a run in the default factory, whose record names none. */
  factory: string | null;
  /** The kind of workspace its steps work in: `git`, or `folder` for a team whose every step says `place: folder`. */
  place: PlaceKind;
  /** Where a folder run's work is (`workRoot`), which its card names in place of a repository; null on a repository run. */
  work: string | null;
  brief: string;
  /** The workflow folder the run was started from, as `nemia start` resolved it: its last segment names the workflow. */
  workflowDir: string;
  /**
   * The run's whole map (`runLabelMap`): the labels a person put on it (`nemia label runs/<run>`), its `workflow`, and its `factory`,
   * `default` for the default factory — what a selector reads of the run, and `{ workflow, factory }` alone for a run nobody labelled.
   */
  labels: Labels;
  /** The agent it tried, for a try started from an agent's page (`tryOf`); null for every other run. */
  try: { agent: string } | null;
  createdAt: string;
  /**
   * When the run started (`runStartedAt`): its first task's filing, as the views of its judgement say it (`State.filedAt`) — for a run
   * started `--after` runs, or held for a run slot, well after `createdAt`. `createdAt` for a run started that is not judged, or none of
   * whose views says a filing; null while nothing of it is filed.
   */
  startedAt: string | null;
  cancelledAt: string | null;
  /**
   * That `nemia prune` removed the run's worktrees, and its files too once `--artifacts` did, in `nemia prune`'s words — what it removed
   * and what it kept — for the mark beside its status; null on a run never pruned.
   */
  pruned: { said: string } | null;
  /** The runs this one waits on (`nemia start --after`), as the record froze them at start: none for a run started without. */
  after: string[];
  /**
   * The runs this one is handed as context (`nemia start --from`, a card's `from:`), as the record froze them at start: never waited on,
   * so no line of the floor waits on one. None for a run started without.
   */
  context: string[];
  /** The runs its roots still wait on, in the package's words (`RunWaiting`); null once there are none, or the run has started. */
  waiting: RunWaiting | null;
  /** The join it waits at for the runs its split started (`RunJoining`), off its record; null where none waits. */
  joining: RunJoining | null;
  /**
   * The runs a person holds this one until (`nemia hold <run> --until <run>`), as its hold file names them: none for a run nobody holds, or
   * one called off.
   */
  holdUntil: string[];
  /**
   * The hold, in the package's words (`RunHolding`); null for a run nobody holds, and one called off. While it stands nothing of the run is
   * filed and nothing is asked of anyone: no step waits on you, and no verb is offered, as `nemia get runs` says it.
   */
  holding: RunHolding | null;
  /**
   * Who has the run in hand (`RunAssignee`), as it stands at the judgement's instant; null where nobody does, or their time ran out. While
   * it stands the run waits on nobody else (`waitsOnYou`), and what it asks is still asked.
   */
  assignee: RunAssignee | null;
  /**
   * The run in one word, as the feed and `nemia tick` say it: `running`, `succeeded`, `cancelled`; `failed` for a run in which a step
   * broke; `awaiting approval` for one stopped at its gates alone; `waiting` for one a person's word stops otherwise.
   */
  status: RunStatus;
  /** Where the run is in its life (`RunPhase`), from its reason (`runCodes`): the code a screen groups it by, never parsed from `status`.
   */
  phase: RunPhase;
  /**
   * Why it is in that phase: the feed's code for its status, `Waiting` on `run` for a running run a person holds, and the reason of its
   * first step that waits on a person for a run a person's word stops (`runCodes`).
   */
  reason: RunReason;
  /** What a `Waiting` run waits on (`run`, a person's hold until other runs succeed); null for any other reason. */
  on: WaitOn | null;
  /** Where an `AwaitingAnswer` run's answer is asked, the step's it stopped on; null for any other reason, or where none is known. */
  via: AnswerVia | null;
  /**
   * Whether anything of the run still moves: a task the engine holds for it — a step's or a check's, filed
   * and not settled — or a step, a check, a try or a round a tick would still file. `status` does not say: `assess` reads a
   * fan-out as failed once one step is final without letting its followers run, while a sibling still works.
   *
   * A run waiting on runs moves: the tick files its roots once they succeed. Not one waiting on a run that never succeeds without a
   * person — no such run, a failed or cancelled one (`RunWaiting.waitingOnYou`): nothing the tick reads will change on its own.
   * A held run the same: it moves as it would unheld while the hold may lift on its own (`RunHolding.waitingOnYou`), and files nothing
   * until then.
   */
  moving: boolean;
  /**
   * What the run has cost so far, every step's tries together, as `nemia get runs` adds it up on the run's line (`runSpend`); null until
   * a cost was measured.
   */
  cost: Spent | null;
  /**
   * How long the run has been at work (`atWork`): the time any session or check of it ran, a check's wait on its condition
   * included, two at once counted once, and a wait at a gate, a hold, a slot or another run counted for nothing — `since` while one
   * runs, from which the board counts on, and `endedAt` once none does. Null for a run not judged (`unreadable`).
   */
  atWork: AtWork | null;
  /**
   * The tokens its sessions used, every try's, and their split by the cache, in the package's words (`runTokens`); null until a session
   * measured any, and for a run not judged.
   */
  tokens: RunTokens | null;
  /**
   * `phase` and `reason` are where the step stands, as codes (`StepPhase`, the feed's `StepReason`), computed where the listing judges
   * it (`lineOf`) and never parsed from a sentence; a screen groups and colours by them. `message` is what `nemia get runs` prints for
   * the step, shown to a person and never compared. `verdict` is its check's, as codes (`CheckVerdict`), for a step judged by its check —
   * passed, failed with its exit, unfinished, running — and null for any other.
   *
   * See `judge` for the one word of `message` it corrects. `note` is what `nemia get runs` prints
   * beside it, for a step tried again or about to be, or in a loop past its first round — `try 2, by retries: 1`,
   * `round 2 of 3`, `round 3 asked (nemia retry --round) — …` — and null where it prints nothing. `roundDue`: whether a looping step's next
   * round is due, which its note words. `agent`: the agent the step is given, a hire's included, as the workflow it is judged by
   * resolves it (`judgedSteps`); null for a step given none. `since`: when the step's task still at work started (`atWork` of the step
   * alone), null while none of its tasks runs.
   */
  steps: Array<
    {
      name: string;
      taskId: string | null;
      branch: string | null;
      phase: StepPhase;
      reason: StepReason;
      /** What a `Waiting` step waits on (`WaitOn`); null for any other reason. */
      on: WaitOn | null;
      /** Where an `AwaitingAnswer` step's answer is asked (`AnswerVia`); null for any other reason. */
      via: AnswerVia | null;
      message: string;
      verdict: CheckVerdict | null;
      note: string | null;
      roundDue: boolean;
      agent: string | null;
      since: string | null;
    } & StepNeeds
  >;
  /**
   * The steps as a graph (`runGraph`): the Factory's card draws its flow off it, with no read of the run. Its lanes say the field they
   * hand on and no count: the run object's graph alone (`runInputGraph`) says how many items a list holds.
   */
  graph: RunGraph;
  /**
   * Steps a person has to act on — blocked, unsigned, refused by their check, awaiting approval at their gate, out of rounds or past their
   * budget — on a run nobody has called off.
   */
  waitingOnYou: string[];
  /**
   * `waitingOnYou` as `nemia get runs` names it after `→ waiting on you:` (`onYouWords`), one entry a step, in its order: the step's name
   * — and for a step at its gate, what is asked of you, `approve plan`.
   */
  waitingOnYouWords: string[];
  /**
   * What a person has to decide about the run's result, when the run is at it and nobody has (`RunToDecide`); null while there is nothing.
   */
  toDecide: RunToDecide | null;
  /**
   * Why the run is not judged, when a task it reads — its own, or one of a run it waits on — has a journal that does not read, in the
   * runtime's words; null for every run whose tasks read. Such a run is answered off its record alone (`unjudged`), as the tick leaves it
   * where it is and counts it in flight: `running`, moving, its steps as the engine last read them and the unreadable one `unreadable`,
   * nothing waiting on you and nothing to decide.
   */
  unreadable: string | null;
};

/**
 * The fields of a run's row that are its judgement and not its record: where it stands (`status`, `phase`, `reason`, `on`, `via`), whether
 * it still moves, what it cost, how long it has been at work and the tokens it used, what it waits on and is held until, and what a person
 * has to decide. The list's row (`RunSummary`) and the run's object carry them from here alone (`judgedFields`).
 */
type JudgedFields = Pick<
  RunSummary,
  | 'status'
  | 'phase'
  | 'reason'
  | 'on'
  | 'via'
  | 'moving'
  | 'cost'
  | 'atWork'
  | 'tokens'
  | 'waiting'
  | 'joining'
  | 'holding'
  | 'assignee'
  | 'toDecide'
>;

/** What `judgedFields` reads of a run's judgement (`judge`), the steps that wait on a person among it. */
export type JudgedRun = Omit<JudgedFields, 'atWork' | 'tokens'> & Pick<RunSummary, 'waitingOnYou'>;

/**
 * A run's judged fields (`JudgedFields`): `judge`'s reading of the run as a door carries it (`runSaid`), and its time at work and tokens
 * off the views the judgement read (`atWork`, with its checks' waits on their conditions, and `runTokens`). The one assembly of them:
 * the list's row and the run's object each call it.
 * @param run The run's record.
 * @param judged The judgement's reading of the run.
 * @param views The engine's views of the tasks the judgement read.
 * @param steps The steps the run is judged by, whose checks say which wait on a condition.
 */
export function judgedFields(run: Run, judged: JudgedRun, views: Views, steps: readonly StepSpec[]) {
  return {
    waiting: judged.waiting,
    joining: judged.joining,
    holding: judged.holding,
    assignee: judged.assignee,
    ...runSaid(judged),
    moving: judged.moving,
    cost: judged.cost,
    atWork: atWork(run, views, checkWaitsOf(run, views, steps, judged.waitingOnYou).checks),
    tokens: runTokens(run, views),
    toDecide: judged.toDecide,
  } satisfies JudgedFields as JudgedFields;
}

/**
 * A run's judged fields when nothing judges it (`unjudged`): `running` and moving, as the tick counts it in flight, with nothing measured,
 * waited on, held or to decide.
 */
export function unjudgedFields() {
  return {
    waiting: null,
    joining: null,
    holding: null,
    assignee: null,
    status: 'running',
    phase: 'running',
    reason: 'Running',
    on: null,
    via: null,
    moving: true,
    cost: null,
    atWork: null,
    tokens: null,
    toDecide: null,
  } satisfies JudgedFields;
}

/** When the task of a run's step still at work started (`atWork` of that step's tasks alone); null while none of its tasks runs. */
function stepSince(run: Run, name: string, views: Views) {
  const step = run.steps[name];
  return step ? atWork({ steps: { [name]: step } }, views).since : null;
}

/**
 * A run's summary but when it started, which is read off the feed on each request: off its judgement (`Judgement`), the one the run's
 * object reads too, so the list's row and the object say the run alike (Q18). Pure but for `home`, where a try's agent is read from.
 * @param home The store's root folder, where a try's agent is read from.
 */
export function summaryOf({ run, names, steps, views, judged }: Judgement, home: string) {
  const agentOf = (name: string) => steps.find((step) => step.name === name)?.agent?.name ?? null;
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
    ...judgedFields(run, judged, views, steps),
    holdUntil: judged.holding ? [...(holdOf(run)?.until ?? [])] : [],
    steps: names.map((name) => ({
      name,
      taskId: run.steps[name]?.taskId ?? null,
      branch: run.steps[name]?.branch ?? null,
      ...stepSaid(judged, name),
      note: judged.notes.get(name) ?? null,
      roundDue: judged.roundDue.has(name),
      agent: agentOf(name),
      since: stepSince(run, name, views),
      ...needsOf(run, name, views, judged),
    })),
    graph: runGraph(steps, names),
    waitingOnYou: judged.waitingOnYou,
    waitingOnYouWords: judged.waitingOnYouWords,
    unreadable: null,
  } satisfies Omit<RunSummary, 'startedAt'>;
}
