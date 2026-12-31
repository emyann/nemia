/**
 * The closed words the objects carry: each list a field of an object is one of, said once here and read by the Schemas beside it
 * (`run.ts`). Plain tuples of strings, importing nothing, each with its union beside it. Every other layer but the runtime imports a list
 * or its union from the `objects` entry rather than spelling it again; the one exception is a tuple in a file the orchestrator's pure
 * entries load, which cannot load `objects` at run time: `wordsHeld` holds each such tuple equal to these at compile time, both ways
 * (`packages/agent-orchestrator/src/object/run.model.ts`), so a word added on one side alone fails the typecheck.
 *
 * `nemia/v1` is additions only once it has a client besides the owner's board, CLI and MCP port: until then a word is renamed at once,
 * the three moved with it and the break said beside the word (the origin `user`, once spelled otherwise, and the write way `library`);
 * from then on a word is never renamed or dropped under it, and a word added is a change of the version (`packages/objects/CLAUDE.md`).
 */

/**
 * Where a step is in its life: not yet at work (`pending`), at work or its check running (`running`), waiting on a person (`waiting`),
 * done (`succeeded`), broken (`failed`), or stopped by an operator or a cancel (`stopped`).
 */
export const STEP_PHASES = ['pending', 'running', 'waiting', 'succeeded', 'failed', 'stopped'] as const;

/** One of `STEP_PHASES`. */
export type StepPhase = (typeof STEP_PHASES)[number];

/** Where a run is in its life: a step's phases, and `cancelled` for a run a person called off. */
export const RUN_PHASES = [...STEP_PHASES, 'cancelled'] as const;

/** One of `RUN_PHASES`. */
export type RunPhase = (typeof RUN_PHASES)[number];

/**
 * A run's state in the list, each run in exactly one: `waiting`, it waits on a person, though something of it may still move;
 * `inFlight`, something of it moves, or it is running and waits on nobody; `onParts`, nothing of it moves and a join of it waits on the
 * runs it split its work into, none of them stopped; `finished`, every other run. What a RunList's
 * `?fieldSelector=status.state…` selects by.
 */
export const RUN_STATES = ['waiting', 'inFlight', 'onParts', 'finished'] as const;

/** One of `RUN_STATES`. */
export type RunState = (typeof RUN_STATES)[number];

/**
 * How a finished run ended: `cancelled`, a person called it off; `undecided`, its work is done and nobody has decided its result;
 * `succeeded`; `pruned`, a prune took it while it was still going (at its gates, waiting on a person, or running), and nobody
 * asked anything of it since; or `failed`, every other end. What a RunList's `?fieldSelector=status.outcome…` selects by.
 */
export const RUN_OUTCOMES = ['succeeded', 'failed', 'cancelled', 'undecided', 'pruned'] as const;

/** One of `RUN_OUTCOMES`. */
export type RunOutcome = (typeof RUN_OUTCOMES)[number];

/**
 * What a step or a run waits on when the wait is a thing's, not a person's (reason `Waiting`): other runs (`run`), the limit on runs in
 * flight (`limit`), the store's pause (`pause`), a
 * person's hold that names no run, which a person alone lifts (`hold`), what must be ready before it starts (`setup`), or the runs a
 * split of it started, which its join waits for (`parts`).
 */
export const WAIT_ON = ['run', 'limit', 'pause', 'hold', 'setup', 'parts'] as const;

/** One of `WAIT_ON`. */
export type WaitOn = (typeof WAIT_ON)[number];

/** Where a duty of a run's setup or teardown stands: still to be done, done, or failed and tried again by itself. */
export const DUTY_STATES = ['pending', 'done', 'failed'] as const;

/** One of `DUTY_STATES`. @public */
export type DutyState = (typeof DUTY_STATES)[number];

/** The phases of a run a program may take a duty in: before its steps start, or once it ended. */
export const DUTY_PHASES = ['setup', 'teardown'] as const;

/** One of `DUTY_PHASES`. */
export type DutyPhase = (typeof DUTY_PHASES)[number];

/**
 * Why a duty asked of its holder is not done: not asked yet (`NotAsked`), asked and not answered (`Asked`), failed (`Failed`), or no
 * program of the factory declares it any more (`HolderGone`). A teardown's duty says one of these.
 */
export const DUTY_REASONS = ['NotAsked', 'Asked', 'Failed', 'HolderGone'] as const;

/** One of `DUTY_REASONS`. @public */
export type DutyReason = (typeof DUTY_REASONS)[number];

/**
 * Why a duty of a run's setup is not done: never made yet (`NotMade`), made once and removed since (`Removed`), what it is made from is
 * gone (`SourceGone`), making it failed (`MakeFailed`), or, of a program's, one of `DUTY_REASONS`.
 */
export const SETUP_REASONS = ['NotMade', 'Removed', 'SourceGone', 'MakeFailed', ...DUTY_REASONS] as const;

/** One of `SETUP_REASONS`. @public */
export type SetupReason = (typeof SETUP_REASONS)[number];

/** Where an ended run's teardown stands: not due yet, kept for a reason a person or a process ends, owed now, or done. */
export const TEARDOWN_STATES = ['waiting', 'kept', 'owed', 'done'] as const;

/** One of `TEARDOWN_STATES`. @public */
export type TeardownState = (typeof TEARDOWN_STATES)[number];

/**
 * Why an ended run's teardown is not done: its delay runs (`NotDue`), something of the run is still to settle (`NotSettled`), a person
 * holds it (`Held`), the server keeps every worktree (`KeepWorktrees`), a person locked it (`Locked`), a process works in it (`InUse`),
 * what is there could not be read (`Unread`), it holds work no branch has (`Unsaved`), removing it failed (`RemoveFailed`), it is ready to
 * go and waits for a duty that was asked (`DutyAsked`), or nothing is left on disk and a duty is still not done (`DutyOwed`).
 */
export const TEARDOWN_REASONS = [
  'NotDue',
  'NotSettled',
  'Held',
  'KeepWorktrees',
  'Locked',
  'InUse',
  'Unread',
  'Unsaved',
  'RemoveFailed',
  'DutyAsked',
  'DutyOwed',
] as const;

/** One of `TEARDOWN_REASONS`. @public */
export type TeardownReason = (typeof TEARDOWN_REASONS)[number];

/** Where a person is asked for an answer (reason `AwaitingAnswer`): by the session itself (`session`), or by the closeout (`closeout`). */
export const ANSWER_VIA = ['session', 'closeout'] as const;

/** One of `ANSWER_VIA`. */
export type AnswerVia = (typeof ANSWER_VIA)[number];

/** The reasons a step can stand in: the feed's codes of a step that are a word it keeps. */
export const STEP_REASONS = [
  'Pending',
  'Waiting',
  'Running',
  'Checking',
  'Paused',
  'AwaitingApproval',
  'AwaitingAnswer',
  'AwaitingRound',
  'AwaitingCondition',
  'AwaitingPart',
  'OverBudget',
  'BudgetExhausted',
  'Unsigned',
  'Denied',
  'Succeeded',
  'CheckPassed',
  'Failed',
  'CheckFailed',
  'UnreadableCloseout',
  'Stopped',
  'Skipped',
  'Omitted',
  'Sent',
  'Unknown',
] as const;

/** One of `STEP_REASONS`. */
export type StepReason = (typeof STEP_REASONS)[number];

/** The reasons a run can stand in. */
export const RUN_REASONS = [
  'Running',
  'Waiting',
  'Succeeded',
  'Failed',
  'Cancelled',
  'AwaitingApproval',
  'AwaitingAnswer',
  'AwaitingRound',
  'AwaitingCondition',
  'AwaitingPart',
  'OverBudget',
  'BudgetExhausted',
  'Unsigned',
  'Denied',
] as const;

/** One of `RUN_REASONS`. */
export type RunReason = (typeof RUN_REASONS)[number];

/** What a check's verdict can be: `passed`, `failed`, `unfinished` (no verdict on the work), `running`, or `unknown`. */
export const CHECK_RESULTS = ['passed', 'failed', 'unfinished', 'running', 'unknown'] as const;

/** One of `CHECK_RESULTS`. */
export type CheckResult = (typeof CHECK_RESULTS)[number];

/**
 * What unblocks a check that did not pass: `recheck`, the machine failed it, so run it again; `retry`, the change failed it, so try the
 * step again, told what the check said; `person`, no step can mend it, so a person does what the check says first.
 */
export const CHECK_UNBLOCKS = ['recheck', 'retry', 'person'] as const;

/** One of `CHECK_UNBLOCKS`. */
export type CheckUnblock = (typeof CHECK_UNBLOCKS)[number];

/**
 * Why a check blocks its step, as Nemia says it where the check's writer gave no reason of its own: `CheckFailed`, it refused the work;
 * `CheckUnfinished`, it did not finish, so it judged nothing; `MachineOutOfMemory`, the machine's memory ran out under it;
 * `CheckOutOfMemory`, its own limit did.
 */
export const CHECK_BLOCKS = ['CheckFailed', 'CheckUnfinished', 'MachineOutOfMemory', 'CheckOutOfMemory'] as const;

/** One of `CHECK_BLOCKS`. */
export type CheckBlock = (typeof CHECK_BLOCKS)[number];

/** Whose memory ran out where the kernel's OOM killer ended a process of a check: the `machine`'s, or the check's own `limit`. */
export const OOM_KILLED_BY = ['machine', 'limit'] as const;

/** One of `OOM_KILLED_BY`. */
export type OomKilledBy = (typeof OOM_KILLED_BY)[number];

/** The kinds of place a run's steps work in, as a step's `place:` says them: a repository (`git`), or a folder. */
export const PLACE_KINDS = ['git', 'folder'] as const;

/** One of `PLACE_KINDS`. */
export type PlaceKind = (typeof PLACE_KINDS)[number];

/**
 * When a step that waits on several is filed, as its `triggerRule:` says it: `all_done_min_one_success`, once every one of them is over
 * and one at least is done, the ones that stopped omitted. Airflow's word for the rule. A step that says none is filed once all are done.
 */
export const TRIGGER_RULES = ['all_done_min_one_success'] as const;

/** One of `TRIGGER_RULES`. */
export type TriggerRule = (typeof TRIGGER_RULES)[number];

/** Why a try was moved behind the one that replaced it: the run's word, a person's mode, a round, a merge, a condition written
 * again, a sending back. */
export const TRY_CAUSES = ['retries', 'signoff', 'continue', 'fresh', 'recheck', 'round', 'merge', 'condition', 'back'] as const;

/** One of `TRY_CAUSES`. */
export type TryCause = (typeof TRY_CAUSES)[number];

/** The kinds a run resolves and a revision is kept for: its workflow folder, each step's agent, each skill, and the factory's rules. */
export const REVISION_KINDS = ['workflow', 'agent', 'skill', 'rules'] as const;

