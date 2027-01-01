/**
 * Run-core's model: a run, its steps, their tries and rounds, as Schemas at the context's door (decisions Q3–Q6).
 * A declaration in S1: no read path decodes through it yet; the Run door (S2) will.
 */
import type { HeldReason } from '../filed/pictures/pictures.ts';
import { Schema } from 'effect';
import {
  Actor,
  CARD_ACTS,
  CHECK_UNBLOCKS,
  ConditionReason,
  Remedies,
  GATE_FILE_ANSWERS,
  GATE_FILE_CHANGES,
  PART_ON,
  PROPOSAL_ACTS,
  RUN_STATES,
  SKILL_HELD_IN,
} from 'objects';
import { foreignId, brandedCount, brandedId, type Count, type Id } from '../model/brand.model.ts';
import type { ErModel } from '../model/er.model.ts';
import { stepTaskId, type RouteBy, type StepRecord } from './record.ts';
import { idRefusal } from '../forget/forget.ts';
import { StepName, WorkflowDir, WorkflowName } from '../folder/folder.model.ts';
import { TRY_CAUSES, upgradeTries } from '../retry/index.ts';
import { HarnessSettings } from '../harness-settings/harness-settings.model.ts';
import { REVISION_KINDS } from '../revisions/revisions.ts';
import { RunDuty } from '../duty/duty.model.ts';

/** What a stored record is read through before `Run` reads it, as the store does: a try's former `then` read as its `cause`. */
export { upgradeTries };

/** A run's id, as `runId` mints it (`record.store.ts`) and `idRefusal` takes it. */
export const RunId = brandedId('RunId', (value) => idRefusal(value));
export type RunId = Id<'RunId'>;

/** A step's name and a workflow's: the definition's ids (`folder/folder.model.ts`), which a run's record names. */
export { StepName, WorkflowName };

/** A try's number within its step, from 1. */
export const TryNumber = brandedCount('TryNumber', 1);
export type TryNumber = Count<'TryNumber'>;

/** The runtime's task a try ran as: the runtime's id, held by key alone (only `runtime-client.ts` imports the runtime). */
export const TaskId = foreignId('TaskId');
export type TaskId = Id<'TaskId'>;

/**
 * A factory's name and a card's name, as a run holds them (`factory`, `scheduled.factory`, `from.inbox`): by key, since the factory's
 * and the inbox's models import this one; the same types as theirs.
 */
const FactoryName = foreignId('FactoryName');
const CardName = foreignId('CardName');

/**
 * A check of a step's work, a task of its own (`checkTaskId`, record.ts:397), and `tip`: the commit the step's branch was at when the run
 * filed it, as the pass read it (`fileCheck`) — what a recheck of a blocked step compares against (`blockedRecheck`). Absent on a record
 * written before the field, on a folder run, and where the pass read no heads.
 *
 * `tasks`, a step with several named checks (`checks:`): each check's task by its name, every check of the step's plan listed from the
 * pass that files the first, a check not filed yet among them (`checkTaskId`); `taskId` is then the first check's. Absent on a step with
 * one check named `check` — `check: <line>` — whose record keeps the shape it always had.
 *
 * `laidAt`, on a wait node, when its checks were first laid: its wait on its conditions counts from then, and a recheck's from
 * its own date (`EarlierTry.recheckedAt`). Absent on any other step,
 * and on a record written before the field.
 */
const CheckTask = Schema.Struct({
  taskId: TaskId.OnRead,
  tip: Schema.optional(Schema.String),
  laidAt: Schema.optional(Schema.String),
  tasks: Schema.optional(Schema.Record(Schema.String, TaskId.OnRead)),
});

/** Words said to a step before it was filed (`SaidBefore`, record.ts): when, the words as said, and who said them. */
const SaidBefore = Schema.Struct({
  at: Schema.String,
  text: Schema.String,
  by: Schema.optional(Schema.String),
  actor: Schema.optional(Actor),
});

/** Why a try was moved behind the next (`TRY_CAUSES`): a record's former `then` is read as it (`upgradeTries`) before this reads it. */
const TryCause = Schema.Literals(TRY_CAUSES).annotate({ identifier: 'TryCause' });

/**
 * A try behind a step's current one (`EarlierTry`): the task it ran as, its check, how it ended, and what a person gave the try
 * after it, none for a wait node's, which files no task. Numbered by its place in the step's `tries`, from 1 (`tryOf`, record.ts:363): the
 * record writes no number.
 */
export const Try = Schema.Struct({
  taskId: Schema.NullOr(TaskId.OnRead),
  check: Schema.optional(CheckTask),
  cause: TryCause,
  model: Schema.optional(Schema.String),
  paused: Schema.optional(Schema.Literal(true)),
  retried: Schema.optional(Schema.Literal(true)),
  recheckedAt: Schema.optional(Schema.String),
  budget: Schema.optional(Schema.Number),
  sentBack: Schema.optional(
    Schema.Struct({ actor: Schema.optional(Actor), message: Schema.optional(Schema.String), head: Schema.optional(Schema.String) }),
  ),
  setAside: Schema.optional(Schema.Struct({ at: Schema.String, message: Schema.String })),
}).annotate({ identifier: 'Try' });
export type Try = typeof Try.Type;

/** A key a member of the run's union refuses, since the other member names it: absent, or `undefined`. */
const none = Schema.optional(Schema.Undefined);

/**
 * One step on a run's record (`StepRecord`): its current try's task — `null` while nothing of it is filed — and check, where it
 * works, the tries behind it, and what the run did with it. Its name is its key in the run's `steps`.
 */
/** A revision a run is behind the files on (`Pin`, revisions/revisions.ts): one of the revisions' own kinds (`REVISION_KINDS`). */
const Pin = Schema.Struct({ kind: Schema.Literals(REVISION_KINDS), name: Schema.String, n: Schema.Number, hash: Schema.String });

/** The route a condition's try took, as the tick copied it once (`RouteRecord`, record.ts). */
const RouteRecord = Schema.Struct({
  route: Schema.String,
  try: Schema.Number,
  by: Schema.Literals(['table', 'script', 'judge', 'person'] as const satisfies readonly RouteBy[]),
});

