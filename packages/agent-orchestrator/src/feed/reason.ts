/**
 * The feed's closed vocabulary: the `reason` a line of it names, the kinds of thing it is written about, how serious it is (`type`),
 * whether it waits on a person (`waits`), and the message a person reads (`messageOf`).
 *
 * **A machine selects on the reason; a person reads the message.** The words themselves — `awaiting approval`, `failed ✗ check (exit 1)`,
 * `unverified · done` — are composed where each surface says them (`list.ts`, `cap.ts`, `wait.ts`, `ending.ts`, `assess.ts`) and are
 * free to be reworded; the code a watcher matches on is not. Every reason a line can name is named here: a selector written against it
 * keeps meaning what it meant when the prose moves. A run's and a step's line carry the code the listing judged them by (`Listing`'s
 * `reason`, `runCodes`), set where the word is built; this classifier reads a word only where no code came with it — a line written before
 * the feed was signed, and a one-shot offered by its word — and `feed.test.ts` and `test/assessed.ts` hold the codes the listing sets
 * to what it reads off the same word.
 *
 * **The codes are the owner's.** The entries below were named at their slices' design gates, and `reason.test.ts` counts them. A code
 * renamed is still read under its former name (`FORMER_REASONS`, below), on a line on disk and in a stored selector, so a rename breaks
 * none.
 *
 * **Recognition is ordered** (`reasonOf`): the prefix `denied: ` of a one-shot before the bare `denied` of a check a person refused; the
 * suffix `· BLOCKED` before the word it is suffixed to, since a step that signed off blocked waits on a person whatever its session came
 * to; then the word itself, the part before the first ` · `, with `(pruned)` taken off a run's; then the suffixes `· closeout unreadable`
 * and `· done`, which say what a word of their own does not. `Unknown` is the catch-all, so the classifier is total: a reworded status
 * falls to it rather than to nothing, and `reason.test.ts` is what refuses that happening unseen.
 *
 * Pure, and importing no Effect: the feed's own half (`feed.ts`) stamps a line with what this answers, and `feed.store.ts` reads a line
 * with no `apiVersion` through it.
 */
import { SETUP_WAIT } from '../setup/index.ts';
import { SLOT_WAIT } from '../cap/cap.ts';
import { PAUSE_WAIT } from '../list/list.ts';
import { PERSON_WAITS, type AnswerVia, type WaitOn } from '../phase/phase.ts';
import { firstPiece } from '../piece/piece.ts';
import { SENT_NONE } from '../route/routed/index.ts';
import type { EventSource, EventType, InvolvedKind, LifecycleVersion } from 'objects';

/**
 * The kinds of thing the feed writes a line about: a run, one of its steps, a daemon that took the store, the store itself — its
 * pause, put by `nemia pause` and lifted by `nemia resume`, which are no run's and
 * no daemon's — a factory, whose upgrade waits on a person's choice for its conflicts, or a proposal, filed, answered and applied.
 */
export type { InvolvedKind };

/** How serious a line is, as Kubernetes types an `Event`: routine news, or something gone wrong. */
export type LineType = EventType;

/**
 * Who a line is the deed of: the tick's own judgement, the runtime's journal read through the client, a person's verb, a daemon that
 * took the store, or the api's judgement of a call. A property of the reason (`sourceOf`), since a machine selects on it — and so the
 * table's, not a branch in the stamp.
 * `objects`' `EVENT_SOURCES` word for word (`packages/objects/src/words.ts`), held equal by `wordsHeld` (`object/run.model.ts`).
 */
export const LINE_SOURCES = ['tick', 'runtime', 'person', 'daemon', 'api'] as const satisfies readonly EventSource[];

/** One of `LINE_SOURCES`. */
export type LineSource = EventSource;

/** What a line of the feed says of a thing, without its time: the word the tick judged, and the note beside it. */
export type Said = { word: string; note?: string };