/** One of `REVISION_KINDS`. */
export type RevisionKind = (typeof REVISION_KINDS)[number];

/** A run's word, as `nemia get runs` says it. */
export const RUN_STATUSES = ['running', 'succeeded', 'failed', 'cancelled', 'awaiting approval', 'waiting'] as const;

/** One of `RUN_STATUSES`. */
export type RunStatusWord = (typeof RUN_STATUSES)[number];

/** A step's word, as `nemia get runs` says it. */
export const STEP_STATUSES = [
  'pending',
  'running',
  'blocked',
  'unsigned',
  'checking',
  'verified',
  'unverified',
  'awaiting approval',
  'exhausted',
  'over budget',
  'budget exhausted',
  'denied',
  'failed (check)',
  'failed',
  'stopped',
  'lost',
  'skipped',
  'omitted',
  'sent',
  'joining',
  'part stopped',
  'joined',
] as const;

/** One of `STEP_STATUSES`. */
export type StepStatusWord = (typeof STEP_STATUSES)[number];

/** How a try is taken: continuing the session, in a fresh one, or running the check again. */
export const RETRY_MODES = ['continue', 'fresh', 'recheck'] as const;

/** One of `RETRY_MODES`. */
export type RetryMode = (typeof RETRY_MODES)[number];

/** Where a task stands on the clock. */
export const SPAN_AT = ['unknown', 'queued', 'starting', 'running', 'ended', 'unspawned'] as const;

/** One of `SPAN_AT`. */
export type SpanAt = (typeof SPAN_AT)[number];

/** Which task of a step waits to start: its session, its check, or the install of its packages, which comes before either. */
export const QUEUED_TASKS = ['session', 'check', 'install'] as const;

/** One of `QUEUED_TASKS`. */
export type QueuedTask = (typeof QUEUED_TASKS)[number];

/**
 * What a step under its checks is on: a check's command that runs on this machine, a command of a check that has yet to start, or a
 * condition another writes.
 */
export const CHECKING_ON = ['command', 'start', 'condition'] as const;

/** One of `CHECKING_ON`. */
export type CheckingOn = (typeof CHECKING_ON)[number];

/** How a raise of a step's cap is asked for: with a try, or with a round. */
export const RAISE_BY = ['retry', 'round'] as const;

/** One of `RAISE_BY`. */
export type RaiseBy = (typeof RAISE_BY)[number];

/** How a step signed off, in its closeout. */
export const OUTCOMES = ['done', 'blocked'] as const;

/** One of `OUTCOMES`. */
export type Outcome = (typeof OUTCOMES)[number];

/** How an attempt ended. */
export const ENGINE_OUTCOMES = ['succeeded', 'failed', 'stopped'] as const;

/** One of `ENGINE_OUTCOMES`. */
export type EngineOutcome = (typeof ENGINE_OUTCOMES)[number];

/** Why an attempt ended. */
export const ATTEMPT_ENDS = ['harness', 'lost', 'unstartable', 'operator', 'deadline', 'budget', 'unsigned'] as const;

/** One of `ATTEMPT_ENDS`. */
export type AttemptEnd = (typeof ATTEMPT_ENDS)[number];

/** The last event of a session before a person's words went to it, by its kind. */
export const SAID_AFTER = ['text', 'thinking', 'tool_use', 'tool_result', 'system'] as const;

/** One of `SAID_AFTER`. */
export type SaidAfter = (typeof SAID_AFTER)[number];

/** The streams a check's command printed on, each kept on its own and read on its own (`CheckOutput`). */
export const OUTPUT_STREAMS = ['stdout', 'stderr'] as const;

/** One of `OUTPUT_STREAMS`. */
export type OutputStream = (typeof OUTPUT_STREAMS)[number];

/** Where a session's peak stands against its step's cap. */
export const PEAK_MARKS = ['cap', 'large'] as const;

/** One of `PEAK_MARKS`. */
export type PeakMark = (typeof PEAK_MARKS)[number];

/**
 * Where the mode a try's session ran in came from, beside what it was filed with: the mode filed, its harness's default where none was,
 * or its harness, which ran it in another mode than the one filed.
 */
export const RUNS_IN_BY = ['filed', 'default', 'harness'] as const;

/** One of `RUNS_IN_BY`. */
export type RunsInBy = (typeof RUNS_IN_BY)[number];

/** What an entry of a repository's folder is: a file, a folder, a symbolic link, or anything else, as a repository inside it. */
export const REPOSITORY_ENTRY_KINDS = ['file', 'directory', 'link', 'other'] as const;

/** What the board does with a file a closeout named: shows it as an image, as text, or links it. */
export const ARTIFACT_KINDS = ['image', 'text', 'other'] as const;

/** One of `ARTIFACT_KINDS`. */
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

/**
 * Where a file a step left is: its bytes are there (`kept`), Nemia removed them (`removed`), or they are gone and Nemia did not remove
 * them (`lost`).
 */
export const PRODUCT_STATES = ['kept', 'removed', 'lost'] as const;

/** One of `PRODUCT_STATES`. */
export type ProductState = (typeof PRODUCT_STATES)[number];

/** The states of a file whose bytes are gone. */
export const GONE_STATES = ['removed', 'lost'] as const satisfies readonly ProductState[];

/** Where the before of a file a closeout named is read: another file the same `closeout` named, or the repository at the run's `base`. */
export const BEFORE_FROM = ['closeout', 'base'] as const;

/** One of `BEFORE_FROM`. */
export type BeforeFrom = (typeof BEFORE_FROM)[number];

/** How a step was handed a run's section of its task: waited for, read, or joined, a part the join right before the step waited for. */
export const HANDED_HOW = ['waited', 'read', 'joined'] as const;

/**
 * Where a part of a split stands for the join that waits for it: its run `succeeded`; a person `released` it; it is still `waiting`; or
 * its run `failed`, was `cancelled`, or is `missing`, so it never succeeds without a person.
 */
export const PART_STANDINGS = ['succeeded', 'released', 'waiting', 'failed', 'cancelled', 'missing'] as const;

/** One of `PART_STANDINGS`. */
export type PartStandingWord = (typeof PART_STANDINGS)[number];

/**
 * What the run of a part of a split is on now: `work`, something of it runs on this machine, a session or a check's command; or
 * `condition`, all that is left of what it has started is a condition another writes.
 */
export const PART_ON = ['work', 'condition'] as const;

/** One of `PART_ON`. */
export type PartOn = (typeof PART_ON)[number];

/** One of `HANDED_HOW`. */
export type HandedHow = (typeof HANDED_HOW)[number];

/**
 * What a field of a step's declared output stands for, by its `x-shape` marker (`SHAPES`, question.ts): questions to a person, budgets
 * for the steps after it, parts to start as runs, changes for an applying node to carry out, what the step asks a person for around its
 * gate, a link, or a commit. The board draws each by a widget of its own.
 */
export const FIELD_SHAPES = ['questions', 'budgets', 'parts', 'changes', 'asks', 'link', 'commit'] as const;

/**
 * What a step asks around its gate (`StepAsk`, step-ask.ts): a `wait`, on a run or a card, met when that work succeeds; a `do`, something
 * only a person can do outside Nemia, met when a person says so.
 */
export const STEP_ASK_KINDS = ['wait', 'do'] as const;

/** Where a step's ask stands: open, or met. */
export const STEP_ASK_STATES = ['open', 'met'] as const;

/** What a step's wait names, as the store's kinds say it: a run by its id, or a card by its name. */
export const STEP_ASK_TARGETS = ['Run', 'Card'] as const;

/**
 * What one item of a step's changes asks of what it acts on (`action`): add a card (`create`), edit one's labels and body (`patch`), or
 * remove one that is not started (`delete`), as Kubernetes' verbs name them.
 */
export const CHANGE_ACTIONS = ['create', 'patch', 'delete'] as const;

/** One of `CHANGE_ACTIONS`. */
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];

/** What one item of a step's changes acts on (`kind`), as Kubernetes' resource model names it: a card today. */
export const CHANGE_KINDS = ['Card', 'Proposal'] as const;

/** One of `CHANGE_KINDS`. */
export type ChangeKind = (typeof CHANGE_KINDS)[number];

/**
 * What a card node did to one card of its list, as its record says it: it filed the card (`create`), edited it (`patch`) or removed it
 * (`delete`), or left it and why: `filed` (a card stands already at the name a create gives), `patched` (it already reads so), `gone` (no
 * such card), `own` (the run's own card, which a list never changes), `started` (a run holds it), `written` (written since the
 * step read it), `declined` (the person said no to it at the gate before the node) or `refused`
 * (what the item says is not taken, as a label value the card's factory does not take, so a person files or edits it).
 */
export const CARD_ACTS = [
  'create',
  'patch',
  'delete',
  'filed',
  'patched',
  'gone',
  'own',
  'started',
  'written',
  'declined',
  'refused',
] as const;

/**
 * What a card node did to one definition item (a `Proposal`) of its list, as its record says it: the proposal it filed and the person's
 * yes approved (`approved`), one filed and left waiting for a person (`waiting`), one the person declined (`declined`), one an object
 * moved under (`stale`), one the machinery refused (`refused`), or an item no one answered (`unanswered`).
 */
export const PROPOSAL_ACTS = ['approved', 'waiting', 'declined', 'stale', 'refused', 'unanswered'] as const;

/** One of `PROPOSAL_ACTS`. */
export type ProposalAct = (typeof PROPOSAL_ACTS)[number];

/** One of `CARD_ACTS`. */
export type CardAct = (typeof CARD_ACTS)[number];

/** One of `FIELD_SHAPES`. */
export type FieldShape = (typeof FIELD_SHAPES)[number];

/** One of `STEP_ASK_KINDS`. */
export type StepAskKind = (typeof STEP_ASK_KINDS)[number];

/** One of `STEP_ASK_STATES`. */
export type StepAskState = (typeof STEP_ASK_STATES)[number];

/** One of `STEP_ASK_TARGETS`. */
export type StepAskTarget = (typeof STEP_ASK_TARGETS)[number];

/**
 * Where a part of a step's task came from (`TaskPart`'s `source`, handed.ts): a person (what was asked, approved, answered or said), a
 * step before it, a check's verdict, or the run itself.
 */
export const TASK_SOURCES = ['person', 'step', 'check', 'run'] as const;

/** One of `TASK_SOURCES`. */
export type TaskSource = (typeof TASK_SOURCES)[number];

/** Where a step's told layers were given: its prompt, or its brief. */
export const TOLD_VIA = ['prompt', 'brief'] as const;

/** One of `TOLD_VIA`. */
export type ToldVia = (typeof TOLD_VIA)[number];