/** A condition written for a try of a step, as a read composes it onto the record (`ConditionWritten`, record.ts). */
const ConditionWritten = Schema.Struct({
  step: Schema.String,
  name: Schema.String,
  try: Schema.Number,
  status: Schema.Literals(['True', 'False', 'Unknown']),
  message: Schema.String,
  at: Schema.String,
  transitionedAt: Schema.String,
  by: Schema.NullOr(Schema.String),
  actor: Schema.optionalKey(Actor),
  unblock: Schema.optionalKey(Schema.Literals(CHECK_UNBLOCKS)),
  reason: Schema.optionalKey(Schema.toType(ConditionReason)),
  subject: Schema.optionalKey(Schema.String),
  link: Schema.optionalKey(Schema.String),
  remedies: Schema.optionalKey(Schema.toType(Remedies)),
});

/** Where a wait on a part's run stood when its join last read it (`WaitStanding`). */
const PartStanding = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('released'), by: Schema.Literals(['succeeded', 'hand']) }),
  Schema.Struct({ kind: Schema.Literal('waiting'), on: Schema.Literals(['running', 'awaiting approval', 'waiting', 'unread']) }),
  Schema.Struct({ kind: Schema.Literal('yours'), why: Schema.Literals(['missing', 'failed', 'cancelled']) }),
]);

/** What a join last read of the runs it waits for (`JoinRecord`, record.ts). */
const JoinRecord = Schema.Struct({
  split: Schema.String,
  parts: Schema.Array(
    Schema.Struct({
      part: Schema.String,
      run: Schema.String,
      standing: PartStanding,
      state: Schema.NullOr(Schema.Literals(RUN_STATES)),
      on: Schema.optionalKey(Schema.Literals(PART_ON)),
      needs: Schema.optionalKey(Schema.String),
      tried: Schema.optionalKey(Schema.String),
      cancelledAt: Schema.optionalKey(Schema.String),
      factory: Schema.optionalKey(Schema.String),
    }),
  ),
  since: Schema.String,
  passedAt: Schema.optionalKey(Schema.String),
});

/** An answer of a gate of files, whole (`FilesAnswer`, contracts/files-answered.contract.ts). */
const FilesAnswer = Schema.Struct({
  try: Schema.Number,
  at: Schema.String,
  base: Schema.String,
  head: Schema.String,
  files: Schema.Array(
    Schema.Struct({
      path: Schema.String,
      content: Schema.NullOr(Schema.String),
      change: Schema.Literals(GATE_FILE_CHANGES),
      answer: Schema.Literals(GATE_FILE_ANSWERS),
      message: Schema.optionalKey(Schema.String),
      says: Schema.optionalKey(Schema.String),
    }),
  ),
  message: Schema.optionalKey(Schema.String),
  actor: Schema.optionalKey(Actor),
  refused: Schema.optionalKey(Schema.String),
});

export const Step = Schema.Struct({
  taskId: Schema.NullOr(TaskId.OnRead),
  conditions: Schema.optional(Schema.Record(Schema.String, ConditionWritten)),
  earlierConditions: Schema.optional(Schema.Record(Schema.String, Schema.Record(Schema.String, ConditionWritten))),
  route: Schema.optional(RouteRecord),
  sent: Schema.optional(
    Schema.Union([
      Schema.Struct({ run: Schema.String, at: Schema.String }),
      Schema.Struct({ runs: Schema.Array(Schema.Struct({ part: Schema.String, run: Schema.String, at: Schema.String })) }),
      Schema.Struct({ card: Schema.String, at: Schema.String }),
      Schema.Struct({
        cards: Schema.Array(
          Schema.Struct({ card: Schema.String, act: Schema.Literals(CARD_ACTS), message: Schema.optional(Schema.String) }),
        ),
        proposals: Schema.optional(
          Schema.Array(
            Schema.Struct({
              item: Schema.String,
              proposal: Schema.NullOr(Schema.String),
              act: Schema.Literals(PROPOSAL_ACTS),
              message: Schema.optional(Schema.String),
            }),
          ),
        ),
        at: Schema.String,
      }),
    ]),
  ),
  without: Schema.optional(Schema.Array(StepName.OnRead)),
  join: Schema.optional(JoinRecord),
  refused: Schema.optional(Schema.Struct({ message: Schema.String, at: Schema.String })),
  pinned: Schema.optional(Schema.Array(Pin)),
  workspace: Schema.optional(Schema.String),
  branch: Schema.optional(Schema.String),
  check: Schema.optional(CheckTask),
  tries: Schema.optional(Schema.Array(Try)),
  handedOff: Schema.optional(TaskId.OnRead),
  handOffRefused: Schema.optional(Schema.Struct({ taskId: TaskId.OnRead, message: Schema.String })),
  filesRead: Schema.optional(Schema.Struct({ taskId: TaskId.OnRead, lacked: Schema.Record(Schema.String, Schema.String) })),
  asksRead: Schema.optional(Schema.Struct({ taskId: TaskId.OnRead, refused: Schema.Record(Schema.String, Schema.String) })),
  rulesHeld: Schema.optional(
    Schema.Struct({
      taskId: TaskId.OnRead,
      files: Schema.String,
      refused: Schema.optional(Schema.String),
      untoldAt: Schema.optional(Schema.String),
    }),
  ),
  gateFiles: Schema.optional(
    Schema.Struct({
      taskId: TaskId.OnRead,
      asked: Schema.String,
      base: Schema.String,
      head: Schema.String,
      owed: Schema.Array(
        Schema.Struct({ path: Schema.String, content: Schema.NullOr(Schema.String), change: Schema.Literals(GATE_FILE_CHANGES) }),
      ),
      unasked: Schema.optional(
        Schema.Array(
          Schema.Struct({ path: Schema.String, content: Schema.NullOr(Schema.String), change: Schema.Literals(GATE_FILE_CHANGES) }),
        ),
      ),
      unaskedMore: Schema.optional(Schema.Number),
    }),
  ),
  gateFilesUnread: Schema.optional(Schema.Struct({ taskId: TaskId.OnRead, message: Schema.String })),
  filesAccepted: Schema.optional(Schema.Array(Schema.Struct({ path: Schema.String, content: Schema.NullOr(Schema.String) }))),
  filesAnswered: Schema.optional(Schema.Array(FilesAnswer)),
  closeoutHash: Schema.optional(Schema.String),
  declared: Schema.optional(Schema.Array(Schema.String)),
  pictures: Schema.optional(
    Schema.Struct({
      shown: Schema.Array(Schema.String),
      held: Schema.Array(
        Schema.Struct({
          name: Schema.String,
          reason: Schema.Literals(['harness', 'format', 'size', 'sides', 'count'] as const satisfies readonly HeldReason[]),
        }),
      ),
    }),
  ),
}).annotate({ identifier: 'Step' });
export type Step = typeof Step.Type;