/**
 * What the feed knows of one reason: the kinds it is written of, how serious it is, who it is the deed of
 * (`source`, the tick's where it names none) and whether it is a one-shot — a fact written exactly once per occurrence rather than a word
 * that stands until it changes, counted off the feed's own lines and never a thing's last word (`isOnce`, `foldFeed`). A lifecycle event
 * says the version of the promise it is written under (`lifecycle`, objects' `LIFECYCLE_EVENTS`): a program's, no person's word, remembered
 * beside its run (`src/run-events/`) and passed over by the fold.
 */
type Entry = { kinds: readonly InvolvedKind[]; type: LineType; source?: LineSource; once?: true; lifecycle?: LifecycleVersion };

/** The word a run's line says once its record is gone from the store (`nemia delete runs`): the fold forgets the run on reading it. */
export const REMOVED = 'removed';

/** The word of the line a daemon writes once it has taken the store (`startedLine`). */
export const DAEMON_STARTED = 'daemon started';

/** The prefix of a tool denial's word: the denied call follows it, as `denialText` spells the call. */
export const DENIED = 'denied: ';

/** The prefix of the word of a call refused with nobody judging it: the call follows it, as `denialText` spells it. */
export const NOT_CHECKED = 'not checked: ';

/**
 * The word each of a person's acts, each of the two runtime faults, a step's closeout read, the store's pause and
 * its conflicts, a pinned run behind its files, the store's readiness and the teardown sweep's end of what a finished run left running say,
 * the one place it is spelled: the owner named the first six at their slice's design gate, `closed out` on its card, `revisions behind`
 * at its design's, the conflicts' two at theirs, the readiness' two codes on theirs (`NotReady`, `Ready`,
 * said as the codes read), a proposal's six at theirs, the two codes of her session's definition
 * (`NemiaOutdated`, `NemiaCurrent`, named by the owner) and `left running, ended` at its design's gate, and `reason.test.ts` holds
 * each literally beside the rule below that reads it back.
 *
 * **None of them may carry a word a subscriber was woken by**: the retired prose match found its words anywhere inside a line's word, so
 * `failed`, `blocked` or `needs:` in one of these would have woken a subscriber for a fact the owner said waits on nobody — which is why a
 * refused spawn is `nothing started` and not `spawn failed`.
 */
export const LINE_WORDS = {
  AwaitingApproval: 'awaiting approval',
  Approved: 'approved',
  CancelAsked: 'cancel asked',
  HoldPut: 'hold put',
  HoldLifted: 'hold lifted',
  AssigneePut: 'assigned',
  AssigneeGivenBack: 'given back',
  AssigneeLapsed: 'assignee ran out',
  SpawnFailed: 'nothing started',
  SessionLost: 'session lost',
  ClosedOut: 'closed out',
  StorePaused: 'store paused',
  StoreResumed: 'store resumed',
  NotReady: 'not ready',
  Ready: 'ready',
  NemiaOutdated: 'definition behind',
  NemiaCurrent: 'definition current',
  ConflictsPending: 'conflicts pending',
  ConflictsSettled: 'conflicts settled',
  AddsMissing: 'library add missing',
  AddsResolved: 'library adds resolved',
  TriggersClash: 'triggers clash',
  ClashSettled: 'clash settled',
  CardWaitStalled: 'card wait stalled',
  CardWaitFreed: 'card wait freed',
  RevisionsBehind: 'revisions behind',
  LeftEnded: 'left running, ended',
  FoldersDue: 'folders to go',
  FoldersGone: 'folders gone',
  NemiaUnkept: 'nemia not kept',
  StrayFilesFound: 'stray files found',
  StrayFilesRemoved: 'stray files removed',
  Ungranted: 'ungranted',
  Declined: 'declined',
  Applied: 'applied',
  NotApplied: 'not applied',
  ApprovalLapsed: 'approval lapsed',
  RunStarted: 'run started',
  RunWaiting: 'run waits on a person',
  RunSucceeded: 'run succeeded',
  RunFailed: 'run did not succeed',
  RunCancelled: 'run cancelled',
  StepStarted: 'step started',
  StepSignedOff: 'step signed off',
  StepCheckPassed: 'step check passed',
  StepCheckFailed: 'step check refused',
  StepSentBack: 'step sent back',
} as const satisfies Partial<Record<keyof typeof REASONS, string>>;