/** The conditions the controller says of a templated factory: whether its base holds the template, and whether an upgrade waits. */
export const FACTORY_CONDITION_TYPES = ['Applied', 'ConflictsPending', 'AccessApplied'] as const;

/** One of `FACTORY_CONDITION_TYPES`. */
export type FactoryConditionType = (typeof FACTORY_CONDITION_TYPES)[number];

/** Why a factory's condition is what it is, one word each, as the controller writes them. */
export const FACTORY_CONDITION_REASONS = [
  'NoUpgrade',
  'TemplateInvalid',
  'VersionDrift',
  'AddOnDrift',
  'Rendered',
  'ParamsChanged',
  'ContentChanged',
  'MergeBreaks',
  'VersionUnknown',
  'Upgraded',
  'Merged',
  'UpgradePending',
  'Conflicts',
  'AccessKept',
  'AccessTaken',
  'AccessHandsAGate',
  'AccessUnread',
] as const;

/** One of `FACTORY_CONDITION_REASONS`. */
export type FactoryConditionReason = (typeof FACTORY_CONDITION_REASONS)[number];

/** Whether a factory's condition holds, as Kubernetes words it. */
export const FACTORY_CONDITION_STATUSES = ['True', 'False'] as const;

/** One of `FACTORY_CONDITION_STATUSES`. */
export type ConditionStatus = (typeof FACTORY_CONDITION_STATUSES)[number];

/**
 * The status a condition is written with: Kubernetes' two a factory's conditions take, and `Unknown`, the writer's word for "not decided
 * yet", which leaves what waits on it waiting.
 */
export const WRITTEN_CONDITION_STATUSES = [...FACTORY_CONDITION_STATUSES, 'Unknown'] as const;

/**
 * Why a condition a step waits on is offered to be written by hand: no program of the factory writes it (`Absent`), the program that does
 * is down (`Down`) or has not started (`Pending`), or it has stood Unknown past its hour (`Overdue`). The orchestrator decides it
 * (`conditionByHand`).
 */
export const BY_HAND_REASONS = ['Absent', 'Down', 'Pending', 'Overdue'] as const;

/**
 * Why a condition's write is refused: the writer is a session of the step it writes for (`OwnStep`, a 403: a step never vouches for its
 * own work), the step waits on no condition of that name (`Undeclared`, a 422), or the write speaks of a try the step is not on
 * (`OtherTry`, a 409), or the writer is a program whose `writes:` does not name the condition (`Unwritten`, a 403). Each is a cause
 * code of a `Status` (`CAUSE_CODES`).
 */
export const CONDITION_WRITE_REFUSALS = ['OwnStep', 'Unwritten', 'Undeclared', 'OtherTry'] as const;

/** One of `CONDITION_WRITE_REFUSALS`. */
export type ConditionWriteRefusal = (typeof CONDITION_WRITE_REFUSALS)[number];

/**
 * Why a verb on a run, a start, a try or a store of the run lifecycle is refused where Kubernetes' causes cannot tell two refusals
 * apart: the run's own state (`RunCancelled`, `RunPruned`, `RunHeld`, `RunSucceeded`), another writer winning (`Raced`), what a
 * take-back, a hold, a pause, a forget, a start, an adoption (`Templated`, `Stranded`, `LeftBehind`), an archive, a need and a
 * try each refuse. Each is a cause code of a
 * `Status` (`CAUSE_CODES`).
 */
export const RUN_CAUSES = [
  'RunHeld',
  'RunSucceeded',
  'Raced',
  'NotApproved',
  'HandedOn',
  'NoLoop',
  'NotAsked',
  'NotHeld',
  'Released',
  'Paused',
  'NotPaused',
  'BareNotAllowed',
  'NotATry',
  'InFlight',
  'NotPrunable',
  'NothingToPrune',
  'Untrusted',
  'Unfilled',
  'Unoffered',
  'InUse',
  'Templated',
  'Stranded',
  'LeftBehind',
  'ArchiveTooLarge',
  'NotAnArchive',
  'NoRepository',
  'ByPerson',
  'NotInstalled',
  'TryRunning',
  'NotAllowed',
  'OutsideRun',
  'Busy',
] as const;

/** One of `RUN_CAUSES`. */
export type RunCause = (typeof RUN_CAUSES)[number];

/** What an MCP server's header value is served as: never a value a header is sent with. Sent back, it keeps the stored value. */
export const HEADER_MASK = '********';

/** Where a step's agent came from: its own file's `agent:`, the factory's hire, neither, or both, which a start refuses. */
export const FILL_ORIGINS = ['step', 'factory', 'unfilled', 'refused'] as const;

/** One of `FILL_ORIGINS`. */
export type FillOrigin = (typeof FILL_ORIGINS)[number];

/**
 * Where a setting a session gets came from: the step's own file, the factory's template (the step's line there is written by one of its
 * settings), its agent's file, or neither, the harness's own default.
 */
export const SETTING_ORIGINS = ['step', 'template', 'agent', 'default'] as const;

/** One of `SETTING_ORIGINS`. */
export type SettingOrigin = (typeof SETTING_ORIGINS)[number];

/** What a fence rule does to the call it names: allows it without asking, or denies it. */
export const RULE_VERDICTS = ['allow', 'deny'] as const;

/** One of `RULE_VERDICTS`. */
export type RuleVerdict = (typeof RULE_VERDICTS)[number];

/** How a fence rule names its tool: a tool with a scope (`scoped`), a tool whole (`whole`), or a tool of an MCP server (`server`). */
export const RULE_TOOL_KINDS = ['scoped', 'whole', 'server'] as const;

/** One of `RULE_TOOL_KINDS`. */
export type RuleToolKind = (typeof RULE_TOOL_KINDS)[number];

/** What a step's `checkFailurePolicy:` rule does with a refused check it matches: `FailStep` waits on a person, `Count` is a try. */
export const CHECK_FAILURE_ACTIONS = ['FailStep', 'Count'] as const;

/** One of `CHECK_FAILURE_ACTIONS`. */
export type CheckFailureAction = (typeof CHECK_FAILURE_ACTIONS)[number];

/** How a policy rule reads a check's exit code: it is among the listed codes (`In`), or is not (`NotIn`). */
export const EXIT_CODE_OPERATORS = ['In', 'NotIn'] as const;

/** One of `EXIT_CODE_OPERATORS`. */
export type ExitCodeOperator = (typeof EXIT_CODE_OPERATORS)[number];

/** The five layers of instructions a step's session is told, in the order a person reads them. */
export const TOLD_LAYERS = ['instructions', 'custom', 'folder', 'factory', 'policy'] as const;

/** One of `TOLD_LAYERS`. */
export type ToldLayer = (typeof TOLD_LAYERS)[number];

/** The keys of a step every harness takes, whose source a step's page says; `permissionMode` is the fence word. */
export const COMMON_KEYS = [
  'model',
  'effort',
  'permissionMode',
  'context',
  'memoryRequest',
  'memory',
  'budget',
  'retries',
  'checkMemory',
] as const;

/** The common key that is a harness's fence word, which its own key names (a permission mode, or a sandbox). */
export const FENCE_COMMON_KEY = 'permissionMode' satisfies (typeof COMMON_KEYS)[number];

/** One of `COMMON_KEYS`. */
export type CommonKey = (typeof COMMON_KEYS)[number];

/**
 * What a factory does with a call no role grants: `record` answers it as it always was and keeps it in the Ungranted records; `refuse`
 * answers it 403 and keeps it. A factory with no mode written is at `record`.
 */
export const ACCESS_MODES = ['record', 'refuse'] as const;

/** One of `ACCESS_MODES`. */
export type AccessMode = (typeof ACCESS_MODES)[number];

/**
 * Why the api refuses a call (a 403, a cause code of the `Status`): no role grants it (`Ungranted`), it would grant more than its caller
 * holds (`Escalates`), it mints or retires a credential that signs in `owner` for a caller that is not `owner` (`OwnerCredential`), or
 * it asks of a caller with no user what only a user can do (`NoUser`), or it files what only a person files, an agent's session asking
 * (`PersonOnly`).
 */
export const ACCESS_REFUSALS = ['Ungranted', 'Escalates', 'OwnerCredential', 'NoUser', 'PersonOnly'] as const;

/** One of `ACCESS_REFUSALS`. */
export type AccessRefusal = (typeof ACCESS_REFUSALS)[number];

/**
 * Why a call would be let through or not, as a caller that asks is told (`AccessDecision.reason`): a role bound to it grants the call
 * (`RoleGrants`), or none does and its factory only records such a call (`FactoryRecords`), a user is held to its roles (`NoRole`), the
 * person keeps the call (`PersonKeeps`), a session writes into another factory than its own (`OutsideFactory`) or a factory refuses such a
 * call (`FactoryRefuses`); or the roles or an access mode could not be read (`Unread`).
 */
export const ACCESS_REASONS = [
  'RoleGrants',
  'FactoryRecords',
  'NoRole',
  'PersonKeeps',
  'OutsideFactory',
  'FactoryRefuses',
  'Unread',
] as const;

/** One of `ACCESS_REASONS`. */
export type AccessReason = (typeof ACCESS_REASONS)[number];

/**
 * The runtime's task phases, as Nemia's status says her session's (`NemiaStatus.phase`): the closed set a task's view stands in, held
 * equal to the runtime's `TaskPhase` by the orchestrator's typecheck (`runtime-client.ts`).
 */
export const ENGINE_PHASES = [
  'pending',
  'starting',
  'working',
  'quiescent',
  'needs-human',
  'input-required',
  'idle',
  'restarting',
  'between-attempts',
  'ending',
  'stopping',
  'succeeded',
  'failed',
  'stopped',
] as const;

/** One of `ENGINE_PHASES`. */
export type EnginePhase = (typeof ENGINE_PHASES)[number];

/** The answers a rule at a gate may give unasked: a step approved at its gate, and a step tried again. */
export const RULE_ANSWERS = ['approve', 'retry'] as const;

/** One of `RULE_ANSWERS`. */
export type RuleAnswer = (typeof RULE_ANSWERS)[number];

/** Where a rule for auto came from: the builtin default, or an agent's proposal the person confirmed. */
export const RULE_ORIGINS = ['default', 'proposed'] as const;

/** One of `RULE_ORIGINS`. */
export type RuleOrigin = (typeof RULE_ORIGINS)[number];

/** How many of the steps at their gate an agent's rules in force could ever approve unasked: every one, some, or none. */
export const POLICY_REACHES = ['all', 'some', 'none'] as const;

/** One of `POLICY_REACHES`. */
export type PolicyReachWord = (typeof POLICY_REACHES)[number];

/** Why a condition can never hold at a gate: the step has no check to pass. */
export const NEVER_HOLDS = ['no-check'] as const;