/**
 * A loop asked round again by a person (`RoundAsk`, read off the run's ask record `round-<step>-<n>` by `roundAskIn` in record.store.ts):
 * the looping step, the round, the cap `--budget` raised, when, and the merge `nemia refresh --base` asks with it. Beside the record, not
 * in it; a loop's own round is a try moved behind with `cause: 'round'`.
 */
export const Round = Schema.Struct({
  step: StepName.OnRead,
  round: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  budget: Schema.optional(Schema.Number),
  at: Schema.String,
  merge: Schema.optional(
    Schema.Struct({
      target: StepName.OnRead,
      try: TryNumber.OnRead,
      onto: Schema.String,
      sha: Schema.String,
      conflicts: Schema.optional(Schema.Array(Schema.String)),
    }),
  ),
}).annotate({ identifier: 'Round' });
export type Round = typeof Round.Type;

/** Each step's tasks in try order, from 1: the tries behind it, then its current one when filed. */
const tasksInOrder = (step: Step) => [...(step.tries ?? []).map((t) => t.taskId), ...(step.taskId === null ? [] : [step.taskId])];

/**
 * A try's task is `stepTaskId(run, step, n)` for its own number n (record.ts:401), as every filing names it (`tick/file.verb.ts:196`,
 * `:369`, `:587`, and the adoptions after a pass that died, `tick/advance.verb.ts:142`, `:175`, `:209`), or the task of the try
 * before it, which a recheck keeps
 * (`nextTry`, `retry/retry-ask.ts:187`) and a try answered into the session it holds open keeps (`tick/file.verb.ts:196`,
 * `tick/advance.verb.ts:138`). So a try lost from `tries` — a gap in the numbers — shows as the next one's task named for another try.
 */
const triesNamed = Schema.makeFilter((run: { id: string; steps: Readonly<Record<string, Step>> }) => {
  for (const [name, step] of Object.entries(run.steps)) {
    const tasks = tasksInOrder(step);
    const at = tasks.findIndex((task, i) => task !== null && task !== stepTaskId(run, name, i + 1) && (i === 0 || task !== tasks[i - 1]));
    if (at !== -1)
      return `step ${name}'s try ${at + 1} ran as ${tasks[at]}, which is neither ${stepTaskId(run, name, at + 1)} nor the task of the try before it: a step's tries are filed under stepTaskId (record.ts:401) — put back the try its tries are missing, or the task id it was filed under`;
  }
  return true;
});

/**
 * A run never waits on itself: `afterRefusal` refuses an id the store has no record of (`wait/wait.ts:284`), and the run's own id is
 * minted untaken after it (`start/start.verb.ts:547`).
 */
const afterOthers = Schema.makeFilter(
  (run: { id: string; after?: ReadonlyArray<string> | undefined }) =>
    !(run.after ?? []).includes(run.id) ||
    `run ${run.id} waits on itself in its after, and would never be filed: take ${run.id} out of its after`,
);

/** What people approved at a gate, composed on read (`Approval`, record.ts). */
const Approval = Schema.Struct({
  step: Schema.String,
  try: Schema.Number,
  at: Schema.String,
  message: Schema.optional(Schema.String),
  answers: Schema.optional(
    Schema.Array(
      Schema.Struct({
        question: Schema.String,
        chose: Schema.Array(Schema.String),
        own: Schema.optionalKey(Schema.String),
        none: Schema.optionalKey(Schema.Boolean),
      }),
    ),
  ),
  note: Schema.optional(Schema.String),
  budgets: Schema.optional(Schema.Record(Schema.String, Schema.Number)),
  measured: Schema.optional(
    Schema.Record(Schema.String, Schema.Struct({ runs: Schema.Number, median: Schema.Number, p90: Schema.Number })),
  ),
  declined: Schema.optional(Schema.mutable(Schema.Array(Schema.Struct({ node: Schema.String, name: Schema.String })))),
  accepted: Schema.optional(Schema.mutable(Schema.Array(Schema.Struct({ node: Schema.String, name: Schema.String })))),
  files: Schema.optional(Schema.Array(Schema.Struct({ path: Schema.String, content: Schema.NullOr(Schema.String) }))),
  filesAnswer: Schema.optional(FilesAnswer),
  actor: Schema.optional(Actor),
});

/** A loop a person ended, composed on read (`Acceptance`, record.ts). */
const Acceptance = Schema.Struct({
  step: Schema.String,
  try: Schema.Number,
  at: Schema.String,
  message: Schema.String,
  actor: Schema.optional(Actor),
});

/** A person's hold on a run, composed on read (`Hold`, record.ts). */
const Hold = Schema.Struct({
  at: Schema.String,
  until: Schema.Array(Schema.String),
  cards: Schema.optional(Schema.Array(Schema.String)),
  gate: Schema.optional(Schema.Struct({ step: Schema.String, try: Schema.Number })),
  why: Schema.optional(Schema.String),
  by: Schema.optional(Schema.String),
  actor: Schema.optional(Actor),
});

/** Who lifted a person's hold by hand, composed on read (`Unheld`, record.ts). */
const Unheld = Schema.Struct({ since: Schema.String, actor: Actor });