/**
 * Every reason a line of the feed names, with the kinds it belongs to, its type, whose deed it is (`source`) and whether it is a
 * one-shot (`once`). Whether it waits on a person is no entry's: it is the phases' (`PERSON_WAITS`, `waitsOf`),
 * and on a proposal's line the line's own (`NotApplied` waits or not by what kept the change from applying: `src/proposal/news.ts`).
 * Closed: a word this table does not recognise is `Unknown`, never a new code, and a code is added only by the owner naming it. A code it
 * no longer names is read through `FORMER_REASONS`, below.
 */
export const REASONS = {
  Running: { kinds: ['Run', 'Step'], type: 'Normal' },
  Succeeded: { kinds: ['Run', 'Step'], type: 'Normal' },
  Failed: { kinds: ['Run', 'Step'], type: 'Warning' },
  Cancelled: { kinds: ['Run'], type: 'Normal' },
  AwaitingApproval: { kinds: ['Run', 'Step', 'Proposal'], type: 'Normal' },
  AwaitingAnswer: { kinds: ['Run', 'Step'], type: 'Normal' },
  AwaitingRound: { kinds: ['Run', 'Step'], type: 'Warning' },
  AwaitingCondition: { kinds: ['Run', 'Step'], type: 'Warning' },
  AwaitingPart: { kinds: ['Run', 'Step'], type: 'Warning' },
  Removed: { kinds: ['Run'], type: 'Normal' },
  Pending: { kinds: ['Step'], type: 'Normal' },
  Waiting: { kinds: ['Run', 'Step'], type: 'Normal' },
  Checking: { kinds: ['Step'], type: 'Normal' },
  CheckPassed: { kinds: ['Step'], type: 'Normal' },
  CheckFailed: { kinds: ['Step'], type: 'Warning' },
  Denied: { kinds: ['Run', 'Step'], type: 'Warning' },
  BudgetExhausted: { kinds: ['Run', 'Step'], type: 'Warning' },
  OverBudget: { kinds: ['Run', 'Step'], type: 'Warning' },
  Stopped: { kinds: ['Step'], type: 'Warning' },
  Skipped: { kinds: ['Step'], type: 'Normal' },
  Omitted: { kinds: ['Step'], type: 'Normal' },
  Sent: { kinds: ['Step'], type: 'Normal' },
  Paused: { kinds: ['Step'], type: 'Normal' },
  Unsigned: { kinds: ['Run', 'Step'], type: 'Warning' },
  UnreadableCloseout: { kinds: ['Step'], type: 'Warning' },
  ToolDenied: { kinds: ['Step'], type: 'Warning', source: 'runtime', once: true },
  ToolUnchecked: { kinds: ['Step'], type: 'Warning', source: 'runtime', once: true },
  Approved: { kinds: ['Step', 'Proposal'], type: 'Normal', source: 'person', once: true },
  CancelAsked: { kinds: ['Run'], type: 'Normal', source: 'person', once: true },
  HoldPut: { kinds: ['Run'], type: 'Normal', source: 'person', once: true },
  HoldLifted: { kinds: ['Run'], type: 'Normal', source: 'person', once: true },
  AssigneePut: { kinds: ['Run'], type: 'Normal', source: 'person', once: true },
  AssigneeGivenBack: { kinds: ['Run'], type: 'Normal', source: 'person', once: true },
  AssigneeLapsed: { kinds: ['Run'], type: 'Normal', source: 'tick', once: true },
  SpawnFailed: { kinds: ['Step'], type: 'Warning', source: 'runtime', once: true },
  SessionLost: { kinds: ['Step'], type: 'Warning', source: 'runtime', once: true },
  ClosedOut: { kinds: ['Step'], type: 'Normal', once: true },
  RevisionsBehind: { kinds: ['Run'], type: 'Warning', once: true },
  Unknown: { kinds: ['Step'], type: 'Warning' },
  DaemonStarted: { kinds: ['Daemon'], type: 'Normal', source: 'daemon' },
  StorePaused: { kinds: ['Store'], type: 'Normal', source: 'person', once: true },
  StoreResumed: { kinds: ['Store'], type: 'Normal', source: 'person', once: true },
  NotReady: { kinds: ['Store'], type: 'Warning' },
  Ready: { kinds: ['Store'], type: 'Normal' },
  NemiaOutdated: { kinds: ['Store'], type: 'Normal', source: 'tick' },
  NemiaCurrent: { kinds: ['Store'], type: 'Normal', source: 'tick' },
  ConflictsPending: { kinds: ['Factory'], type: 'Normal', source: 'tick' },
  ConflictsSettled: { kinds: ['Factory'], type: 'Normal', source: 'tick' },
  AddsMissing: { kinds: ['Factory'], type: 'Warning', source: 'tick' },
  AddsResolved: { kinds: ['Factory'], type: 'Normal', source: 'tick' },
  TriggersClash: { kinds: ['Factory'], type: 'Warning', source: 'tick' },
  ClashSettled: { kinds: ['Factory'], type: 'Normal', source: 'tick' },
  CardWaitStalled: { kinds: ['Factory'], type: 'Warning', source: 'tick' },
  CardWaitFreed: { kinds: ['Factory'], type: 'Normal', source: 'tick' },
  LeftEnded: { kinds: ['Store'], type: 'Warning', source: 'daemon' },
  FoldersDue: { kinds: ['Store'], type: 'Normal', source: 'daemon' },
  FoldersGone: { kinds: ['Store'], type: 'Normal', source: 'daemon' },
  NemiaUnkept: { kinds: ['Store'], type: 'Warning', source: 'daemon' },
  StrayFilesFound: { kinds: ['Store'], type: 'Normal', source: 'daemon', once: true },
  StrayFilesRemoved: { kinds: ['Store'], type: 'Normal', source: 'daemon', once: true },
  Ungranted: { kinds: ['Step', 'Store'], type: 'Normal', source: 'api', once: true },
  Declined: { kinds: ['Proposal'], type: 'Normal', source: 'person', once: true },
  Applied: { kinds: ['Proposal'], type: 'Normal', once: true },
  NotApplied: { kinds: ['Proposal'], type: 'Warning', once: true },
  ApprovalLapsed: { kinds: ['Proposal'], type: 'Warning', once: true },
  RunStarted: { kinds: ['Run'], type: 'Normal', lifecycle: 'v1' },
  RunWaiting: { kinds: ['Run'], type: 'Normal', lifecycle: 'v1' },
  RunSucceeded: { kinds: ['Run'], type: 'Normal', lifecycle: 'v1' },
  RunFailed: { kinds: ['Run'], type: 'Warning', lifecycle: 'v1' },
  RunCancelled: { kinds: ['Run'], type: 'Normal', lifecycle: 'v1' },
  StepStarted: { kinds: ['Step'], type: 'Normal', lifecycle: 'v1' },
  StepSignedOff: { kinds: ['Step'], type: 'Normal', lifecycle: 'v1' },
  StepCheckPassed: { kinds: ['Step'], type: 'Normal', lifecycle: 'v1' },
  StepCheckFailed: { kinds: ['Step'], type: 'Warning', lifecycle: 'v1' },
  StepSentBack: { kinds: ['Step'], type: 'Normal', lifecycle: 'v1' },
} as const satisfies Record<string, Entry>;