/** One of `NEVER_HOLDS`. */
export type NeverHolds = (typeof NEVER_HOLDS)[number];

/** Who a message of a chat is from: the task's agent, the person, the keeper's quiet marker, or another agent the person allowed. */
export const CHAT_FROM = ['agent', 'person', 'keeper', 'peer'] as const;

/** One of `CHAT_FROM`. */
export type ChatFrom = (typeof CHAT_FROM)[number];

/** Where a tool call of a chat stands: done, at work, failed, not begun, or waiting on the person. */
export const CALL_STATES = ['done', 'running', 'error', 'pending', 'waits'] as const;

/** One of `CALL_STATES`. */
export type CallState = (typeof CALL_STATES)[number];

/** Whether a factory's runs follow the revisions merged since they started (`follow`) or keep those they started on (`pinned`). */
export const REVISIONS_POLICIES = ['follow', 'pinned'] as const;

/** One of `REVISIONS_POLICIES`. */
export type RevisionsPolicy = (typeof REVISIONS_POLICIES)[number];

/** How an MCP server is reached over its url: streamable HTTP, or server-sent events. */
export const MCP_TRANSPORTS = ['http', 'sse'] as const;

/** One of `MCP_TRANSPORTS`. */
export type McpTransport = (typeof MCP_TRANSPORTS)[number];

/** How a local MCP server is reached: the standard input and output of its program, which each session starts for itself. */
export const LOCAL_TRANSPORT = 'stdio' as const;

/** The registries a local MCP server's package is installed from, by the MCP registry's own words. */
export const PACKAGE_REGISTRIES = ['npm'] as const;

/** Where a local MCP server's package stands on this machine: not there yet, ready to start, or stopped until a person looks. */
export const SERVER_INSTALL_PHASES = ['installing', 'installed', 'failed'] as const;

/** One of `SERVER_INSTALL_PHASES`. */
export type ServerInstallPhase = (typeof SERVER_INSTALL_PHASES)[number];

/** The state of an MCP server as its harness reports it, the runtime's own words carried whole. */
export const MCP_STATES = ['connected', 'needs-auth', 'failed', 'pending', 'disabled'] as const;

/** One of `MCP_STATES`. */
export type McpState = (typeof MCP_STATES)[number];

/** Where an MCP server's sign-in stands: none asked, one waiting on the person, or how the last one ended. */
export const SIGN_IN_STATES = ['none', 'waiting', 'connected', 'expired', 'failed'] as const;

/** One of `SIGN_IN_STATES`. */
export type SignInStateWord = (typeof SIGN_IN_STATES)[number];

/** The road a sign-in takes: a code typed at the provider's page (`device`), or an address the person's browser opens (`browser`). */
export const SIGN_IN_ROUTES = ['device', 'browser'] as const;

/** How a sign-out ended: a waiting sign-in was cancelled, or the sign-in a server held was removed. */
export const SIGN_IN_ENDINGS = ['cancelled', 'signed-out'] as const;

/**
 * Where a definition — a Workflow, an Agent, a Skill — is read from, in the order a factory looks a name up: the factory's own tree
 * (`factory`, the folder a factory made from a template keeps in the store), the repository (`repo`), the person's library (`user`),
 * or what Nemia builds in (`builtin`). A break of `nemia/v1` done at once while the owner's board, client and MCP port
 * are its only clients (`packages/objects/CLAUDE.md`): the retired spelling is on the glossary's Origin row.
 */
export const DEFINITION_ORIGINS = ['factory', 'repo', 'user', 'builtin'] as const;

/** One of `DEFINITION_ORIGINS`. */
export type DefinitionOrigin = (typeof DEFINITION_ORIGINS)[number];

/**
 * Where an agent file the store knows of was found: a repository a factory names, your library, the folder a harness keeps its user's own
 * agents in, or the folder `?path=` names.
 */
export const AGENT_SOURCE_PLACES = ['repository', 'library', 'harness', 'path'] as const;

/** One of `AGENT_SOURCE_PLACES`. */
export type AgentSourcePlace = (typeof AGENT_SOURCE_PLACES)[number];

/**
 * What a node of a workflow is, the word its file writes as `kind:` and its graph serves: a step, a condition that routes, a
 * node that starts a run of another workflow, a card node that sends the run's card back to the inbox, a command run with no
 * session, a wait node that runs nothing and passes when its conditions are True, or a join that runs nothing and passes when each run its
 * split started succeeded or was released.
 */
export const NODE_KINDS = ['step', 'condition', 'workflow', 'card', 'command', 'wait', 'join'] as const;

/** One of `NODE_KINDS`. */
export type NodeKind = (typeof NODE_KINDS)[number];

/** What an edge of a workflow's graph says: a wait (`after`), a handoff consumed, a loop back, or a condition's route. */
export const EDGE_KINDS = ['after', 'consumes', 'loop', 'route'] as const;

/** One of `EDGE_KINDS`. */
export type EdgeKind = (typeof EDGE_KINDS)[number];

/**
 * How a refused write's definition changes instead: at the store's library (`/api/skills`, `/api/agents`, `/api/workflows`, in no
 * namespace), the factory's own way, or, for a definition of a repository, that repository, by a commit there. A break done at once, as
 * `packages/objects/CLAUDE.md` allows: the library's way was the namespace `default`.
 */
export const WRITE_WAYS = ['library', 'factory', 'repository'] as const;

/** One of `WRITE_WAYS`. */
export type WriteWay = (typeof WRITE_WAYS)[number];

/**
 * The reason of a `Status`, as Kubernetes' `meta/v1` `StatusReason` words it: one class of refusal for each HTTP status, and Nemia's
 * three 502s (`WriteFailed`, `ReadFailed`, `Unjudged`), which Kubernetes has none for. `AlreadyExists` is a 409 beside `Conflict`.
 */
export const STATUS_REASONS = [
  'BadRequest',
  'Unauthorized',
  'Forbidden',
  'NotFound',
  'Conflict',
  'AlreadyExists',
  'Gone',
  'RequestEntityTooLarge',
  'NotAcceptable',
  'UnsupportedMediaType',
  'Invalid',
  'InternalError',
  'WriteFailed',
  'ReadFailed',
  'Unjudged',
] as const;

/** One of `STATUS_REASONS`. */
export type StatusReason = (typeof STATUS_REASONS)[number];

/** The cause types of Kubernetes' `meta/v1` `StatusCause`: a field that is required, invalid, unsupported, duplicate or not found. */
export const KUBERNETES_CAUSES = [
  'FieldValueRequired',
  'FieldValueInvalid',
  'FieldValueNotSupported',
  'FieldValueDuplicate',
  'FieldValueNotFound',
] as const;

/**
 * Nemia's cause codes for a write of a definition refused where it was sent: the library's change is in the library, the factory's in
 * the factory, a repository's in the repository.
 */
export const WRITE_WAY_CAUSES = ['ChangeInLibrary', 'ChangeInFactory', 'ChangeInRepository'] as const;

/**
 * The kinds a factory adds from the store's library by name: the agents and the servers. An add is a live reference, its kind and its
 * name, but for a local MCP server, a program the factory's steps start, which is added as a copy. A workflow is added by `nemia edit
 * factories/<factory>`, the factory's `workflows`, and is no add of this record. A skill is a row of the factory's skill list
 * (`SkillUse`).
 */
export const LIBRARY_ADD_KINDS = ['Agent', 'McpServer'] as const;

/** One of `LIBRARY_ADD_KINDS`. */
export type LibraryAddKind = (typeof LIBRARY_ADD_KINDS)[number];

/**
 * What an add of a library item is in its factory: `resolved`, the library holds it and nothing of the factory's comes first;
 * `shadowed`, the factory's own tree or its repository holds the name too, and wins it; `missing`, the library holds it no longer;
 * `behind`, a local MCP server the factory does not run as the library holds it now, until it is added again.
 */
export const LIBRARY_ADD_STATES = ['resolved', 'shadowed', 'missing', 'behind'] as const;

/** One of `LIBRARY_ADD_STATES`. */
export type LibraryAddStateWord = (typeof LIBRARY_ADD_STATES)[number];

/** How a file a run's branch changed differs from the base, as a gate that lists files says it: a rename is a removal and an addition. */
export const GATE_FILE_CHANGES = ['modified', 'removed', 'added'] as const;

/** The answers a file listed at a gate takes. */
export const GATE_FILE_ANSWERS = ['accept', 'decline'] as const;

/** Where a gate's budgets come from: the gated step's proposal, before the approval; the approval's caps, after it. */
export const GATE_BUDGETS_FROM = ['proposed', 'approved'] as const;

/** One of `GATE_BUDGETS_FROM`. */
export type GateBudgetsFrom = (typeof GATE_BUDGETS_FROM)[number];

/**
 * Why nobody judged a call a harness refused: its safety check does not run for the session (`NoCheckInSession`), gave no verdict on the
 * call, as in an outage (`NoVerdict`), the call needed a person in the check's place and none could be asked (`NobodyToAsk`), or a word
 * of the harness this version does not know (`Unknown`). The runtime's own words (`UncheckedReason`, `agent-runtime`), which this
 * package never imports, so the orchestrator holds the two sets equal.
 */
export const UNCHECKED_REASONS = ['NoCheckInSession', 'NoVerdict', 'NobodyToAsk', 'Unknown'] as const;

/** One of `UNCHECKED_REASONS`. */
export type UncheckedReason = (typeof UNCHECKED_REASONS)[number];

/**
 * The reasons an Event is served under: the feed's codes, in its table's order (`REASONS`, agent-orchestrator's `src/feed/reason.ts`),
 * `Unknown` among them, the word a line whose reason this `nemia` does not know is served as.
 */
export const EVENT_REASONS = [
  'Running',
  'Succeeded',
  'Failed',
  'Cancelled',
  'AwaitingApproval',
  'AwaitingAnswer',
  'AwaitingRound',
  'AwaitingCondition',
  'AwaitingPart',
  'Removed',
  'Pending',
  'Waiting',
  'Checking',
  'CheckPassed',
  'CheckFailed',
  'Denied',
  'BudgetExhausted',
  'OverBudget',
  'Stopped',
  'Skipped',
  'Omitted',
  'Sent',
  'Paused',
  'Unsigned',
  'UnreadableCloseout',
  'ToolDenied',
  'ToolUnchecked',
  'Approved',
  'CancelAsked',
  'HoldPut',
  'HoldLifted',
  'AssigneePut',
  'AssigneeGivenBack',
  'AssigneeLapsed',
  'SpawnFailed',
  'SessionLost',
  'ClosedOut',
  'RevisionsBehind',
  'Unknown',
  'DaemonStarted',
  'StorePaused',
  'StoreResumed',
  'NotReady',
  'Ready',
  'NemiaOutdated',
  'NemiaCurrent',
  'ConflictsPending',
  'ConflictsSettled',
  'AddsMissing',
  'AddsResolved',
  'TriggersClash',
  'ClashSettled',
  'CardWaitStalled',
  'CardWaitFreed',
  'LeftEnded',
  'NemiaUnkept',
  'Ungranted',
  'Declined',
  'Applied',
  'NotApplied',
  'ApprovalLapsed',
  'RunStarted',
  'RunWaiting',
  'RunSucceeded',
  'RunFailed',
  'RunCancelled',
  'StepStarted',
  'StepSignedOff',
  'StepCheckPassed',
  'StepCheckFailed',
  'StepSentBack',
] as const;