/** A hold that stood on the run and was lifted, composed on read (`LiftedHold`, record.ts). */
const LiftedHold = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  until: Schema.Array(Schema.String),
  cards: Schema.optional(Schema.Array(Schema.String)),
});

/** A person's release of the run's waiters, composed on read (`Released`, record.ts). */
const Released = Schema.Struct({ at: Schema.String, actor: Schema.optional(Actor) });

/** Who has a run in hand, composed on read (`Assignee`, record.ts). */
const Assignee = Schema.Struct({
  at: Schema.String,
  forMs: Schema.Number,
  name: Schema.optional(Schema.String),
  why: Schema.optional(Schema.String),
  actor: Schema.optional(Actor),
});

/** How the run's last assignee ended, composed on read (`Unassigned`, record.ts). */
const Unassigned = Schema.Struct({
  since: Schema.String,
  how: Schema.Literals(['given-back', 'lapsed', 'ended']),
  actor: Schema.optional(Actor),
});

/**
 * An install a run waited on: its task, which another run may have filed for a clone both need; how many of that folder the run filed
 * itself, which numbers the next one; whether a pass has told its end; what made it due; and the steps a pass left out to wait for it,
 * absent where none was, and on a record written before they were.
 */
const Install = Schema.Struct({
  task: Schema.String,
  filed: Schema.Finite,
  told: Schema.Boolean,
  because: Schema.String,
  steps: Schema.optional(Schema.Array(Schema.String)),
});

/**
 * The last failure of a duty of a run's setup, by the step it was done for: why, in words, when, how many times in a row, and the worktree
 * it was done on, absent where none was made yet.
 */
const SetupFailures = Schema.Record(
  Schema.String,
  Schema.Struct({
    reason: Schema.Literals(['SourceGone', 'MakeFailed']),
    message: Schema.String,
    at: Schema.String,
    count: Schema.Number,
    workspace: Schema.optional(Schema.String),
  }),
);

/** What `nemia prune` removed of a run, composed on read (`Pruned`, record.ts). */
const Pruned = Schema.Struct({
  at: Schema.String,
  worktrees: Schema.Array(Schema.Struct({ path: Schema.String, bytes: Schema.Number })),
  artifacts: Schema.optional(Schema.Struct({ at: Schema.String, bytes: Schema.Number })),
  work: Schema.optional(Schema.Struct({ at: Schema.String, bytes: Schema.Number })),
});

/** The transcripts Nemia let go of a run, composed on read (`LetGo`, record.ts). */
const LetGo = Schema.Struct({
  at: Schema.String,
  tasks: Schema.Array(Schema.String),
  bytes: Schema.Number,
  early: Schema.optional(Schema.Literal(true)),
});

/** A folder a step may reach beyond its workspace (`Mount`, record.ts). */
const Mount = Schema.Struct({
  path: Schema.String,
  readOnly: Schema.Boolean,
  ruled: Schema.optional(Schema.Literal(true)),
  claudeMd: Schema.optional(Schema.Literal(true)),
  skills: Schema.optional(Schema.Literal(false)),
});

/** The store's pause, composed onto every run read (`Pause`, pause/pause.ts). */
const Pause = Schema.Struct({
  at: Schema.String,
  by: Schema.String,
  why: Schema.optional(Schema.String),
  timeoutMs: Schema.optional(Schema.Number),
  actor: Schema.optional(Actor),
});

/**
 * The fields every run's record has, whatever its place: what it was started on and with, frozen at start, its steps by name, and what
 * the tick wrote down of it. It names the workflow's folder it started on (`workflowDir`, read nominally, so no stored record is refused)
 * and the digest of the steps it froze at start (`stepsFiles`); the counters the tick keeps for the metrics
 * (`gatesTimed`, `deniedCounted`, `settlesCounted`, `runTimed`, `slotHeldAt`); the revisions it is behind (`pinned`, read loosely, the
 * revisions' own); and what `runRecord` composes on read and the store's write drops (`approvals`, `acceptances`, `pruned`, `hold`,
 * `pause`, a person's `labels` and `saidBefore`, and `duties`), whose shapes a run written back is held to.
 */