/** One of the feed's reasons, the code a machine selects on. */
export type Reason = keyof typeof REASONS;

/** Every reason by name, for a reader that lists them and for the tests that hold the table whole. */
export const REASON_CODES = Object.keys(REASONS) as readonly Reason[];

/** What the table says of one reason, read as the one shape every entry has. */
const entryOf = (reason: Reason) => REASONS[reason] satisfies Entry as Entry;

/**
 * How serious a reason is, by the table: what a line's `type` says.
 * @param reason The reason to look up.
 */
export const typeOf = (reason: Reason) => entryOf(reason).type;

/**
 * The kinds a reason is written of, by the table: what a line's `involved.kind` may be where it names that reason.
 * @param reason The reason to look up.
 */
export const kindsOf = (reason: Reason) => entryOf(reason).kinds satisfies readonly InvolvedKind[];

/**
 * Who a line of `reason` is the deed of, by the table: the tick's where the table names none, so a reason added without a source is the
 * tick's judgement, which is what every word it judges is.
 * @param reason The reason to look up.
 */
export const sourceOf = (reason: Reason) => (entryOf(reason).source ?? 'tick') satisfies LineSource;

/**
 * Whether `reason` is a one-shot: a fact written exactly once per occurrence — a call denied, a person's act, a spawn refused, a session
 * lost — rather than a word that stands until it changes. A one-shot is counted off the feed (`foldFeed`'s `shots`) and never becomes a
 * thing's last word, or the next pass would say the thing's real word again.
 *
 * **The reason this is asked of is a line's own, as its writer wrote it** (`reasonOfLine`), so it may be a code a newer `nemia` names and
 * this table does not have: such a line is no one-shot of ours and folds as a word does. The type says the code is one of ours; the line
 * came off a journal, which does not. Every other reader of the table is handed what `reasonOf` classified, which is total.
 * @param reason The line's own reason, as its writer wrote it.
 */