/** One of `EVENT_REASONS`. */
export type EventReason = (typeof EVENT_REASONS)[number];

/** What an Event is about: a run, one of its steps, a daemon that took the store, the store itself, a factory, or a proposal. */
export const INVOLVED_KINDS = ['Run', 'Step', 'Daemon', 'Store', 'Factory', 'Proposal'] as const;

/** One of `INVOLVED_KINDS`. */
export type InvolvedKind = (typeof INVOLVED_KINDS)[number];

/** How serious an Event is, as Kubernetes types one: routine news, or something gone wrong. */
export const EVENT_TYPES = ['Normal', 'Warning'] as const;

/** One of `EVENT_TYPES`. */
export type EventType = (typeof EVENT_TYPES)[number];

/**
 * Whose deed an Event is: the tick's judgement, the runtime's journal, a person's verb, a daemon that took the store, or the api's
 * judgement of a call.
 */
export const EVENT_SOURCES = ['tick', 'runtime', 'person', 'daemon', 'api'] as const;

/** One of `EVENT_SOURCES`. */
export type EventSource = (typeof EVENT_SOURCES)[number];

/** Who an Event waits on, where it waits on someone: a person. */
export const EVENT_WAITS = ['person'] as const;

/** One of `EVENT_WAITS`. */
export type EventWaits = (typeof EVENT_WAITS)[number];

/** Who declares a field of a step's merged output: its agent, or the step itself. */
export const OUTPUT_DECLARERS = ['agent', 'step'] as const;

/** One of `OUTPUT_DECLARERS`. */
export type OutputDeclarerBy = (typeof OUTPUT_DECLARERS)[number];

/** The types a setting may be declared with, by a workflow's page or a template's manifest. */
export const SETTING_TYPES = ['string', 'number', 'boolean'] as const;

/** One of `SETTING_TYPES`. */
export type SettingType = (typeof SETTING_TYPES)[number];

/**
 * What of a factory reads a setting: a step of a workflow, a workflow's page (its machine needs), and, filled where its template is
 * rendered, an agent, a program or the factory itself (its hires, triggers, labels, instruction and rules).
 */
export const SETTING_READERS = ['step', 'workflow', 'agent', 'program', 'factory'] as const;

/** The parts a read of one factory answers beside it, by its `include`: its settings, each with what reads it (`status.settings`). */
export const FACTORY_INCLUDES = ['settings'] as const;

/** One of `SETTING_READERS`. */
export type SettingReaderKind = (typeof SETTING_READERS)[number];

/**
 * What a watch of a list says, in Kubernetes' words: an object it holds that the watcher was not sent (`ADDED`), one sent that changed
 * (`MODIFIED`), one sent that it no longer holds (`DELETED`), and a mark that every change up to a `resourceVersion` was sent
 * (`BOOKMARK`), the first of which ends the initial state; and why a watch that failed ends (`ERROR`), its last event.
 */
export const WATCH_EVENT_TYPES = ['ADDED', 'MODIFIED', 'DELETED', 'BOOKMARK', 'ERROR'] as const;

/** One of `WATCH_EVENT_TYPES`. */
export type WatchEventType = (typeof WATCH_EVENT_TYPES)[number];

/** What a resource of the api can be asked, in Kubernetes' words, as discovery says them (`APIResource`). */
export const RESOURCE_VERBS = ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete'] as const;

/** One of `RESOURCE_VERBS`. */
export type ResourceVerb = (typeof RESOURCE_VERBS)[number];

/**
 * Where a proposal stands: waiting on an approval, approved and not yet applied (at its run's end), applying (an apply claimed it and is
 * writing its objects), applied as a new revision, declined by the person, stale (an object moved since it was read), dropped (its run
 * called off), or failed midway.
 */
export const PROPOSAL_PHASES = ['waiting', 'approved', 'applying', 'applied', 'declined', 'stale', 'dropped', 'failed'] as const;

/** One of `PROPOSAL_PHASES`. */
export type ProposalPhase = (typeof PROPOSAL_PHASES)[number];

/** The phases of a proposal put aside or failed: its objects were never written as proposed (`countedAgainst` counts none for them). */
export const PROPOSAL_PUT_ASIDE: readonly ProposalPhase[] = ['declined', 'stale', 'dropped', 'failed'];

/** The phases of a proposal that has not applied yet and may still: it waits, is approved, or is being written. */
export const PROPOSAL_NOT_YET_APPLIED: readonly ProposalPhase[] = ['waiting', 'approved', 'applying'];

/** What a person may do to a proposal in a phase: approve it, decline it, or undo it once applied. */
export type ProposalOffers = { readonly approve: boolean; readonly decline: boolean; readonly undo: boolean };

/**
 * What a person may do to a proposal in each phase (`PROPOSAL_OFFERS`): approve it or decline it while it waits, decline it while it
 * stands approved, undo it once applied, and nothing in any other phase. The orchestrator's machine test holds it equal to the
 * proposal's moves.
 */
export const PROPOSAL_OFFERS: Readonly<Record<ProposalPhase, ProposalOffers>> = {
  waiting: { approve: true, decline: true, undo: false },
  approved: { approve: false, decline: true, undo: false },
  applying: { approve: false, decline: false, undo: false },
  applied: { approve: false, decline: false, undo: true },
  declined: { approve: false, decline: false, undo: false },
  stale: { approve: false, decline: false, undo: false },
  dropped: { approve: false, decline: false, undo: false },
  failed: { approve: false, decline: false, undo: false },
};

/** When an approved proposal applies: at approval, or at the successful end of the run that proposed it. */
export const APPLY_AT = ['approval', 'run-end'] as const;

/** One of `APPLY_AT`. */
export type ApplyAt = (typeof APPLY_AT)[number];

/** What a proposal does to one object, Kubernetes' verbs for a write: makes it, writes it, or removes it. */
export const CHANGE_VERBS = ['create', 'update', 'delete'] as const;

/** One of `CHANGE_VERBS`. */
export type ChangeVerb = (typeof CHANGE_VERBS)[number];

/** What one change does to access, as the machinery computes it: reaches further, reaches less, or leaves it as it was. */
export const ACCESS_CHANGES = ['widens', 'narrows', 'same'] as const;

/** One of `ACCESS_CHANGES`. */
export type AccessChange = (typeof ACCESS_CHANGES)[number];

/** How the api answered a write it recorded: `Success` for a 2xx status, `Failure` for any other. */
export const AUDIT_OUTCOMES = ['Success', 'Failure'] as const;

/** One of `AUDIT_OUTCOMES`. */
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/** What happened to a file changed outside Nemia: it is new, it holds something else, or it is gone. */
export const OUTSIDE_FILE_CHANGES = ['added', 'changed', 'removed'] as const;

/** One of `OUTSIDE_FILE_CHANGES`. */
export type OutsideFileChange = (typeof OUTSIDE_FILE_CHANGES)[number];

/**
 * Who calls the api: a user (by a standing token that signs it in, or the user `owner` for an in-process program, which presents none),
 * or an agent (by its session's token).
 */
export const CALLER_KINDS = ['user', 'agent'] as const;

/** One of `CALLER_KINDS`. */
export type CallerKind = (typeof CALLER_KINDS)[number];

/**
 * Who approved a proposal: a user outright (`person`, the word the record keeps, its `user` naming who), or an agent under a
 * rule a user confirmed.
 */
export const APPROVED_BY = ['person', 'rule'] as const;

/** One of `APPROVED_BY`. */
export type ApprovedBy = (typeof APPROVED_BY)[number];

/** The kinds a proposal carries: a factory's definitions and wiring, never what is the person's (its volumes, its template). */
export const PROPOSABLE_KINDS = [
  'Workflow',
  'Agent',
  'Skill',
  'Hire',
  'McpServer',
  'Factory',
  'LibraryAdd',
  'Role',
  'RoleBinding',
] as const;

/** What a binding's `roleRef` names: a factory's Role, or a store-wide ClusterRole. */
export const ROLE_REF_KINDS = ['Role', 'ClusterRole'] as const;

/**
 * Where an object of access comes from: Nemia's own (`builtin`, served read-only), written by the person (`user`), or shipped by the
 * template a factory was made from and kept from its tree (`template`).
 */
export const ROLE_ORIGINS = ['builtin', 'user', 'template'] as const;

/** One of `PROPOSABLE_KINDS`. */
export type ProposableKind = (typeof PROPOSABLE_KINDS)[number];

/**
 * Why a call is refused where the caller may not make it: a proposal's (a 403), or a run step's that is not waiting (`NotWaiting`, a
 * 409: an approval, retry, round, acceptance or merge of a step that does not wait for it). A proposal's: an approval refused
 * (`proposalApproval`), a proposal in another factory than the caller's (`mayPropose`; `OtherFactory` says an upload link sent to another
 * factory's files, and an export link read for another factory, too), an approval the caller's roles do not grant
 * (`Ungranted`), or one that would grant a Role or a binding past what the caller holds (`Escalates`).
 */
export const PROPOSAL_REFUSALS = ['NotWaiting', 'OtherFactory', 'OwnAgent', 'Ungranted', 'NoRule', 'Escalates'] as const;

/** One of `PROPOSAL_REFUSALS`. */
export type ProposalRefusal = (typeof PROPOSAL_REFUSALS)[number];

/**
 * Why the api's write guard refuses a write before its body is read (a 403, a cause code of the `Status`): addressed to a name that is not
 * this machine (`OtherHost`), or made by a page on another site (`OtherSite`). A body not sent as JSON is the 415's, which needs no word.
 */
export const GUARD_REFUSALS = ['OtherHost', 'OtherSite'] as const;

/** One of `GUARD_REFUSALS`. */
export type GuardRefusal = (typeof GUARD_REFUSALS)[number];

/**
 * The types a `Table`'s column says its cells are, as Kubernetes' server-side printing names them (`meta.k8s.io/v1`
 * `TableColumnDefinition.type`, the OpenAPI types).
 */
export const TABLE_COLUMN_TYPES = ['string', 'integer', 'number', 'boolean', 'date'] as const;