const runFields = {
  id: RunId.OnRead,
  /**
   * Where the run's first step works: its repository's checkout, or a folder run's own folder. Later steps inherit, fork or merge from it.
   */
  workspace: Schema.String,
  /** What the person actually asked for. This travels to EVERY step; it is the spec. */
  brief: Schema.String,
  workflowDir: WorkflowDir.OnRead,
  /**
   * The digest of the steps as they were when the run started, kept once in the frozen store as `frozen/<hex>/steps.json` and read by
   * `stepsOf`; the record holds no step and no agent's text.
   *
   * A fence, not a cache. The folder is a path anybody can edit — in a run stored as working in the checkout a step works
   * in the very checkout it lives in — and a `check:` is the command that judges a step: one the step
   * could rewrite would be a step marking its own homework. Every pass reads these. Absent, a run that has filed nothing reads the
   * folder.
   */
  stepsFiles: Schema.optional(Schema.String),
  /**
   * The values of the factory's settings the run's workflow was loaded with at start, by name: a setting is filled in when the workflow
   * loads and never while a run moves, so a revision reads the folder again with these, not with what the factory holds by then. Absent on
   * a run that started before the factory held settings, and on a run in no factory.
   */
  settings: Schema.optional(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Number, Schema.Boolean]))),
  /**
   * The runs this one waits on (`nemia start --after`), frozen at start like the workflow: none of its steps is filed until
   * every one of them has succeeded or been released (`runReady`). Absent on a run that waits on none.
   */
  after: Schema.optional(Schema.Array(RunId.OnRead)),
  /**
   * The runs this one is handed as context (`nemia start --from`, a card's `from:`), frozen at start: what each concluded is read once, on
   * the pass that files the roots, and none is ever waited on. Absent on a run handed none.
   */
  context: Schema.optional(Schema.Array(RunId.OnRead)),
  /**
   * The runs this one is handed through the runs it is handed (`handedChain`), each with the run whose record named it: worked out and
   * saved at start, read at every filing, so a step reads the folders of every run back to the first of the chain. Absent on a run
   * handed none.
   */
  handedThrough: Schema.optional(Schema.Array(Schema.Struct({ run: RunId.OnRead, through: RunId.OnRead }))),
  /**
   * The files `nemia start --input` copied into the run's own `inputs/` directory (`inputsDir` in paths.store.ts), by name, in the order
   * given. Named on every step's brief that carries what was asked for (`inputsLine`), and under the run's line in `nemia decide`. Absent
   * on a run given none.
   */
  inputs: Schema.optional(Schema.Array(Schema.String)),
  /**
   * The inbox cards `nemia start --card` handed the run, by name, in the order given: each copied at start into the run's
   * `inputs/cards/<name>.md` (`cardsDir` in paths.store.ts), so a card edited or removed since reads as it was. Named on every step's
   * brief beside the inputs (`inputsLine`). Absent on a run handed none.
   */
  cards: Schema.optional(Schema.Array(Schema.String)),
  /**
   * The digest's hex of the run's workflow folder, kept once in the store (`frozenDir` in paths.store.ts: `frozen/<hex>`, shared
   * and read-only), which its next filings take:
   * every check and session is told the folder as `WF_WORKFLOW_FILES`, but one of a step that holds folders of its own (`stepFolders`).
   * Kept at `nemia start` (`FrozenDoor`) and again wherever the run's pins move (`renderAgain`), so a check line and the scripts it runs
   * are the one revision. Absent on a run started before the copy was taken.
   */
  workflowFiles: Schema.optional(Schema.String),
  /**
   * The digest's hex of the carried folder beside its workflow's, kept once in the store (`frozenDir` in paths.store.ts): every check
   * and session is told it as `WF_CARRIED_FILES`. Taken with `workflowFiles`, at `nemia start` and wherever the run's pins move
   * (`renderAgain`), and a step that holds folders of its own (`stepFolders`) is told its own; absent where no `carried/` stands beside
   * the workflow's folder.
   */
  carriedFiles: Schema.optional(Schema.String),
  /**
   * The digests' hexes of the workflow's and the carried folder a step reads in place of the run's, whole, by step name: held by a step the
   * run kept as it froze it when its own two moved (`foldersKept`), so its line and the scripts it runs stay one revision once the add-on
   * that brought it is detached or the workflow edited. Written by `renderAgain`, read by `stepFilesAt`; absent where every step reads
   * the run's.
   */
  stepFolders: Schema.optional(
    Schema.Record(
      Schema.String,
      Schema.Struct({ workflowFiles: Schema.optional(Schema.String), carriedFiles: Schema.optional(Schema.String) }),
    ),
  ),
  /**
   * The digest's hex of the plugin of the skills the run's repository's dependencies ship, kept once in the store (`frozen/<hex>`): where
   * no harness lists a skill that sits in `node_modules`, so `nemia start` copies them. Absent where the run has none.
   */
  dependencyFiles: Schema.optional(Schema.String),
  /**
   * The digest's hex of each step's rendered agent folder (its prompt and its plugin), by step name, kept once in the store
   * (`frozen/<hex>`).
   * `renderAgain` writes new content under a new digest and moves the step's hex here, but that of a step the run keeps as it froze it,
   * which keeps its folder. Holding this field, `{}` where no step renders an
   * agent, is what says the record is kept in the frozen store: the run's record then points to the key of each digest it names, and a
   * record without it points to none (`frozenKeysOf`).
   */
  agentFiles: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /**
   * The digest's hex of the factory's home the run froze at `nemia start`, the tree's `home/`, kept once in the store (`frozen/<hex>`):
   * the read-only folder each local session of the run starts in, its workspace added beside it (`sessionStart`), shared by every run
   * that froze the same home. Absent: the factory has no home, the run has not been converted from its own copy (`homeFiles`), or it
   * started before homes were, and its sessions start in their workspace.
   */
  frozenHome: Schema.optional(Schema.String),
  /**
   * The digest's hex of the run's own copy of its factory's home, `runs/<id>/home/<hex>/`, of a run started before homes were kept in
   * the store: its sessions start there while the run is not over, and the tick's home conversion (`homeConverted`) keeps it in the store
   * once it is, setting `frozenHome` and removing this field. Never written by a start.
   */
  homeFiles: Schema.optional(Schema.String),
  /**
   * The switches of the volume the run works on, frozen at start from the factory's file (`switchesOf`): whether its memory files
   * load (`claudeMd`) and whether its skills are offered (`skills`) to a session that starts in the home. Absent: the defaults.
   */
  worked: Schema.optional(
    Schema.Struct({ claudeMd: Schema.optional(Schema.Literal(true)), skills: Schema.optional(Schema.Literal(false)) }),
  ),
  /**
   * Where the run came from, when it was not typed at `nemia start`: `{ inbox: <name> }` for a card started out of the inbox
   * (`startFromInbox` in inbox.verb.ts), which keeps the card. The inbox's listing reads it to give the card its state, `started` while
   * this record stands, and `nemia get cards` to say it was `started as` this run, and `nemia decide` names the card under the run's line.
   * Absent on a run started any other way. `trigger`: the card trigger of its factory that queued the card, where one did.
   */
  from: Schema.optional(Schema.Struct({ inbox: CardName.OnRead, trigger: Schema.optional(Schema.String) })),
  /**
   * The run and the workflow node that started this run directly (`sendCards`): the node's run, frozen at start, held once per node, or
   * once per part of the list a `forEach:` node started it for (`part`), by the node's claim. Absent on a run started any other way.
   */
  startedBy: Schema.optional(Schema.Struct({ run: RunId.OnRead, node: Schema.String, part: Schema.optional(Schema.String) })),
  /**
   * The schedule that started the run, when the tick did (`startDue` in schedule.verb.ts): the factory, the workflow, and the fire it was
   * started for (`due`). The schedule's last run is read off it. Absent on a run started any other way.
   */
  scheduled: Schema.optional(Schema.Struct({ factory: FactoryName.OnRead, workflow: WorkflowName.OnRead, due: Schema.String })),
  /**
   * The steps this run is gated at beyond those its workflow gates (`gate: true`), frozen at start: `nemia start --gate <step>`, and an
   * inbox card's `gate:`. Each such step's closeout waits for a person — `nemia approve` — before anything after it is filed (`hasGate`).
   * Absent on a run given none.
   */
  gates: Schema.optional(Schema.Array(StepName.OnRead)),
  /**
   * The gated steps this run froze as the old ending, `workspace: base`, retired: their gate held before they were filed, so a step of
   * them that was filed had been approved, and no gate holds it after it signs off (`atGate`). Taken from the frozen steps on read
   * (`approvedFirstIn`), and kept on the record, since the frozen steps are written back without the retired word. Absent on a run that
   * froze none, every run started since that ending was removed among them.
   */
  approvedFirst: Schema.optional(Schema.Array(StepName.OnRead)),
  /**
   * The model each step this run names runs on, for this run alone, by the step's name, frozen at start: `nemia start --model
   * <step>=<model>`, and an inbox card's `model:`. Set on the step in `workflow` at start and on every revision the run takes after it
   * (`withModels`), so each filing reads it where it reads a step's `model:`; every other step runs on its agent's. Absent on a run given
   * none.
   */
  models: Schema.optional(Schema.Record(StepName.OnRead, Schema.String)),
  /**
   * The factory the run was started in (`nemia start --factory`), frozen at start: its hires filled the steps, and a repository run's
   * `repo` is one of its repositories. Absent on a run in the default factory, which is every record written before a run named its
   * factory.
   */
  factory: Schema.optional(FactoryName.OnRead),
  /**
   * The folders beyond its workspace each local step may read, frozen at start from the factory (`factoryMounts`): its repositories but
   * the run's own, each read-only, left out when it was no directory at start. Filed with every local step (`filedConfig`), named on its
   * brief (`mountsLine`), so a later change to the factory changes no run started. Absent: none.
   */
  mounts: Schema.optional(Schema.Array(Mount)),
  /**
   * The factory's volumes, frozen at start from its file (`factoryVolumes`): folders of the person's machine apart from its
   * repositories, each marked as the factory named it, left out when it was no directory at start. Filed with every local step beside
   * `mounts` (`volumeMounts`), a writable one writable only where the step's fence writes, and named on its brief. Kept apart from
   * `mounts` so that `writable:` never widens one by its folder's name. A writable volume is not the run's workspace: nothing commits,
   * lands or reverts what a step writes there. Absent: none.
   */
  volumes: Schema.optional(Schema.Array(Mount)),
  /**
   * The factory's harness settings, frozen at start from its file once judged (`harnessSettingsRefusal`): the settings of a harness each
   * step of the run on it is given on top of the repository's own, its own agent's laid over them (`filedConfig`), so a later change to
   * the factory changes no run started. Read as the record holds it, among the keys the store keeps unnamed, and judged again key by key
   * at each filing (`filedSettings`), so a hand-edited record files no key a factory may not set. Absent: none, and in the
   * default factory.
   */
  harnessSettings: Schema.optional(HarnessSettings),
  /**
   * The cost line the factory set for the run's workflow (`costLines`, `nemia edit factories/<factory>`), in dollars, frozen at start so a
   * later change to the factory changes no run started. A gate whose caps let the run cost more says so (`GateBudgets.line`,
   * `pastTheLine`), and no rule of auto approves it unasked (`withinBudget`); it cuts nothing. Absent: none set for the workflow, and in
   * the default factory.
   */
  costLine: Schema.optional(Schema.Finite),
  /**
   * The names of the skills the factory's list of skills does not give this run, among those its folders hold, frozen at start so a later
   * change to the list changes no run started. The filing leaves each out of what a session is offered (`offeredNamesOf`); what a step or
   * its agent names is never left out. The field keeps its name from when a factory turned skills off by name: a run in flight holds it.
   * Absent: none.
   */
  skillsOff: Schema.optional(Schema.Array(Schema.String)),
  /**
   * The skills the factory's list gives this run that no folder offered to its sessions holds, by name, each with where it is stored,
   * frozen at start: another repository's, the library's, Nemia's own, the factory's own files', a switched-off volume's. Their files are
   * copied into the run's plugin of given skills (`GIVEN_PLUGIN`, in the folder `dependencyFiles` names). Absent: none.
   */
  skillsGiven: Schema.optional(Schema.Record(Schema.String, Schema.Literals(SKILL_HELD_IN))),
  /**
   * Each result branch's commit, as this run's own tick last saw it once the run had finished (`tipsSeen`): what `nemia decide` offers to
   * land. Kept so that once a person has deleted the branch after the merge, git can still be asked whether that commit is on the base
   * (the place's `standing`, `standingNow`) — by this run's own `nemia decide`, and by a run that waits on it. Absent until the run has
   * finished.
   */
  tips: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /**
   * When somebody called the run off, if they did.
   *
   * On the run rather than on a step, because that is what it is about: stopping the step in
   * flight is one consequence of it, and "file nothing further" is the other, and no step's task
   * can hold the second one.
   */
  cancelledAt: Schema.optional(Schema.String),
  /**
   * Who called the run off (objects' `Actor`), kept with `cancelledAt` in its file, the first cancellation's: absent on a run cancelled
   * in-process, and on one cancelled before actors were said.
   */
  cancelledBy: Schema.optional(Actor),
  /**
   * A person's labels on the run (`nemia label runs/<run>`, and what `nemia start` copied once, at creation): free `key=value` pairs,
   * never a closed key (`factory`, `workflow`), which the run's whole map adds itself (`metadataLabels`). Composed onto every read of the
   * store from a column of the run's row, `labels` (`composedRun` in record.store.ts), never written into the record,
   * and removed by `nemia delete runs` with the run. Absent on a run nobody labelled.
   */
  labels: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  /**
   * What was said to each step before it was filed (`nemia say` to a step with no task and no try behind it), by step, in the order said:
   * when, and the words as said (`text`, an agent's in the frame that names it, as the engine journals words said to a session). Kept for
   * the step's first try, whose brief carries them (`saidBeforeSection`), and for a later one only while no session of the step has begun.
   * Composed onto every read of the store from rows of `run_said` (`composedRun` in record.store.ts), never written into the record, and
   * removed by `nemia delete runs`
   * with the run. Absent on a run nobody said anything to before a step ran.
   */
  saidBefore: Schema.optional(Schema.Record(Schema.String, Schema.Array(SaidBefore))),
  /**
   * The duties the programs of its factory hold of the run, frozen from their declarations at its start, each with where it stands now.
   * Composed onto every read from rows of `run_duties` (`runs/duties.store.ts`), never written into the record. Absent on a run whose
   * factory's programs declared none.
   */
  duties: Schema.optional(Schema.Array(RunDuty)),
  /**
   * When the cap on runs in flight (`WF_MAX_RUNS`) first held this run, with nothing of it filed: written once, by the pass that held it.
   * What says the time before its first filing was a wait for a run slot (`timeline`). Absent on a run the cap never held.
   */
  slotHeldAt: Schema.optional(Schema.String),
  /**
   * The last failure of each duty of the run's setup that no success has cleared (`src/setup/setup.ts`), by duty, then by the step it was
   * done for: written by the pass that failed at it, since nothing else can say it later, and what spaces the next attempt. Where a duty
   * stands is worked out on each read and never written. Absent where nothing failed.
   */
  setup: Schema.optional(Schema.Struct({ worktree: Schema.optional(SetupFailures), dependencies: Schema.optional(SetupFailures) })),
  /**
   * The last install of each folder's dependencies the run waited on (`src/workspace/install.ts`), by the folder: its worktrees, and its
   * repository's checkout where Nemia keeps the clone. Written by the pass that filed or read it. Absent where none was ever due.
   */
  installs: Schema.optional(Schema.Record(Schema.String, Install)),
  /**
   * The approvals whose gate wait the tick has put into the metrics (`gateWaits`), by step and try: each written by the pass that read the
   * approval first, so a pass after a restart, which reads the same approval, emits none again. `[]` on a run started with it; absent on a
   * record written before it, whose gates are never timed. A gate approved on a try that answered an earlier try's session is timed only
   * while `runTimed` is `false`.
   */
  gatesTimed: Schema.optional(Schema.Array(Schema.Struct({ step: Schema.String, try: Schema.Number }))),
  /**
   * The sessions whose denied calls the tick has handed the metrics (`deniedCalls`), by task: how many of its attempts, from the first, are
   * counted. Written by the pass that counts them, so a pass after a restart, which reads the same attempts, counts none again. `[]` on a
   * run started with it; absent on a record written before it, whose denied calls are never counted.
   */
  deniedCounted: Schema.optional(Schema.Array(Schema.Struct({ task: Schema.String, attempts: Schema.Number }))),
  /**
   * The tasks whose settle the tick has handed the metrics (`settlesDue`), a session's and a check's alike: each written by the pass that
   * first reads it settled, so a pass after a restart, which reads the same task settled, counts none again, and a task that settled
   * while no daemon read is counted by the first that does. `[]` on a run started with it; absent on a record written before it, whose
   * settles are never counted.
   */
  settlesCounted: Schema.optional(Schema.Array(Schema.String)),
  /**
   * Whether the tick has handed the run's timeline to the metrics (`timelineFacts`): `false` on a run started with it, `true` once the
   * pass that read the run over, with nothing of it in flight, has written it, so a pass after a restart hands none again. Absent on a
   * record written before it, whose timeline is never handed over.
   */
  runTimed: Schema.optional(Schema.Boolean),
  /**
   * What people approved at a gate (`nemia approve`), each a record of its own beside the retry asks —
   * `approve-<step>-<try>` — composed on read, as `cancelledAt` is (`runRecord` in record.store.ts), and never written into
   * the record: the tick owns the record, a person owns their word. An approval opens a gate for the try it names (`approvalOf`), and one
   * for an earlier try is spent. Absent when there are none.
   */
  approvals: Schema.optional(Schema.Array(Approval)),
  /**
   * What people accepted at a loop out of rounds (`nemia approve`), each a record of its own beside the approvals —
   * `accept-<step>-<try>` — composed on read like them, and never written into the record. An acceptance ends the loop on a
   * person's word where the looping step asked for another round it has no rounds left for: what waits on it is filed as if it had said
   * `again: false`, with its findings still on the record (`acceptanceOf`). One for an earlier try is spent. Absent when there are none.
   */
  acceptances: Schema.optional(Schema.Array(Acceptance)),
  /**
   * When `nemia prune` removed the run's worktrees, and which, with what each held on disk — kept as a column of the run's row,
   * `pruned`, as `cancelledAt` is (`composedRun` in record.store.ts), and never written into the record.
   * A pruned run is read as it was, off its record, its branches and its files directory, and no pass files anything of it (`advance`)
   * until a person asks something of it: the verb that takes the ask takes the mark back (`broughtBack`), and the pass after it makes the
   * worktree again. One whose files went too takes no ask (`filesGoneRefusal`). Absent on a run nobody pruned.
   */
  pruned: Schema.optional(Pruned),
  /** The transcripts of its sessions Nemia let go, kept as a column of the run's row (`letGo`) and never written into the record. */
  letGo: Schema.optional(LetGo),
  /**
   * That a person holds the run until other runs land (`nemia hold <run> --until <run>…`), and since when — kept as a column of
   * the run's row, `hold`, as `cancelledAt` is, and never written into the record. While it stands the run files nothing
   * new, and no
   * verb offers or takes an approval, a try, a round or an acceptance (`heldRefusal`): what is in flight runs on, and what a step asks
   * stays on its record, to be asked once the hold lifts. The tick lifts it once every run it names has succeeded or been released, as
   * `--after` reads
   * succeeded (the Run door's holds.lift); `nemia hold <run> --off` lifts it by hand. Absent on a run nobody holds.
   */
  hold: Schema.optional(Hold),
  /**
   * Who lifted the run's last hold lifted by hand, and the moment that hold was put (`since`) — kept as a column of the run's row,
   * `unheld`, written by the lift in the transaction that takes the hold away, and never written into the
   * record. The feed's lift of that hold carries it (`holdOnce`). Absent where no caller the api resolved has lifted one.
   */
  unheld: Schema.optional(Unheld),
  /**
   * From when to when each hold that stood on the run did, and what it waited on, in the order they stood — kept as a column of the run's
   * row, `lifted`, written by each lift in the transaction that takes the hold away, whoever lifts it, and never written into the record.
   * The run's clock reads its waits on other runs and on cards off it. Absent on a run no hold was lifted off.
   */
  lifted: Schema.optional(Schema.Array(LiftedHold)),
  /**
   * That a person released the run's waiters by hand (`nemia release <run>`), and since when — kept as a column of the run's row,
   * `released`, and never written into the record. The wait of every run that follows this one (`--after`,
   * `hold --until`, a card's `after:`) reads it as a success (`waitStanding`). Absent where none was written.
   */
  released: Schema.optional(Released),
  /**
   * Who has the run in hand (`nemia assign`), since when, for how long an ask may wait on them, and why — composed on read from a file of
   * its own, `runs/<id>.assignee`, and never written into the record. It refuses nothing: while it stands (`assigneeStanding`) what the
   * run asks of a person is theirs, and the run waits on nobody else (`waitsOnYou`). Given back by `nemia assign <run> --off`, ended by the
   * tick once an ask waited past its time or the run is over. Absent on a run nobody has in hand.
   */
  assignee: Schema.optional(Assignee),
  /**
   * How the run's last assignee ended, and the moment it was put (`since`) — composed on read from `runs/<id>.unassigned`, written before
   * the assignee's file is taken away, and never written into the record. The feed's end of that assignee reads it (`assigneeOnce`).
   * Absent where none ended.
   */
  unassigned: Schema.optional(Unassigned),
  /**
   * That a person paused the whole store (`nemia pause`), by whom and why — composed on read onto every run from the store's one file,
   * `pauseFile`, and never written into a record. While it stands the run files nothing new, no step, try, round or check, and
   * what a person writes meanwhile waits on its own files for the lift (`assess`); what is in flight runs on. Absent while the store is not
   * paused.
   */
  pause: Schema.optional(Pause),
  /**
   * What this run resolved of each kind it reads — its workflow folder, each step's agent, each skill and its factory's rules — with the
   * revision of each (`Pin`): written by the pass that resolves them, which is every pass while the run has filed nothing, and again by
   * the pass that takes a person's refresh. Never re-read from the folder for a run that has filed: `stepsOf` reads the frozen workflow,
   * and these say which revision that copy is. Absent on a record written before revisions, which pinned nothing.
   */
  pinned: Schema.optional(Schema.Array(Pin)),
  /**
   * Per step: the task the engine ran, and the workspace and branch it ran in.
   *
   * `taskId` is the step's OWN task, always — `apps/api` reads it. The run's check of the step's work
   * is a task of its own, under `check`, filed once the step has signed off and been handed off.
   *
   * Both are the CURRENT try's. A step tried again (`retries:`, `nemia retry`) keeps the tries it replaced
   * beside them, under `tries`, in order — so everything that reads `taskId` and `check` reads the try
   * that decides the step.
   */
  steps: Schema.Record(StepName.OnRead, Step),
  createdAt: Schema.String,
};