export const isOnce = (reason: Reason) => (REASONS as Partial<Record<string, Entry>>)[reason]?.once === true;

/**
 * The version of the promise a lifecycle event is written under, by the table; undefined for a reason that is none.
 * @param reason The reason to look up.
 */
export const lifecycleOf = (reason: Reason) => entryOf(reason).lifecycle;

/** Where the parts of a note are joined, and where a message joins a word to its note. */
const PART = ' · ';

/** What a step's word is suffixed with when its closeout says it signed off blocked, is unreadable, or is done (`listing`). */
const BLOCKED_END = `${PART}BLOCKED`;
const UNREADABLE_END = `${PART}closeout unreadable`;
const DONE_END = `${PART}done`;

/** What `nemia get runs` adds to a pruned run's word, and the feed with it: a decoration of the message, and no reason of its own. */
const PRUNED = ' (pruned)';

/**
 * A run's word without the `(pruned)` beside it: the status it stands for, which a prune does not change.
 * @param word The run's word, as the feed keeps it.
 */
export const unpruned = (word: string) => (word.endsWith(PRUNED) ? word.slice(0, -PRUNED.length) : word);

/**
 * A reason with what qualifies it, as a line carries it: `on`, what a `Waiting` line waits on, and `via`, where an `AwaitingAnswer`
 * line's answer is asked. The feed's loose form of the phases' `QualifiedStep`, since a line of any kind carries it.
 */
export type Codes = { reason: Reason; on?: WaitOn; via?: AnswerVia };

/** How one word is recognised: the whole of it (`is`), or its beginning (`starts`), which carries what varies after it. */
type Rule = ({ is: string; starts?: never } | { starts: string; is?: never }) & { reason: Reason; on?: WaitOn; via?: AnswerVia };

/**
 * A run's words, in the order they are tried: `assess`'s six statuses, `blocked`, an older feed's word for `waiting`, and the word of a
 * run the store no longer has.
 */
const RUN_WORDS: readonly Rule[] = [
  { is: 'running', reason: 'Running' },
  { is: 'succeeded', reason: 'Succeeded' },
  { is: 'cancelled', reason: 'Cancelled' },
  { is: LINE_WORDS.AwaitingApproval, reason: 'AwaitingApproval' },
  { is: 'waiting', reason: 'AwaitingAnswer' },
  { is: 'blocked', reason: 'AwaitingAnswer' },
  { is: REMOVED, reason: 'Removed' },
  { is: LINE_WORDS.CancelAsked, reason: 'CancelAsked' },
  { is: LINE_WORDS.HoldPut, reason: 'HoldPut' },
  { is: LINE_WORDS.HoldLifted, reason: 'HoldLifted' },
  { is: LINE_WORDS.AssigneePut, reason: 'AssigneePut' },
  { is: LINE_WORDS.AssigneeGivenBack, reason: 'AssigneeGivenBack' },
  { is: LINE_WORDS.AssigneeLapsed, reason: 'AssigneeLapsed' },
  { is: LINE_WORDS.RevisionsBehind, reason: 'RevisionsBehind' },
  { starts: 'failed', reason: 'Failed' },
  { is: LINE_WORDS.RunStarted, reason: 'RunStarted' },
  { is: LINE_WORDS.RunWaiting, reason: 'RunWaiting' },
  { is: LINE_WORDS.RunSucceeded, reason: 'RunSucceeded' },
  { is: LINE_WORDS.RunFailed, reason: 'RunFailed' },
  { is: LINE_WORDS.RunCancelled, reason: 'RunCancelled' },
];