/** One of `TABLE_COLUMN_TYPES`. */
export type TableColumnType = (typeof TABLE_COLUMN_TYPES)[number];

/**
 * Why a presented token is refused (a 401): the store never minted it, its session's try is no longer live, the route needs a token and
 * the request presented none, or the route (the MCP port) needs a standing token that signs in a user (`UserTokenRequired`) and was
 * presented a session's, or the token is a standing one whose expiry has passed (`TokenExpired`). A cause code of the `Status`.
 */
export const TOKEN_REFUSALS = ['UnknownToken', 'SessionEnded', 'TokenRequired', 'UserTokenRequired', 'TokenExpired'] as const;

/** One of `TOKEN_REFUSALS`. */
export type TokenRefusal = (typeof TOKEN_REFUSALS)[number];

/**
 * Why a say or a chat turn is refused where a field alone does not tell: the run was cancelled (`RunCancelled`) or pruned (`RunPruned`),
 * so nothing more is filed; the step has no session, between tries (`NoSession`), so say it once it runs; an
 * interrupt was not delivered (`Unsent`), so ask again. A cause code of the `Status`.
 */
export const SESSION_REFUSALS = ['RunCancelled', 'RunPruned', 'NoSession', 'Unsent'] as const;

/** One of `SESSION_REFUSALS`. */
export type SessionRefusal = (typeof SESSION_REFUSALS)[number];

/**
 * Why a daemon verb is refused where a field alone does not tell: another process holds the store (`StoreHeld`), no daemon ticks the
 * store where one was named or awaited (`NotTicking`), the service did not come up (`ServiceFailed`), or a source tree acts on a store an
 * installed release runs (`InstalledStore`). A cause code of the `Status`.
 */
export const DAEMON_REFUSALS = ['StoreHeld', 'NotTicking', 'ServiceFailed', 'InstalledStore'] as const;

/** One of `DAEMON_REFUSALS`. */
export type DaemonRefusal = (typeof DAEMON_REFUSALS)[number];

/**
 * The runtime's own refusal reasons, served as a cause's code where a call the runtime refuses answers a `Status`: the words of
 * `REFUSAL_REASONS` in `agent-runtime`, which this package never imports, so the orchestrator holds the two sets equal.
 */
export const RUNTIME_REFUSALS = [
  'UnknownTask',
  'UnknownBody',
  'NoAccountSignIn',
  'WrongState',
  'Held',
  'NoneWaiting',
  'FiledTwice',
  'Unsupported',
  'BadArgument',
  'MalformedId',
  'NoSocket',
  'NotStarted',
  'Empty',
  'Credential',
  'Spaced',
  'Unreadable',
  'Elsewhere',
  'Denied',
  'NoCode',
  'NoState',
] as const;

/** One of `RUNTIME_REFUSALS`. */
export type RuntimeRefusal = (typeof RUNTIME_REFUSALS)[number];

/**
 * What a cause of a `Status` says (its `reason`): Kubernetes' cause types, then Nemia's codes where those cannot tell two refusals
 * apart that a caller must handle differently (`packages/objects/CLAUDE.md`). `Ungranted` and `Escalates` are in both
 * `PROPOSAL_REFUSALS` and `ACCESS_REFUSALS`; no word is listed twice.
 */
export const CAUSE_CODES = [
  ...KUBERNETES_CAUSES,
  ...WRITE_WAY_CAUSES,
  ...TOKEN_REFUSALS,
  ...SESSION_REFUSALS,
  ...PROPOSAL_REFUSALS,
  ...GUARD_REFUSALS,
  ...RUNTIME_REFUSALS,
  ...CONDITION_WRITE_REFUSALS,
  ...DAEMON_REFUSALS,
  'Reserved',
  ...RUN_CAUSES,
  'OwnerCredential',
  'NeedUnmet',
  'NoUser',
  'PersonOnly',
  'LinkLeaves',
  'AddOnMoved',
  'AnswerTooLong',
] as const;

/** One of `CAUSE_CODES`. */
export type CauseCode = (typeof CAUSE_CODES)[number];

/** The kinds the api serves as objects, each with its object Schema, its `<Kind>List` and its get endpoint here. */
export const KINDS = [
  'Run',
  'Card',
  'Factory',
  'McpServer',
  'Schedule',
  'Trigger',
  'Hire',
  'LibraryAdd',
  'SkillUse',
  'Volume',
  'Workflow',
  'Agent',
  'Skill',
  'Template',
  'AddOn',
  'Place',
  'Program',
  'UngrantedCall',
  'User',
  'Subscription',
  'Event',
  'Proposal',
  'Role',
  'ClusterRole',
  'RoleBinding',
  'ClusterRoleBinding',
  'Catalog',
] as const;
export type Kind = (typeof KINDS)[number];

/**
 * The states of a task's lifecycle, the runtime's (`STATES`, agent-runtime's lifecycle.ts), in its table's order: what a step's path says
 * a task was in at each entry of its journal. Held equal to the runtime's by the api's step reads' test.
 */
export const LIFECYCLE_STATES = [
  'submitted',
  'starting',
  'working',
  'input-required',
  'stopping',
  'ending',
  'completed',
  'failed',
  'canceled',
] as const;

/** One of `LIFECYCLE_STATES`. */
export type LifecycleState = (typeof LIFECYCLE_STATES)[number];

/** Who said an event of a session's conversation (`TranscriptEvent['role']`, agent-runtime's seam.ts): a tool's result is `user`. */
export const TRANSCRIPT_ROLES = ['assistant', 'user', 'system'] as const;

/** One of `TRANSCRIPT_ROLES`. */
export type TranscriptRole = (typeof TRANSCRIPT_ROLES)[number];

/**
 * Where a `user` event's words came from, as the harness said it: the runtime's `ORIGIN_KINDS` (agent-runtime's seam.ts, the Agent SDK's
 * words) and `unknown`, which the runtime reads a word it has not named as (`originOf`).
 */
export const TRANSCRIPT_ORIGINS = [
  'human',
  'channel',
  'peer',
  'task-notification',
  'coordinator',
  'unclassified',
  'observer',
  'auto-continuation',
  'observer-activity',
  'unknown',
] as const;

/** One of `TRANSCRIPT_ORIGINS`. */
export type TranscriptOrigin = (typeof TRANSCRIPT_ORIGINS)[number];

/**
 * The label of a command `nemia decide` offers on a run awaiting a person (`DecideCommand`, decide.ts): merge it, drop it, read it,
 * refresh, approve, send back, answer, forget it.
 */
export const DECIDE_LABELS = ['merge it', 'drop it', 'read it', 'refresh', 'approve', 'send back', 'answer', 'forget it'] as const;
export type DecideLabel = (typeof DECIDE_LABELS)[number];

/** Which of its three the lesson line of a decision is (`Lesson`, decide.ts): written where the next agent reads, nothing, or not known. */
export const LESSON_STATES = ['written', 'nothing', 'unknown'] as const;
export type LessonState = (typeof LESSON_STATES)[number];

/** What still finishes under a pause: a step's session or its check. */
export const FINISHING_KINDS = ['session', 'check'] as const;
export type FinishingKind = (typeof FINISHING_KINDS)[number];

/** The name of the need for the machine's wall: a run waits on it, and the readiness read lists it, by this name. */
export const WALL_NEED = 'wall';

/** Whether the machine walls its sessions, or cannot (`missing`). */
export const WALL_STATES = ['walls', 'missing'] as const;
export type WallState = (typeof WALL_STATES)[number];

/** Where the daemon's log is kept: systemd's journal, or a file. */
export const DAEMON_LOG_SOURCES = ['journal', 'file'] as const;

/** What a pause at once cuts: a step's session or its check. */
export const INTERRUPT_KINDS = ['session', 'check'] as const;
export type InterruptKind = (typeof INTERRUPT_KINDS)[number];

/** The kind of a metric of the process, in Effect's own words for it. */
export const METRIC_TYPES = ['Counter', 'Frequency', 'Gauge', 'Histogram', 'Summary'] as const;
export type MetricType = (typeof METRIC_TYPES)[number];

/** Where the store's daemon stands: none, a file that does not read, stopped, gone, stalled, or `ticking`, the one moving the runs. */
export const DAEMON_KINDS = ['none', 'unreadable', 'stopped', 'gone', 'stalled', 'ticking'] as const;
export type DaemonKind = (typeof DAEMON_KINDS)[number];

/** What the api's process table says of the daemon's pid: the same process, another, not known, or gone. */
export const DAEMON_IDENTITIES = ['same', 'other', 'unknown', 'gone'] as const;
export type DaemonIdentity = (typeof DAEMON_IDENTITIES)[number];

/** Where the subscription's quota stands as the board is given it, each said in `Quota`'s note. */
export const QUOTA_STATES = ['fresh', 'asking', 'no-plan', 'unanswered', 'no-claude', 'timeout', 'failed', 'unknown'] as const;
export type QuotaState = (typeof QUOTA_STATES)[number];

/** The ranges the system's series are read over, and the span of a point in each. */
export const SERIES_RANGES = ['24h', '7d', '30d', 'all'] as const;
export type SeriesRange = (typeof SERIES_RANGES)[number];
export const SERIES_SPANS = ['minute', 'hour', 'day'] as const;
export type SeriesSpan = (typeof SERIES_SPANS)[number];

/** What the flow numbers' rows go by. */
export const STATS_BY = ['agent', 'step', 'factory', 'workflow', 'repo'] as const;
export type StatsBy = (typeof STATS_BY)[number];

/**
 * The views `GET /api/stats` answers: the whole read (`all`, the default), a light `headline`, `factories` (every factory side by side),
 * one for each Stats tab, and `idle`, how long each factory sat idle and why.
 */
export const STATS_VIEWS = ['all', 'headline', 'overview', 'factories', 'steps', 'agents', 'skills', 'checks', 'idle'] as const;
export type StatsView = (typeof STATS_VIEWS)[number];

/**
 * What a factory is doing, as its idle time counts it: at work (`busy`), or idle for one reason: Nemia keeps its work back (`held`), a run
 * asks something of a person (`person`), what is open waits on something else (`outside`), or nothing is open (`empty`).
 */
export const STATS_ACTIVITIES = ['busy', 'held', 'person', 'outside', 'empty'] as const;
export type StatsActivity = (typeof STATS_ACTIVITIES)[number];

/**
 * The rules that work out an Insight of the Stats overview: an agent refused more calls, runs taking longer, a step's checks failing,
 * one call refused often.
 */
export const STATS_INSIGHT_RULES = ['agent-blocked-more', 'runs-slower', 'checks-fail', 'call-blocked-often'] as const;
export type StatsInsightRule = (typeof STATS_INSIGHT_RULES)[number];