/**
 * A repository run (`RepositoryRun`, record.ts): its steps work on branches of one repository. Its `place` is absent, as on any record
 * that names no kind. `repo`, `baseRef`, `branch` and `isolate` are required: every repository run has written all four since the first
 * record (`nemia start`), so none a store holds lacks one.
 */
export const RepositoryRun = Schema.Struct({
  ...runFields,
  place: none,
  /** The repository the work is about. */
  repo: Schema.String,
  /** The commit the workspace started from, so a reviewer can diff against it. */
  baseRef: Schema.String,
  /** The repository's branch when the run started. */
  branch: Schema.String,
  /** Whether its steps work in worktrees of their own: true on every start, false on a run stored while one could work in the checkout. */
  isolate: Schema.Boolean,
  /**
   * What records written while a run named its place's skill hold, by name and digest. Read and kept, never written: a run asks the place
   * its program is given.
   */
  placeSkill: Schema.optional(Schema.Struct({ skill: Schema.String, version: Schema.String })),
}).annotate({ identifier: 'RepositoryRun' });

/**
 * A folder run (`FolderRun`, record.ts): a run of a team whose every step says `place: folder`, `place: { kind: 'folder' }` — an object so
 * that another kind can say which workspace it is. No repository, no base, no branch, no worktrees: a repository field on it is refused,
 * never dropped.
 */