/**
 * A step's words, in the order they are tried: what `nemia get runs` prints beside a step (`shownStatus`), the cap's and the pause's
 * waits, and the engine's word for its task as the feed keeps it (`feedPhase`). The narrower word comes first — the checkout's and the
 * pause's wait before a wait on a run, a check's failure before a task's — so a prefix never swallows a word of its own.
 */
const STEP_WORDS: readonly Rule[] = [
  { is: 'pending', reason: 'Pending' },
  { is: 'running', reason: 'Running' },
  { starts: 'paused', reason: 'Paused' },
  { starts: SLOT_WAIT, reason: 'Waiting', on: 'limit' },
  { is: PAUSE_WAIT, reason: 'Waiting', on: 'pause' },
  { is: 'waiting', reason: 'Pending' },
  { starts: `${SETUP_WAIT}: `, reason: 'Waiting', on: 'setup' },
  { starts: 'waiting on ', reason: 'Waiting', on: 'run' },
  { starts: 'needs-human', reason: 'AwaitingAnswer', via: 'session' },
  { is: LINE_WORDS.AwaitingApproval, reason: 'AwaitingApproval' },
  { is: 'rounds exhausted', reason: 'AwaitingRound' },
  { is: 'awaiting condition', reason: 'AwaitingCondition' },
  { is: 'checking', reason: 'Checking' },
  { is: 'verified ✓', reason: 'CheckPassed' },
  { starts: 'failed ✗ check', reason: 'CheckFailed' },
  { is: 'denied', reason: 'Denied' },
  { starts: 'budget exhausted', reason: 'BudgetExhausted' },
  { starts: 'over budget', reason: 'OverBudget' },
  { is: 'blocked', reason: 'AwaitingAnswer', via: 'closeout' },
  { is: 'succeeded', reason: 'Succeeded' },
  { starts: 'failed', reason: 'Failed' },
  { is: 'stopped', reason: 'Stopped' },
  { is: 'lost', reason: 'Failed' },
  { starts: 'skipped', reason: 'Skipped' },
  { starts: 'omitted', reason: 'Omitted' },
  { starts: 'sent → ', reason: 'Sent' },
  { is: 'joining', reason: 'Waiting', on: 'parts' },
  { is: 'part stopped', reason: 'AwaitingPart' },
  { is: 'joined', reason: 'Succeeded' },
  { is: SENT_NONE.cards, reason: 'Sent' },
  { is: SENT_NONE.runs, reason: 'Sent' },
  { is: 'unsigned', reason: 'Unsigned' },
  { is: LINE_WORDS.Approved, reason: 'Approved' },
  { is: LINE_WORDS.SpawnFailed, reason: 'SpawnFailed' },
  { is: LINE_WORDS.SessionLost, reason: 'SessionLost' },
  { is: LINE_WORDS.ClosedOut, reason: 'ClosedOut' },
  { is: LINE_WORDS.Ungranted, reason: 'Ungranted' },
  { is: LINE_WORDS.StepStarted, reason: 'StepStarted' },
  { is: LINE_WORDS.StepSignedOff, reason: 'StepSignedOff' },
  { is: LINE_WORDS.StepCheckPassed, reason: 'StepCheckPassed' },
  { is: LINE_WORDS.StepCheckFailed, reason: 'StepCheckFailed' },
  { is: LINE_WORDS.StepSentBack, reason: 'StepSentBack' },
  { is: 'unknown', reason: 'Unknown' },
];

/** The words of a call a step's harness refused, tried before any other: the call after the prefix may hold any word. */
const REFUSED_WORDS: readonly Rule[] = [
  { starts: DENIED, reason: 'ToolDenied' },
  { starts: NOT_CHECKED, reason: 'ToolUnchecked' },
];