/** What an Insight is of: access (calls refused), speed (time taken) or quality (checks refusing). */
export const STATS_INSIGHT_KINDS = ['access', 'speed', 'quality'] as const;
export type StatsInsightKind = (typeof STATS_INSIGHT_KINDS)[number];

/**
 * What a long-lived session the stats count is, by its token: a factory's or Nemia's own `agent`, a factory's `program`, or a `task` filed
 * with no token of the store's.
 */
export const STATS_SESSION_KINDS = ['agent', 'program', 'task'] as const;
export type StatsSessionKind = (typeof STATS_SESSION_KINDS)[number];

/** What an Insight offers to do: see the runs or the checks (links), review an agent's access, or allow one call (the page wires these). */
export const STATS_INSIGHT_ACTIONS = ['see-runs', 'see-checks', 'review-access', 'allow'] as const;
export type StatsInsightAction = (typeof STATS_INSIGHT_ACTIONS)[number];

/**
 * The events of the feed's stream: `opened`, the first, sent the moment it opens so a proxy hands its head on, which every reader skips; a
 * line's, by what it is about (`store`, `daemon`, `factory`, `proposal`, `step`, `removed`, `run`); a person's ask the run has not picked
 * up (`asked`), which is no line; where it has read to (`bookmark`); a label query's
 * hint (`hint`); a read that failed and the read after it (`unreadable`, `readable`); and a cursor that expired, the stream
 * starting again from the feed's end (`expired`).
 */
export const FEED_STREAM_EVENTS = [
  'opened',
  'store',
  'daemon',
  'factory',
  'proposal',
  'step',
  'removed',
  'run',
  'asked',
  'bookmark',
  'hint',
  'unreadable',
  'readable',
  'expired',
] as const;
export type FeedStreamEventName = (typeof FEED_STREAM_EVENTS)[number];

/** The events of the feed's stream that carry a line, each named by what the line is about. */
export const FEED_LINE_EVENTS = [
  'store',
  'daemon',
  'factory',
  'proposal',
  'step',
  'removed',
  'run',
] as const satisfies readonly FeedStreamEventName[];
export type FeedLineEventName = (typeof FEED_LINE_EVENTS)[number];

/**
 * The name of the board's cookie that holds one of the person's tokens: set HttpOnly by `POST /api/session` from a token the person
 * pasted, sent by the browser on every request of the board's, and read by the api as the request's token where it presents no bearer.
 */
export const TOKEN_COOKIE = 'nemia-token';

/**
 * The name of the header a script sets, which no HTML form sends: a page of another origin cannot set it without the browser asking the
 * api first (a CORS preflight), and the api answers no such question. The board sends it, `XMLHttpRequest`, on a form of files it writes
 * by its cookie (a file uploaded for a start), and the api's write guard lets that form pass by it alone.
 */
export const SCRIPTED_HEADER = 'x-requested-with';

/** What `POST /api/session` and `DELETE /api/session` did to the board's cookie: set it, or cleared it. */
export const SESSION_COOKIE_STATES = ['set', 'cleared'] as const;

/** One of `SESSION_COOKIE_STATES`. */
export type SessionCookieState = (typeof SESSION_COOKIE_STATES)[number];

/**
 * What a need's check said of it (`needStateOf`, agent-orchestrator's src/needs/needs.ts): exit 0 is `met`, any other exit `missing`,
 * and a check that did not answer in its time, or whose shell did not start, `unknown` — never missing, so it holds no run.
 */
export const NEED_STATES = ['met', 'missing', 'unknown'] as const;

/** One of `NEED_STATES`. */
export type NeedState = (typeof NEED_STATES)[number];

/**
 * A piece of the readiness read's state: a need's (`NEED_STATES`), or `inactive`, a harness nobody activated and nothing runs on — no
 * factory's workflow names it and it is not the default — shown with what activates it, and never counted against `ready`.
 */
export const READINESS_STATES = [...NEED_STATES, 'inactive'] as const;

/** One of `READINESS_STATES`. */
export type ReadinessState = (typeof READINESS_STATES)[number];

/**
 * The kinds of address a bind is told as (`addressKind`, agent-orchestrator's src/service/address.ts): this machine alone, every
 * interface, a private network's (RFC 1918), a carrier-grade or Tailscale network's (100.64.0.0/10), a link's own, an IPv6 private
 * network's (fc00::/7), and any other.
 */
export const ADDRESS_KINDS = ['loopback', 'wildcard', 'private', 'shared', 'link-local', 'unique-local', 'public'] as const;

/** One of `ADDRESS_KINDS`. */
export type AddressKind = (typeof ADDRESS_KINDS)[number];

/**
 * The areas of the readiness read, each piece in one: a harness's install and sign-in, the service and its linger, the bind, the machine
 * (cgroup v2, `systemd --user`, the tools folder on PATH), a place's need (the git identity), a workflow's need, a factory's repository's
 * need (its toolchain), the factories, the release, and the client's own pieces a laptop adds (its context reaches the server, the
 * server takes its token).
 */
export const READINESS_AREAS = [
  'harness',
  'service',
  'bind',
  'machine',
  'place',
  'workflow',
  'repository',
  'factory',
  'release',
  'client',
] as const;

/** One of `READINESS_AREAS`. */
export type ReadinessArea = (typeof READINESS_AREAS)[number];

/**
 * What a missing piece of the readiness read costs, which the piece declares (`cost`): a run waits on it (`run`: a harness not signed
 * in, a place's or a workflow's need, no factory, a server the client cannot reach), which makes the server not ready and raises the
 * board's banner; or it is advised, no run waiting on it, listed with its fix and raising no banner — it keeps the server up, open or
 * current (`server`: the service, its linger, the bind), or it is the client's own comfort (`client`: `nemia` on PATH).
 */
export const READINESS_COSTS = ['run', 'server', 'client'] as const;

/** One of `READINESS_COSTS`. */
export type ReadinessCost = (typeof READINESS_COSTS)[number];

/**
 * Where a fix stands, as the runtime's task that runs it says: filed and not yet started (`pending`), running, or ended — `succeeded`
 * on exit 0, `failed` on any other end. A task the engine holds no filing of is no fix, and has none of these.
 */
export const FIX_PHASES = ['pending', 'running', 'succeeded', 'failed'] as const;

/** One of `FIX_PHASES`. */
export type FixPhase = (typeof FIX_PHASES)[number];

/** One event of a fix's output stream: `output`, a chunk of what it printed; `ended`, its end, with its phase. */
export const FIX_STREAM_EVENTS = ['output', 'ended'] as const;

/** One of `FIX_STREAM_EVENTS`. */
export type FixStreamEventName = (typeof FIX_STREAM_EVENTS)[number];

/** One event of a command run in a run's folder (`nemia exec`): `output`, a piece of what it printed; `ended`, its end, the last. */
export const EXEC_STREAM_EVENTS = ['output', 'ended'] as const;

/** Which of a command's two streams a piece of its output is of. */
export const EXEC_STREAMS = ['stdout', 'stderr'] as const;

/** One of `EXEC_STREAMS`. */
export type ExecStreamName = (typeof EXEC_STREAMS)[number];

/**
 * How a command run in a run's folder ended: with an exit code (`Exited`); past its time (`DeadlineExceeded`); stopped, by a person or by
 * its caller's going (`Stopped`); by a signal, the machine's memory among them (`Killed`); lost by the runtime (`Lost`); never started
 * (`NotStarted`), as where the machine has no wall; or taken back unstarted (`NotAdmitted`), its caller having bounded how long it may
 * wait for the machine's room and that time being out. Only the first says anything of the work.
 */
export const EXEC_ENDS = ['Exited', 'DeadlineExceeded', 'Stopped', 'Killed', 'Lost', 'NotStarted', 'NotAdmitted'] as const;

/**
 * Where an upgrade started from the board or the MCP port stands (`Upgrade.phase`), as the runtime's task that runs `nemia upgrade <tag>`
 * says: filed and not yet started (`pending`, waiting for a slot), running, or ended — `succeeded` on exit 0, `failed` on any other end,
 * the pointer `releases/current` left where it was. A task the engine holds no filing of is no upgrade, and has none of these.
 */
export const UPGRADE_PHASES = ['pending', 'running', 'succeeded', 'failed'] as const;

/** One of `UPGRADE_PHASES`. */
export type UpgradePhase = (typeof UPGRADE_PHASES)[number];

/**
 * What a phase of a job the server files as a command task means, for a fix (`FixPhase`) and an upgrade (`UpgradePhase`, the same four
 * words) alike, so no reader compares a phase with a word: `atWork`, filed and not yet ended; `began`, an attempt of it began;
 * `succeeded`, it ended well; `oncePrinted`, the phase a reader that has seen the job print something treats it as (a pending job
 * that printed has begun).
 */
export const JOB_PHASE_MEANS: Readonly<
  Record<FixPhase, { readonly atWork: boolean; readonly began: boolean; readonly succeeded: boolean; readonly oncePrinted: FixPhase }>
> = {
  pending: { atWork: true, began: false, succeeded: false, oncePrinted: 'running' },
  running: { atWork: true, began: true, succeeded: false, oncePrinted: 'running' },
  succeeded: { atWork: false, began: true, succeeded: true, oncePrinted: 'succeeded' },
  failed: { atWork: false, began: true, succeeded: false, oncePrinted: 'failed' },
};

/** One event of an upgrade's output stream: `output`, a chunk of what it printed; `ended`, its end, its data the `Upgrade` as JSON. */
export const UPGRADE_STREAM_EVENTS = ['output', 'ended'] as const;

/** One of `UPGRADE_STREAM_EVENTS`. */
export type UpgradeStreamEventName = (typeof UPGRADE_STREAM_EVENTS)[number];

/**
 * What a need's fix is (`NeedFix.kind`): one the server runs to put the need in place (`puts`, a fix that says no kind); one a person
 * types on the server, since it asks them for what a fix task cannot read, a code pasted back (`typed`); and one that takes a met need
 * away, a harness deactivated (`removes`), refused while an unfinished run needs it; and one a person makes from the board with no command,
 * an account signed in to by a page of its own (`signs-in`), which the server's fix endpoint never starts.
 */
export const FIX_KINDS = ['puts', 'typed', 'removes', 'signs-in'] as const;

/** One of `FIX_KINDS`. */
export type FixKind = (typeof FIX_KINDS)[number];

/**
 * Where a need's check and fix run (`Need.scope`): once on the machine (`machine`, a need that says no scope), or in each factory's
 * repository (`repository`, its toolchain), read and fixed per factory: a place's need, or a workflow's, in its factory's first.
 */
export const NEED_SCOPES = ['machine', 'repository'] as const;

/** One of `NEED_SCOPES`. */
export type NeedScope = (typeof NEED_SCOPES)[number];