export const FolderRun = Schema.Struct({
  ...runFields,
  place: Schema.Struct({ kind: Schema.Literal('folder') }),
  repo: none,
  baseRef: none,
  branch: none,
  isolate: none,
  placeSkill: none,
}).annotate({ identifier: 'FolderRun' });

/**
 * A run's record (`Run`, record.ts), the aggregate: a repository run or a folder run, by `place`, each held to the run's invariants. Read
 * as the store's reader reads it: a key neither names is kept on the record, and ignored here. Its encoded side is the record as stored,
 * which is record.ts's `Run`.
 */
export const Run = Schema.Union([RepositoryRun, FolderRun]).check(triesNamed, afterOthers).annotate({ identifier: 'Run' });
export type Run = typeof Run.Type;

/** Whether two types are one. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** A step's record names every field of `StepRecord` in record.ts, and no other: a field added to either fails the typecheck here. */
export const stepFieldsHeld: Same<keyof StepRecord, keyof Step> = true;

/** Run-core's part of the orchestrator's diagram (`model/diagram.model.ts`): its entities, and the ids it owns. */
export const recordModel = {
  entities: [RepositoryRun, FolderRun, Step, Try, Round],
  ids: { RunId: 'Run', TryNumber: 'Try' },
} satisfies ErModel;