/**
 * The store's words: its pause put and lifted, each a person's verb, said once per pause (`storeOnce`); and the store's readiness, a word
 * that stands until a piece a
 * run waits on goes missing or is put back (`readinessLines`), the tick's judgement of the daemon's read; and the processes a finished
 * run left running that the daemon's teardown sweep ended (`leftEndedLine`), its deed, a line per run and sweep that ended any; and the
 * keeper's beats that began to fail (`unkeptLine`), once where it began; and the files no row names that the disk sweep found or removed
 * (`strayLine`), a line a sweep for each; none of these is a word the fold keeps.
 */
const STORE_WORDS: readonly Rule[] = [
  { is: LINE_WORDS.StorePaused, reason: 'StorePaused' },
  { is: LINE_WORDS.StoreResumed, reason: 'StoreResumed' },
  { is: LINE_WORDS.NotReady, reason: 'NotReady' },
  { is: LINE_WORDS.Ready, reason: 'Ready' },
  { is: LINE_WORDS.NemiaOutdated, reason: 'NemiaOutdated' },
  { is: LINE_WORDS.NemiaCurrent, reason: 'NemiaCurrent' },
  { is: LINE_WORDS.LeftEnded, reason: 'LeftEnded' },
  { is: LINE_WORDS.FoldersDue, reason: 'FoldersDue' },
  { is: LINE_WORDS.FoldersGone, reason: 'FoldersGone' },
  { is: LINE_WORDS.NemiaUnkept, reason: 'NemiaUnkept' },
  { is: LINE_WORDS.StrayFilesFound, reason: 'StrayFilesFound' },
  { is: LINE_WORDS.StrayFilesRemoved, reason: 'StrayFilesRemoved' },
  { is: LINE_WORDS.Ungranted, reason: 'Ungranted' },
];

/**
 * A factory's words: its upgrade waiting on a person's choice for each conflict, and that wait over — a word that stands per factory
 * until its `ConflictsPending` condition turns (`conflictLines`), both `Normal`: a wait on a person, not a fault; and an add of its
 * record the library no longer holds, a `Warning` that stands until none is missing (`addsLines`), and its `Normal` end; and a card of
 * it that its card triggers would send to two workflows, a `Warning` that stands per card until the clash ends (`clashLines`), and its
 * `Normal` end; and a card of it whose wait on the cards of its `after:` only a person can release, a `Warning` that stands per card until
 * it is released (`waitLines`), and its `Normal` end.
 */
const FACTORY_WORDS: readonly Rule[] = [
  { is: LINE_WORDS.ConflictsPending, reason: 'ConflictsPending' },
  { is: LINE_WORDS.ConflictsSettled, reason: 'ConflictsSettled' },
  { is: LINE_WORDS.AddsMissing, reason: 'AddsMissing' },
  { is: LINE_WORDS.AddsResolved, reason: 'AddsResolved' },
  { is: LINE_WORDS.TriggersClash, reason: 'TriggersClash' },
  { is: LINE_WORDS.ClashSettled, reason: 'ClashSettled' },
  { is: LINE_WORDS.CardWaitStalled, reason: 'CardWaitStalled' },
  { is: LINE_WORDS.CardWaitFreed, reason: 'CardWaitFreed' },
];

/** A proposal's words, one for each move of it the feed says (`proposalLine`, `src/proposal/news.ts`), each said once. */
const PROPOSAL_WORDS: readonly Rule[] = [
  { is: LINE_WORDS.AwaitingApproval, reason: 'AwaitingApproval' },
  { is: LINE_WORDS.Approved, reason: 'Approved' },
  { is: LINE_WORDS.Declined, reason: 'Declined' },
  { is: LINE_WORDS.Applied, reason: 'Applied' },
  { is: LINE_WORDS.NotApplied, reason: 'NotApplied' },
  { is: LINE_WORDS.ApprovalLapsed, reason: 'ApprovalLapsed' },
];

/** The words of each kind that is no run, no step and no daemon. */
const WORDS_OF = { Store: STORE_WORDS, Factory: FACTORY_WORDS, Proposal: PROPOSAL_WORDS } as const;