/** Which of a harness's two needs a readiness piece is (`ReadinessPiece.harness.part`): its program installed, or its sign-in. */
export const HARNESS_PARTS = ['install', 'sign-in'] as const;

/** One of `HARNESS_PARTS`. */
export type HarnessPart = (typeof HARNESS_PARTS)[number];

/**
 * The two checks a harness's install piece carries (`ReadinessPiece.checks`): its installed program's version, read by running it, at
 * the pin this release was tested with (`version`), and one tiny real turn through it that answered (`turn`).
 */
export const HARNESS_CHECKS = ['version', 'turn'] as const;

/** One of `HARNESS_CHECKS`. */
export type HarnessCheckName = (typeof HARNESS_CHECKS)[number];

/** Where a harness's check stands: it passed, it failed, its turn is still running, or it was never run. */
export const HARNESS_CHECK_STATES = ['passed', 'failed', 'running', 'unrun'] as const;

/** One of `HARNESS_CHECK_STATES`. */
export type HarnessCheckState = (typeof HARNESS_CHECK_STATES)[number];

/**
 * Why a harness's check turn failed: past its deadline (`deadline`), at its spend cap (`budget`), never started or lost by the engine
 * (`unstarted`), stopped by a person (`stopped`), or ended by the harness with nothing said, a refusal in its own words (`unanswered`).
 */
export const TURN_FAILURES = ['deadline', 'budget', 'unstarted', 'stopped', 'unanswered'] as const;

/** One of `TURN_FAILURES`. */
export type TurnFailure = (typeof TURN_FAILURES)[number];

/**
 * The milestones of a store on its way to a first run that succeeded, in order: a harness activated and signed in, a factory filed, a
 * volume
 * a run would mount, a run succeeded.
 */
export const MILESTONES = ['harness', 'factory', 'volume', 'succeeded'] as const;

/** One of `MILESTONES`. */
export type Milestone = (typeof MILESTONES)[number];

/** Where a milestone stands: done by what the store holds now, the next one to do, or one after it. */
export const MILESTONE_STATES = ['done', 'next', 'later'] as const;

/** One of `MILESTONE_STATES`. */
export type MilestoneState = (typeof MILESTONE_STATES)[number];

/**
 * Where a ticket stands (`ticketState`, agent-orchestrator's src/pairing/ticket.ts) — a pairing, a first-visit link, an upload link
 * or an export link:
 * waiting on the person's approval, claimable, claimed for good, or past its time unclaimed.
 */
export const TICKET_STATES = ['waiting', 'claimable', 'claimed', 'expired'] as const;

/**
 * Where Nemia's session is (`nemiaStateOf`, agent-orchestrator's src/nemia/nemia.ts), the one word `NemiaStatus.state` serves: `resting`,
 * no
 * task of hers open and nobody wanting her, or her last task put to rest by the keeper and settled; `due`, wanted (a binding names her,
 * or a word of the person's waiting in her chat), no task open, and her last task, if any, put to rest or ended and spoken to
 * since; `untrusted`, as `due` but her folder not trusted by her harness, which the keeper trusts before it files her; `unkept`, as `due`
 * but the keeper's last beat failed, its words in `nemia status`; `filed`, her task open while some binding names her, not yet
 * subscribed as hers; `kept`, open and subscribed, operating; `talking`, open with
 * no binding naming her, in conversation with the person; `leaving`, put to rest by the keeper and not yet settled; `stopped`, her
 * task ended with no rest of the keeper's and the person silent since.
 */
export const NEMIA_STATES = ['resting', 'due', 'untrusted', 'unkept', 'filed', 'kept', 'talking', 'leaving', 'stopped'] as const;

/** One of `NEMIA_STATES`. */
export type NemiaState = (typeof NEMIA_STATES)[number];

/** One of `TICKET_STATES`. */
export type TicketState = (typeof TICKET_STATES)[number];

/**
 * The shape of a read the api serves (`ReadBound`, reads.ts): a list's page, a read from a cursor, a whole read by part, one object, a
 * stream, a file's bytes.
 */
export const READ_SHAPES = ['page', 'cursor', 'part', 'one', 'stream', 'bytes'] as const;

/**
 * Where a program's task stands: not filed yet, waiting (filed, its first turn not yet admitted and started), running (its process is
 * up or waiting out its back-off), or down (the runtime settled it).
 */
export const PROGRAM_PHASES = ['Pending', 'Waiting', 'Running', 'Down'] as const;

/**
 * Where a skill of a factory's library is held: the factory's home (`home`), the factory's own tree, its template's render (`factory`),
 * a repository it works on (`repository`), the skills that repository's dependencies ship (`dependency`), a read-only volume it shares
 * with every run (`shared`), the store's library added to the factory (`library`), or Nemia's own (`builtin`).
 */
export const SKILL_HELD_IN = ['home', 'factory', 'repository', 'dependency', 'shared', 'library', 'builtin'] as const;

/** One of `SKILL_HELD_IN`. */
export type SkillHeldIn = (typeof SKILL_HELD_IN)[number];

/** How a session loaded a skill: by the Skill tool (`tool`), or by reading its SKILL.md by path (`path`). */
export const SKILL_LOADED_BY = ['tool', 'path'] as const;

/** One of `SKILL_LOADED_BY`. */
export type SkillLoadedBy = (typeof SKILL_LOADED_BY)[number];

/**
 * Who gets a skill of a factory: every run (`every-run`), the runs that work in one repository (`one-repository`), or only a step or an
 * agent that names it (`named`).
 */
export const SKILL_GETS = ['every-run', 'one-repository', 'named'] as const;

/** One of `SKILL_GETS`. */
export type SkillGets = (typeof SKILL_GETS)[number];

/** Whether a row of a factory's skill list is its skill's (`listed`), or its skill is found nowhere any more (`missing`). */
export const SKILL_USE_STATES = ['listed', 'missing'] as const;

/** One of `SKILL_USE_STATES`. */
export type SkillUseState = (typeof SKILL_USE_STATES)[number];

/** Who names a skill of a factory's list: one of its agents, or one of its workflows' steps. */
export const SKILL_NAMED_BY = ['agent', 'step'] as const;

/** One of `SKILL_NAMED_BY`. */
export type SkillNamedBy = (typeof SKILL_NAMED_BY)[number];

/**
 * Where a settings file of a factory is held: the factory's home (`home`), a repository it works on (`repository`), or a volume it
 * shares read-only with every run (`shared`).
 */
export const RULES_HELD_IN = ['home', 'repository', 'shared'] as const;

/** One of `RULES_HELD_IN`. */
export type RulesHeldIn = (typeof RULES_HELD_IN)[number];

/**
 * Which sessions read a settings file's rules: those that start in the home (`sessions-in-home`), those that start in the repository
 * that holds it (`sessions-in-repository`), or none (`no-session`), its folder only ever being added beside the one a session starts in.
 */
export const RULES_READ_BY = ['sessions-in-home', 'sessions-in-repository', 'no-session'] as const;

/** One of `RULES_READ_BY`. */
export type RulesReadBy = (typeof RULES_READ_BY)[number];

/** Where a step's session starts: in the run's home (`home`), or in its workspace, the run's repository (`workspace`). */
export const SESSION_STARTS_IN = ['home', 'workspace'] as const;

/** One of `SESSION_STARTS_IN`. */
export type SessionStartsIn = (typeof SESSION_STARTS_IN)[number];

/** What a permission rule does to a call it matches: lets it run (`allow`), asks the person first (`ask`) or refuses it (`deny`). */
export const PERMISSION_EFFECTS = ['allow', 'ask', 'deny'] as const;

/** One of `PERMISSION_EFFECTS`. */
export type PermissionEffect = (typeof PERMISSION_EFFECTS)[number];

/**
 * Where an installed skill came from: a repository on GitHub (`github`), any other git URL (`git`), or a folder of the
 * machine Nemia runs on (`local`).
 */
export const SKILL_SOURCE_TYPES = ['github', 'git', 'local'] as const;

/** One of `SKILL_SOURCE_TYPES`. */
export type SkillSourceType = (typeof SKILL_SOURCE_TYPES)[number];

/**
 * How far the person trusts a catalog, their word and nothing a check made: `official` (the vendor's own), `trusted` (read and
 * relied on) or `unreviewed` (a repository nobody has looked at, the one every catalog starts as). It is shown on the catalog and on each
 * skill installed from it. A skill's or a server's install is the same whatever it says; a factory's upgrade or first make that takes
 * code to run from a catalog nobody vouched for (`unreviewed`, or a catalog since removed) is filed by a person alone.
 */
export const CATALOG_TRUSTS = ['official', 'trusted', 'unreviewed'] as const;

/** One of `CATALOG_TRUSTS`. */
export type CatalogTrust = (typeof CATALOG_TRUSTS)[number];

/**
 * The shape a catalog's repository has: a Claude Code plugin marketplace (`marketplace`, `.claude-plugin/marketplace.json` listing
 * plugins), a repository of Nemia packages (`packages`, folders of `nemia.yaml`, with the blocks kept beside an `add-ons/` folder), or
 * a plain skill repository (`skills`, folders of SKILL.md).
 */
export const CATALOG_SHAPES = ['marketplace', 'packages', 'skills'] as const;

/** One of `CATALOG_SHAPES`. */
export type CatalogShape = (typeof CATALOG_SHAPES)[number];

/** Each shape of a catalog as a person reads it, the CLI's line and the board's alike. */
export const CATALOG_SHAPE_WORDS = {
  marketplace: 'plugin marketplace',
  packages: 'package repository',
  skills: 'skill repository',
} as const satisfies Record<CatalogShape, string>;

/**
 * What a catalog's item is: a plugin of a marketplace; a template or an add-on of a repository of packages, or one of the building blocks
 * kept beside its `add-ons/` folder (a workflow, an agent, a skill); or a skill of a skill repository.
 */
export const CATALOG_ITEM_KINDS = ['plugin', 'template', 'add-on', 'workflow', 'agent', 'skill'] as const;

/** One of `CATALOG_ITEM_KINDS`. */
export type CatalogItemKind = (typeof CATALOG_ITEM_KINDS)[number];

/**
 * What an update of an installed skill does or would do: nothing, it is current (`current`); only the pin moves, its folder being the same
 * (`repinned`); the folder is written and the pin moves (`updated`); or it is refused and nothing is written: the skill was edited in the
 * library (`edited`), its folder is gone from the library (`missing`), or it is gone from its source (`gone`).
 */
export const SKILL_UPDATE_KINDS = ['current', 'repinned', 'updated', 'edited', 'missing', 'gone'] as const;

/** One of `SKILL_UPDATE_KINDS`. */
export type SkillUpdateKind = (typeof SKILL_UPDATE_KINDS)[number];