/** Whether `rule` recognises `word`: the whole word, or its beginning. */
const matches = (rule: Rule, word: string) => (rule.is !== undefined ? word === rule.is : word.startsWith(rule.starts));

/**
 * Whether a run's note is a hold's (`holdWord`), which every wording of one begins with: a held run's word is `running`, and `Waiting` on
 * `run` is what tells it from a run with work in flight. Read only off a line written before the feed was signed.
 */
const isHeld = (note: string | undefined) => note !== undefined && note.startsWith('held');

/** The codes a rule names: its reason, and what qualifies it where it says. */
const codesOfRule = ({ reason, on, via }: Rule) => ({ reason, ...(on ? { on } : {}), ...(via ? { via } : {}) });

/**
 * The codes `said` names, of a thing of `kind`, read off its word: for a line that carries no reason of its own — a v0 line, upgraded on
 * read, and a one-shot offered by its word (`oncePast`). A run's and a step's word are never read back here: their line carries the code
 * the listing set (`feedWords`). Total: a word no rule recognises is `Unknown`, so a word reworded somewhere else in the package costs a
 * selector its meaning and never costs the feed a line. Pure.
 *
 * A daemon says one word and the type system holds it to that word (`startedLine`), so a daemon's line is `DaemonStarted`.
 * @param said The line's word and note.
 * @param kind The kind of thing the line is about.
 */
export function codesOf(said: Said, kind: InvolvedKind) {
  if (kind === 'Daemon') return { reason: 'DaemonStarted' } satisfies Codes;
  const { word } = said;
  if (kind !== 'Run' && kind !== 'Step')
    return { reason: WORDS_OF[kind].find((rule) => matches(rule, word))?.reason ?? 'Unknown' } satisfies Codes;
  const refused = REFUSED_WORDS.find((rule) => matches(rule, word));
  if (refused) return codesOfRule(refused) satisfies Codes;
  if (word.endsWith(BLOCKED_END)) return { reason: 'AwaitingAnswer', via: 'closeout' } satisfies Codes;
  const said0 = firstPiece(word, PART);
  const base = kind === 'Run' ? unpruned(said0) : said0;
  if (kind === 'Run' && base === 'running' && isHeld(said.note)) return { reason: 'Waiting', on: 'run' } satisfies Codes;
  const found = (kind === 'Run' ? RUN_WORDS : STEP_WORDS).find((rule) => matches(rule, base));
  if (found) return codesOfRule(found) satisfies Codes;
  if (word.endsWith(UNREADABLE_END)) return { reason: 'UnreadableCloseout' } satisfies Codes;
  if (word.endsWith(DONE_END)) return { reason: 'Succeeded' } satisfies Codes;
  return { reason: 'Unknown' } satisfies Codes;
}

/**
 * The reason `said` names, of a thing of `kind`, read off its word: `codesOf`'s, without what qualifies it. Pure.
 * @param said The line's word and note.
 * @param kind The kind of thing the line is about.
 */
export const reasonOf = (said: Said, kind: InvolvedKind) => codesOf(said, kind).reason satisfies Reason;

/**
 * Whether a line of `reason` waits on a person: exactly the reasons of `PERSON_WAITS` — every reason of phase `waiting`, and `Failed`
 * and `CheckFailed` — and never a word of its note. A proposal's line is built with its own `waits`, which `upgraded` keeps. Pure.
 *
 * A watcher's guarantee: no stop wakes fewer people than the retired wake words woke, which `reason.test.ts` holds as a superset over
 * every word the package writes (`FORMER_DEFAULT_WAKE`, and the selectors `selectorsOfWake` converts it to).
 * @param reason The line's reason.
 */
export const waitsOf = (reason: Reason) => PERSON_WAITS.has(reason);

/**
 * What a person reads of `said`: the word, and the note after it — `awaiting approval · approve it: nemia approve r-1 plan`. The one
 * writer of a line's `message`, for a v1 line stamped and for a v0 line upgraded on read alike, so both say the same sentence. Pure.
 * @param said The line's word and note.
 */
export const messageOf = (said: Said) => (said.note === undefined || said.note === '' ? said.word : `${said.word}${PART}${said.note}`);
