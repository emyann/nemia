/**
 * The engine as an Effect service: `Engine`, built by `Engine.layer(options)` over the harnesses, the store and the memo, whose verbs
 * are Effects with typed errors.
 */
import type { RefusalReason } from '../core/refusal-reasons.ts';
import { REFUSAL_REASONS } from '../core/refusal-reasons.ts';
import { Cause, Context, Effect, Exit, Fiber, Layer, Schema, type Scope, type Stream } from 'effect';
import {
  fold,
  nameFor,
  own,
  pathOf,
  unknownTask,
  type Input,
  type LifecycleTransition,
  type OutputPage,
  type Said,
  type Sighting,
  type State,
} from '../core/index.ts';
import {
  argsRefusalOf,
  Runner,
  RunnerError,
  cursorOf,
  isTranscriptCursor,
  noTranscript,
  composite,
  type ExpectedSession,
  type Followed,
  type HarnessArgs,
  type Observation,
  type HarnessQuota,
  type RunnerOps,
  type Transcript,
  type TranscriptCursor,
} from '../harness/index.ts';
import {
  Journal,
  JournalError,
  FileRefused,
  TickRefused,
  AdmitRefused,
  InputRefused,
  StopRefused,
  countsHere,
  ioCounts,
  noCounts,
  tallied,
  talliesHere,
  tickMemoLayer,
  admit,
  answer,
  answerRefusalOf,
  close,
  file,
  filingOf,
  refusalOf,
  requestStop,
  everyView,
  tick,
  tickRefusalOf,
  unfinishedViews,
  viewOfState,
  viewsOf,
  type Cursor,
  type FeedEntry,
  type FeedRefusal,
  type SweepReport,
  type TaskList,
  type TaskView,
  BodyRefused,
} from '../core/engine/index.ts';
import { DrainRefused, drainChecked, drainSessionsChecked, passReadsOf } from './drain.ts';
export { DrainRefused, drainChecked, drainSessionsChecked } from './drain.ts';
import { attemptRefusal } from './attempt-asked.ts';
import { OutputRefused, outputPageVerbOf, outputVerbOf, type OutputPageRead } from './output.ts';
import { inUseVerbOf } from './in-use.ts';
import type { SessionInUse } from '../harness/cgroup.ts';
import { followVerbOf, type FollowRefused } from './follow.ts';
import { DEFAULT_HARNESSES } from './default-harnesses.ts';
import { a2aOps, holderSeamOf, servedOf, type Served, type SeamOps } from '../a2a/index.ts';
import { bodyVerbsOf } from './bodies.ts';
import type { ForgetFailure, ForgetReport } from './forget.ts';
import { keepingVerbsOf, type KeptRefused, type KeptReport } from './kept.ts';
import type { RecordsFailure, RecordsReport, StrayReport } from './records.ts';
import type { Secrets } from '../harness/secret-env.ts';
import type { Masks } from '../harness/secret-mask.ts';
import { maskedEvents, masksNow } from './masked.ts';
import { transcriptGone } from './transcript-gone.ts';
import type { CompactRefused, CompactReport } from './compact.ts';
import { watchOf } from './watch.ts';
import type { EndedRefused } from '../harness/detached/ended-refused.ts';
import { endingVerbsOf } from './ending.ts';
import type { LookReport } from '../core/engine/look.ts';
import { sayVerbOf, type SayOptions, type SayRefused, type SayUnsent } from './say.ts';
import { interruptVerbOf, type Interrupted, type InterruptRefused, type InterruptUnsent } from './interrupt.ts';
import { answerVerbOf, type Answering, type AnswerRefused, type AnswerUnsent, type AskAnswered } from './answer.ts';
import {
  declarationOf,
  handleOf,
  isRemote,
  isSpec,
  runnersOf,
  specIn,
  optionsRefusalOf,
  type EngineIo,
  type EngineOptions,
  type HarnessConfig,
  type ObserveCount,
  type TaskSpec,
  type TickReport,
} from './options.ts';
import { harnessRefusalOf } from './harness-refusal.ts';
import { harnessedOf, noFallbackRefusal, remoteIn, type Harnessed } from './harnessed.ts';
import { fallbackOf, verbHarnessIn } from './verb-harness.ts';
import { wordsOf } from './written-verb.ts';
import { takersOf, type HarnessDeclared, type VerbHarness } from '../harness/declaration.ts';
import { McpStateRefused, mcpStateVerbOf } from './mcp-state.ts';
import { claudeSources, heldSources, homeSources, tokensKept } from './mcp-refresh.ts';
import { claudeWatch } from '../harness/claude/handed.ts';
import { signInWatch } from '../harness/handed.ts';
import { claudeCredentialsHome } from '../harness/claude/folder.ts';
import { claudeKeepsFile } from '../harness/claude/store.ts';
import { harnessSignInVerbsOf, HarnessSignInRefused, type HarnessSignInState } from './harness-sign-in.ts';
import { McpSignInRefused, mcpSignInVerbsOf, type McpSignedOut, type McpSignInStarted, type McpSignInState } from './mcp-sign-in.ts';
import { traceparentOf } from '../harness/telemetry.ts';
import { attachedSessions, putDrain, type Attached } from '../harness/claude/index.ts';
import { liftHolderDrain, liftSessionDrain, putSessionDrain } from '../core/engine/drain.ts';
import type { McpServersRead } from '../harness/mcp-state.ts';
import type { RemoteMcpServer } from '../harness/seam.ts';
import type { ListedModel } from '../../contracts/listed-models.contract.ts';
import { answerOptionsRefusalOf } from './answer-options.ts';
import { TaskId } from '../core/model.ts';
import { wallLast, wallNow, type WallRead } from '../harness/wall-backend.ts';
import { chosenBackend } from '../harness/chosen-backend.ts';
import { hostBackend } from '../harness/host.ts';

/** Options an engine cannot be built from (`optionsRefusalOf`), and why. Nothing was built. */
export class EngineRefused extends Schema.TaggedError<EngineRefused>()('EngineRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/** A `list` handed something other than task ids, or more than one argument, and why. Nothing was read. */
export class ListRefused extends Schema.TaggedError<ListRefused>()('ListRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/** A transcript this engine will not read, and why: a task it has no record of, a harness that keeps none, a cursor no read gave. */
export class TranscriptRefused extends Schema.TaggedError<TranscriptRefused>()('TranscriptRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * A quota this engine will not ask, and why: an argument that is no harness's name, a harness this engine does not have, or one that
 * reports no quota. Nothing was asked.
 */
export class QuotaRefused extends Schema.TaggedError<QuotaRefused>()('QuotaRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/** The real reader's cursor and its check, for the engine's stand-in, which reads no transcript of its own. */
export { cursorOf, isTranscriptCursor };

/**
 * Whether the conversation of a harness configured `h` is read by the runtime's own transcript reader (`harness/transcript.ts`), whose
 * cursors `isTranscriptCursor` knows: a harness with a declaration the runtime drives itself. A remote agent's cursor is the agent's
 * own, and a runner of the consumer's declares nothing, so neither cursor is judged here.
 */
const readsOwnTranscript = (h: HarnessConfig) => declarationOf(h) !== undefined && !isRemote(h);

/** A refusal's words as the one of a verb that tells several faults apart answers it, or `undefined` where there are none. */
const badArgument = (message: string | undefined) => (message === undefined ? undefined : ({ reason: 'BadArgument', message } as const));

/** Why an Engine verb only some harnesses answer found none to go to (`verbHarnessOf`). */
type VerbRefusal = Extract<VerbHarness, { kind: 'refused' }>['reason'];

/** What a transcript read names of a task's attempts (`TranscriptRefused` naming those it has where it names none of them). */
type Asked = { readonly attempt?: number };

/** The attempt a transcript read names, the latest where it names none, or none where the task has none; refused as `attemptRefusal`. */
const attemptAsked = <A extends { readonly n: number }>(attempts: readonly A[], attempt: number | undefined) => {
  const refused = attemptRefusal(attempts, attempt);
  if (refused !== undefined) return Effect.fail(new TranscriptRefused({ reason: 'BadArgument', message: refused }));
  return Effect.succeed(attempt === undefined ? attempts.at(-1) : attempts.find((a) => a.n === attempt));
};

/**
 * Why `list` refuses what it was handed, or `undefined` for nothing or one list of task ids.
 * @param args Every argument `list` was handed.
 */
export const listRefusalOf = (args: readonly unknown[]) => {
  const [taskIds] = args;
  return args.length > 1 || (taskIds !== undefined && (!Array.isArray(taskIds) || !taskIds.every((id) => typeof id === 'string')))
    ? `takes the task ids to view, a list of strings, or nothing for every task; it was handed ${args.map((a) => JSON.stringify(a)).join(', ')}.`
    : undefined;
};

/**
 * The engine's verbs, each an Effect with what refuses it on its error channel, a tagged error whose message says what to do
 * instead: `FileRefused`, `TickRefused`, `AdmitRefused`, `ListRefused`, `TranscriptRefused`, `OutputRefused`, `FollowRefused`,
 * `SayRefused`, `QuotaRefused`, `StopRefused` for `stop`, `InputRefused` for `answer` and `close`, `BodyRefused` for `sweep` and
 * `removeBody`, `ForgetRefused` for `forget`, `KeptRefused` for `kept`, `RecordsRefused` for `removeRecords` and `strayRecords`,
 * `CompactRefused` for `compact`, and `DrainRefused` for `drain`. `SayUnsent` is `say`'s failure that is not a refusal; a `JournalError`
 * or a `RunnerError` is the store's or the harness's. `refusalWords(verb)` words a refusal as `ae` says it. `watch`, `io` and `up`
 * succeed at once: `watch` and `up` with a handle that stops them.
 */
export type EngineShape = {
  /**
   * File work. Returns the task id. Nothing runs until a tick. A task that names no harness is filed on the default one
   * (`defaultHarness`, else the first configured), named on its record and its view, so a layer above that pools by harness
   * counts it with an identical task that named it.
   *
   * Refused — `FileRefused`, and nothing journalled — when the task
   * names a harness this engine does not have; a `deadlineSeconds` that is not a number of seconds; a `maxAttempts` or a
   * `resume`, whatever its value, which are retired: the runtime makes one attempt per start; an empty brief, cwd or resumeFrom;
   * a `cwd` that is not absolute; a `priority` that is not a whole number in int32. And in its `config`: a
   * key that is no harness argument, or one filed beside `config` instead — `budgetUsd` among them; a `budgetUsd` that is not dollars
   * above 0, or one its harness would not keep (`codex`); an empty model or effort; a `tools` that is not a list of names; a
   * `disallowedTools` or `allowedTools` that is not a list of permission rules; an `mcp` whose entries are not MCP servers in a
   * `.mcp.json`'s shape; a word its harness does not take (a permission mode or an effort — a `HarnessSpec`'s own `refuses`, or Claude
   * Code's lists); a `contextTokens` that is not a whole number of tokens its harness takes, or any on a harness with no context
   * window to set (`codex`); a `remoteControl` under `config` or beside it, which is Claude Code's flag and goes in `config.claude`,
   * and a `claude.remoteControl` on a `HarnessSpec`, whose process no control request of the Agent SDK reaches (a `'claude'` task
   * takes it, a job's and a long-lived session's alike); a `background`, under `config` or beside it and whatever its value, which ran
   * a session as `claude --bg` and is taken away (`TAKEN_ARGS`); a `claude` on a `HarnessSpec` without `claudeFlags`, which is not
   * Claude Code; and a `codex` that is not an object holding only `trustFrom`, an absolute path, or one on any harness but a
   * `HarnessSpec` with `codexArgs`, which is Codex. A harness brought as a `RunnerOps` is asked only its own `refuses`.
   */
  readonly file: (spec: TaskSpec) => Effect.Effect<string, FileRefused | JournalError>;
  /**
   * One pass: start what may start — every task not queued, and each queued one admitted — notice what ended, settle what
   * is over, and admit the queued tasks the ceiling has room for (`maxConcurrent`), which the next pass starts. Takes nothing:
   * refused with `TickRefused`, nothing read, when handed any argument — a ceiling or pools among them, which
   * are the engine's options.
   *
   * An engine keeps, for as long as it lives, the settled tasks its passes have folded (`core/engine/memo.ts`): a pass reads the
   * feed on from where the last stopped, and reads the journal of a task only when it is not settled, the feed has named
   * it since, or this engine has never folded it and its store holds no valid mark of it (`SettledMark`) — so an engine's first
   * pass reads the journal of each task not marked settled, and none of the feed, and the passes after it read only what changed.
   * A store (`StoreOps`) must therefore put every append on its feed.
   *
   * The report says how long until the engine's next move by its own clock (`TickReport.dueInMs`: a deadline, a grace window, a respawn
   * gap, a restart backoff, the refresh of an MCP token a session in flight uses, which a pass starts and never waits for), so the layer
   * above ticks again at that moment and never on an interval; and an end the stream (`ended`) or the look names is taken by a tick,
   * which that layer makes on it.
   */
  readonly tick: () => Effect.Effect<TickReport, TickRefused | JournalError | RunnerError>;
  /**
   * Let tasks filed `queued` start: journals an `admitted` entry for each whose current turn waits for one, and
   * returns their ids; the next tick starts them. Reads the tasks' records and asks no
   * harness. Idempotent: a task already admitted, not filed queued, or whose turn has started is left as it is, and not
   * returned. Refused — `AdmitRefused`, and nothing journalled for any of them — when one
   * is a task this engine has no record of, or has settled.
   */
  readonly admit: (taskIds: readonly string[]) => Effect.Effect<string[], AdmitRefused | JournalError>;
  /**
   * One task, off one read of its journal. A settled task is read off its record, on every harness, and no registry is asked:
   * its phase is its outcome, and a sighting would give it nothing else but its session's id — `waitingFor` is only a
   * `needs-human` phase's, and `usage` only an attempt in flight's. Its session's id is the harness's own (`nativeId`) where it
   * can `find` one, found by name when the record lacks it, and otherwise the handle its harness reported when the attempt
   * ended: what the harness lists the session by and what its `logs` take (a detached runner's is the attempt's name, never
   * `nativeId`: a check's `logs` are its verdict). An attempt in flight is observed, as a pass observes: its phase is its
   * session's state, and only a registry has that. A task not settled with no attempt in flight is read off its record on a
   * harness that can `find`, and observed on one that cannot.
   *
   * Whatever is observed is observed on the task's own harness — the one `logs` and `transcript` ask — and no other, since no
   * other registry can name its session; a harness that can be told which sessions (`observeFor`) is told this task's own, so a
   * view of a Claude Code job reads its own run file and no other job's. A registry that cannot be read this time is nothing
   * observed, as a pass reads it. A task on a harness this engine does not have is read off its record, and no harness is
   * asked. `usage` is the attempt in flight's; an ended attempt's is on `state.attempts`.
   */
  readonly view: (taskId: string) => Effect.Effect<TaskView, JournalError>;
  /**
   * The task's path through its lifecycle, replayed off its journal alone: for each entry, from its filing to now, the state the
   * journal says once the entry is on it, the entry's kind and its `at` (`LifecycleTransition`). Writes nothing and asks no harness. A task
   * this engine has no record of has an empty path; a journal that does not read fails with its `JournalError`.
   */
  readonly path: (taskId: string) => Effect.Effect<LifecycleTransition[], JournalError>;
  /**
   * Every task in the store, each journal read, over one observation of every harness. Given `taskIds`, those tasks alone, in that
   * order with no id twice: each journal read once, and every harness looked at once for the tasks among them in flight — told which
   * sessions where it can be, so Claude Code jobs cost a read of their own run files — and not at all when none
   * is. A view of a settled one is read off its record, as `view` reads it, but for a session id no record has, which `view` looks up
   * and this does not.
   *
   * A task whose journal does not read — an entry no runtime wrote — is left out of `views` and named in `unreadable`, once, with why
   * in the words the pass says it with (`TickReport.unreadable`): every other task is answered all the same. Any other failure, a
   * store that cannot be listed or a harness that cannot be observed for `list()`, fails the call. Handed anything but a list of task
   * ids, or more than one argument, it is refused with `ListRefused`, nothing read.
   */
  readonly list: (taskIds?: readonly string[]) => Effect.Effect<TaskList, ListRefused | JournalError | RunnerError>;
  /**
   * The tasks not over, in the store's order: each not settled, or whose last attempt has no end on record. Read as `list(taskIds)`
   * reads them, a journal that does not read named in `unreadable`; what a caller that asks which sessions run reads in place of
   * `list()`, since it opens no journal of a task the store marks settled (`SettledMark`), however many it keeps.
   */
  readonly unfinished: () => Effect.Effect<TaskList, JournalError | RunnerError>;
  /**
   * Ask a task to stop. Takes effect on the next tick, and confirms on the one after. Refused — `StopRefused`, and nothing
   * journalled — for a task this engine has no record of, one that has settled, and one asked to stop already.
   */
  readonly stop: (taskId: string) => Effect.Effect<void, StopRefused | JournalError>;
  /**
   * What the task's session printed, asked of the task's own harness rather than of whichever listed the session this pass: a
   * session its harness has released is in no observation, and its transcript is still there to read. `(no session yet)`
   * before its harness names one.
   */
  readonly logs: (taskId: string) => Effect.Effect<string, JournalError | RunnerError>;
  /**
   * The conversation of the task's session — the one `logs` reads, asked of the task's own harness alone, since no other
   * registry can name it — as events from `after` on, and the `cursor` to ask again from. Pull-only: poll with the cursor
   * the last read returned; nothing is pushed. No session yet is no events, and the cursor asked with — or one from the
   * start — so a moment the registry could not be read costs a caller a poll, not a read from the start. The cursor of the
   * start is handed to no runner: the session is read from its start.
   *
   * An attempt that has ended is read by the session id the journal recorded, and no registry is asked.
   * One in flight is found by name when its harness can `find` it, and by observing its harness when it
   * cannot or finds none; a registry that cannot be read this time is nothing observed, as a pass reads
   * it: no events, and the cursor given back.
   *
   * Refused — `TranscriptRefused` — for a task this engine has no record of;
   * a harness that keeps no conversation this engine can read (a `HarnessSpec` or a `RunnerOps`
   * without `transcript`); and, for the engine's own readers (`claude` and a `HarnessSpec`), an
   * `after` that none of them gave. A brought runner's cursor is its own, and passed through.
   *
   * `options.attempt` names an earlier attempt to read, by its `n` — `kubectl logs --previous` — and the latest is read where it names
   * none; refused for a number that is no attempt the task has, naming those it has.
   */
  readonly transcript: (
    taskId: string,
    after?: TranscriptCursor,
    options?: { readonly attempt?: number },
  ) => Effect.Effect<Transcript, TranscriptRefused | JournalError | RunnerError>;
  /**
   * One stream of the task's latest attempt, `stdout` or `stderr`, as its harness kept it whole, or its last `lastBytes` bytes:
   * read from that stream alone, never the log both are mixed in. Of a long-lived command (`restartPolicy: 'Always'`), what is still
   * kept: its latest part, which `outputPage` says is no more than that and this does not. `undefined` before an attempt, or when the
   * harness kept none for it. Observes nothing. Refused — `OutputRefused` — for a `stream` that is neither, a
   * `lastBytes` that is not a positive whole number, a task this engine has no record of, and a harness that keeps no whole
   * streams (any but a `HarnessSpec` with `streams`, or a `RunnerOps` with `output`).
   */
  readonly output: (
    taskId: string,
    stream: 'stdout' | 'stderr',
    lastBytes?: number,
  ) => Effect.Effect<string | undefined, OutputRefused | JournalError | RunnerError>;
  /**
   * A page of one stream of one of the task's attempts, the latest where `attempt` names none: at most `lines` lines out of one window
   * of at most `bytes` bytes, whatever the stream holds, so a process kept running is read without reading all it ever printed. The last
   * lines where the read names no place; those before the byte `before`, or on from the byte `from`, each a page's `from` or `to`. A page
   * holds whole lines, but for the stream's last while it is written and a line longer than the window, which it is given a part of; its
   * ends never fall inside a character, and `size` is how many bytes the stream had printed. A long-lived command
   * (`restartPolicy: 'Always'`) keeps the latest part of what it prints, and that of its last five attempts: a place whose bytes are gone
   * is read as the first byte kept, and a page there, or of an attempt no longer kept, empty, says `gone`. `undefined` before an attempt,
   * or when the harness kept no stream for it. Observes nothing. Refused — `OutputRefused` — for a `stream` that is neither, `from`
   * with `before`, a place that is no whole number from 0, a `lines` or a `bytes` that is none from 1, a task this engine has no record
   * of, a harness that reads no page of its streams, and an `attempt` the task has not.
   */
  readonly outputPage: (
    taskId: string,
    stream: 'stdout' | 'stderr',
    ask: OutputPageRead,
  ) => Effect.Effect<OutputPage | undefined, OutputRefused | JournalError | RunnerError>;
  /**
   * What the session of the task's attempt in flight holds of the machine now: its memory in use, file cache left out, and the CPU time
   * it has used, read off its own scope when asked and kept nowhere. `undefined` where the task has no record or no attempt in flight, or
   * its session runs in no scope of its own on this host, which is never estimated. Observes nothing.
   */
  readonly inUse: (taskId: string) => Effect.Effect<SessionInUse | undefined, JournalError | RunnerError>;
  /**
   * The session of the task's latest attempt followed live, as its harness says it: the session's state first, then each moment once
   * and in order — a piece of the text being written (`partial`), the transcript's whole events with the cursor after them, a state
   * changed — until the session is over. What was written before the follow is read by `transcript`. `undefined` before an attempt.
   * Observes nothing; the stream fails as a `RunnerError` where the harness refuses this session (one ended, `refused`) or cannot
   * read it. Refused — `FollowRefused` — for a task this engine has no record of, and a harness that does not stream (a `RunnerOps`
   * without `follow`).
   */
  readonly follow: (taskId: string) => Effect.Effect<Stream.Stream<Followed, RunnerError> | undefined, FollowRefused | JournalError>;
  /**
   * Tell the task's session something while it runs — `kubectl attach` with its audit line. `text` is handed, as
   * given, to the session of the attempt in flight through the task's own harness, and then journalled as a
   * `said` entry — `at`, `attempt`, `text`, `after` — which is returned, and which `view` carries as `state.said`. `after` is
   * the last event the session's transcript held, read before the words go (`transcriptEndOf`): what the session writes of
   * them comes after it in its transcript, whatever either clock reads. `options.by` is who says them, in the caller's words, and
   * `options.actor` the same as the caller's own fields: both are journalled with them, and never read by `decide`.
   *
   * A task that has started no attempt has no session to hand them to, and they are kept for its first: journalled as a `said` with
   * `ahead: true`, for attempt 1, and held by the brief that attempt is spawned with, under `## Said before you started`, with who said
   * them. The answer is that entry, so a caller tells words kept from words delivered by its `ahead`. The store takes a kept word only
   * before the attempt's `starting` entry, so a word said as the attempt starts is in its brief or handed to its session, once. Between
   * that entry and the harness listing the session, the session is looked for again, up to fifteen seconds from the start, and the
   * request waits meanwhile. Nobody is handed words kept for a task stopped before it started: they stay on its journal.
   *
   * The words go before the entry: a `said` on the record is words a harness took, and a `say` that fails has
   * journalled nothing. What the session makes of them is its own affair, and `decide` never reads them. Words
   * taken are not words read: a harness may still set them aside (Claude Code: its `crossSessionInbound`
   * setting, a rate limit, an identical repeat), and says nothing back when it does. A session its harness lists
   * `blocked` is told too, as a working one is, and reads the words only if it moves again: one waiting on a permission
   * prompt nobody answers keeps them queued, and a stopped or continued one has lost them. Which wait a session is in is not
   * refused on. A long-lived session idle between turns takes the words as its next turn.
   *
   * Refused — `SayRefused`, and nothing sent or journalled — in this order, what the
   * record says before what the harness says, so a settled task's harness is not asked: an empty `text`; a task this
   * engine has no record of; once the task has started, a harness with no channel into a running session (a `HarnessSpec`, in its own
   * words, or a `RunnerOps` without `say`), and a harness that reads no brief at any time; a task that has settled, or has been asked to
   * stop; one whose attempt has ended; then, off its harness, an attempt its harness still does not list; a session its harness lists
   * ended; and a task on a remote A2A agent whose Task is at work, since A2A lets its caller speak only once the Task asks for input. A
   * registry that cannot be read this time — on `claude`, a session whose run file is there that its listing does not show — or words the
   * harness did not take, fail with `SayUnsent`, its `cause` what failed: ask again.
   *
   * A Claude Code job on its own process is told on its stdin: the words go to an inbox its worker writes on as the
   * next user message, which the job takes into the turn it is working. Once it has given its result its input
   * is closed, and words said then are not taken — a `SayUnsent`, since the job is still
   * `working` until it exits, and its record settles on the next tick. Words said in the half second before its
   * result are taken and may never be read.
   */
  readonly say: (taskId: string, text: string, options?: SayOptions) => Effect.Effect<Said, SayRefused | SayUnsent | JournalError>;
  /**
   * End the turn the task's session is in, and leave the session open — `kubectl exec` of an escape key, not a kill. The running turn
   * stops where it is, its own result closes it keeping what it wrote, and the session answers the next words said to it under the
   * same id. Answers when it was asked, and of which attempt (`Interrupted`).
   *
   * Journals nothing, and is no lifecycle verb: no entry of it is on the record, and the next pass reads the session's state as it
   * reads any other, so an interrupt asked twice ends one turn and refuses the second. What the session makes of being cut is its own
   * affair: nothing of ours is said to it.
   *
   * Refused — `InterruptRefused`, and nothing sent — in this order, what the record says before what the harness says: a task this
   * engine has no record of; a harness that cannot end a turn without ending its session (every harness but Claude Code attached on
   * the Agent SDK); a task that has settled, or has been asked to stop; one with no attempt in flight; then, off its harness, an
   * attempt its harness does not list; a session its harness lists ended; a long-lived session open and waiting for its next
   * words, which has no turn in it (`idleOf`); and a session whose own runner cannot end a turn, in that runner's words (a Claude
   * Code job on its own process, under the one `claude` harness that offers the verb). A harness that could not be read, or
   * that did not take the request, fails with `InterruptUnsent`, its `cause` what failed: ask again.
   */
  readonly interrupt: (taskId: string) => Effect.Effect<Interrupted, InterruptRefused | InterruptUnsent | JournalError>;
  /**
   * Answer a call of the task's running session that is held open waiting on a person (`TaskView.asks`): the ask by the id the view
   * gave it, and each question's answer by the question's own text. The held call returns the answer to the session as its own
   * result, so the session reads it as if it had asked a person at a terminal. Answers when it was answered, and of which attempt
   * (`AskAnswered`).
   *
   * Journals nothing, and is no lifecycle verb: no entry of it is on the record, and the next pass reads the session's asks as it
   * reads any other fact of it, so the same ask answered twice answers it once and refuses the second.
   *
   * Refused — `AnswerRefused`, and nothing answered — in this order, what the record says before what the harness says: a task this
   * engine has no record of; a harness that holds no call open for a person (every harness but Claude Code attached on the Agent
   * SDK, where the task says a person can be asked, `config.mayAsk`); a task that has settled, or has been asked to stop; one with
   * no attempt in flight; then, off its harness, an attempt its harness does not list; a session its harness lists ended; and an ask
   * its session does not hold open, a question already answered included. A harness that could not be read, or that did not take the
   * answer, fails with `AnswerUnsent`, its `cause` what failed: ask again.
   */
  readonly answerAsk: (taskId: string, given: Answering) => Effect.Effect<AskAnswered, AnswerRefused | AnswerUnsent | JournalError>;
  /**
   * What a harness's subscription has left (`HarnessQuota`), asked of `harness`, or of the default harness when none is named: the
   * plan's limits, each with its use and its reset, or why there are none. Claude Code answers it, as `claude`, by
   * starting the `claude` on PATH with its `get_usage` request: no prompt, no model called. Every way the ask goes is an answer —
   * no `claude` on PATH is `missing`, one that ends or does not answer in time is `failed` or `timeout` — never a failure.
   *
   * Each call is one ask: nothing is kept, so a caller that reads often keeps the answer itself, since the usage endpoint behind
   * Claude Code's answer is reported to refuse an account that asks in bursts. No session is touched, and nothing is journalled.
   *
   * Refused — `QuotaRefused` — in this order: an argument that is not one harness's name; a harness this
   * engine does not have, naming the ones it has; and one that reports no quota (`codex`, a `HarnessSpec`, a remote A2A agent, a
   * runner without `quota`), naming the ones that do.
   */
  readonly quota: (harness?: string) => Effect.Effect<HarnessQuota, QuotaRefused | RunnerError>;
  /**
   * The models the harness `harness` lists for a session, by canonical id (`RunnerOps.models`), asked of the harness and of no session:
   * one ask each call, nothing kept and nothing journalled. `undefined` where the harness lists none: one this engine does not have, or
   * whose runner has no `models` (`codex`, a command, a remote A2A agent) — never a failure; a harness that could not be asked fails
   * with the reason, as a `RunnerError`.
   */
  readonly models: (harness: string) => Effect.Effect<readonly ListedModel[] | undefined, RunnerError>;
  /**
   * The state of each of `servers` — a record of them, every one in one short-lived Claude Code session with the servers
   * inline, asked until no server is `pending` or `MCP_SETTLE_MS` passed, and ended (`mcpServersRead`): `connected`, `needs-auth`,
   * `failed`, `pending` or `disabled`, the harness's own words carried and never re-worded, with the tool count of a connected one
   * and the error of a failed one. No turn begins, so the read costs no token; it costs one CLI spawn, whatever the record's size.
   * No task is touched and nothing is journalled.
   *
   * The bytes handed over are `mcpServerOf`'s, the same a task's own session will be given, so a sign-in made against what this read
   * judged is the sign-in that session finds.
   *
   * A look that failed answers `{ read: false, why }` and never an empty list: an absence read off a failed look is not an absence,
   * and a caller reads that as "the state is unread", never as `needs-auth`.
   *
   * Refused — `McpStateRefused`, and nothing opened — in this order: a record that is not a map of servers by name; an empty record;
   * an entry with no `url`, a server the harness starts having no connection to report; and an engine with no Claude Code harness,
   * naming the harnesses it has.
   * `harnessFolder` is the harness folder of the caller the server is recorded for (`HarnessArgs.harnessFolder`): the harness runs under
   * it, so its
   * per-server memory of a sign-in is the folder's alone and two callers' same-named servers never share one; absent, the engine's own.
   */
  readonly mcpState: (servers: Record<string, RemoteMcpServer>, harnessFolder?: string) => Effect.Effect<McpServersRead, McpStateRefused>;
  /**
   * A sign-in to `name`, a remote server with an OAuth client, started (`service/mcp-sign-in.ts`). The road is chosen from what its
   * provider advertises (`routeOf`): by a code (`route: 'device'`), answered at once with the code to type, the provider's page to
   * type it at and when it stops being good, the engine polling the provider for the token, holding it in its own store and giving every
   * session a `headersHelper` that reads it, refreshed with no person present; or by the browser (`route: 'browser'`),
   * Claude Code's own sign-in, answered with the address the person opens and when the sign-in stops waiting, which needs a callback
   * port. The sign-in is held in this engine's memory until the server reads `connected`, the person cancels it (`mcpSignOut`) or its
   * time passes. No task is touched and nothing is journalled.
   *
   * Refused — `McpSignInRefused` — for a server with no OAuth client (or, by the browser, no callback port), an engine with no Claude
   * Code harness, a provider that could not be asked or gave no code, and (`Held`) a sign-in to the server that still waits, or a
   * callback port another browser sign-in still waits on.
   * `harnessFolder` is the harness folder of the caller the server is recorded for (`HarnessArgs.harnessFolder`): the harness runs under
   * it, so its
   * per-server memory of a sign-in is the folder's alone and two callers' same-named servers never share one; absent, the engine's own.
   */
  readonly mcpSignIn: (name: string, server: RemoteMcpServer, harnessFolder?: string) => Effect.Effect<McpSignInStarted, McpSignInRefused>;
  /**
   * The state of `name`'s last sign-in asked of this engine, from memory, spawning nothing: `none` where none was asked, or where this
   * engine restarted since. While one waits it carries what the sign-in answered (`started`), so a page opened later draws it again.
   * A sign-in is kept by the server's name and its `harnessFolder`, as `mcpSignIn` is asked.
   */
  readonly mcpSignInState: (name: string, harnessFolder?: string) => Effect.Effect<McpSignInState>;
  /**
   * The address a person's browser was sent back to once they approved `name`'s sign-in by the browser, pasted where the browser runs
   * on another machine than this engine, handed to the waiting sign-in's session (`mcpSubmitOAuthCallbackUrl`); the sign-in then
   * settles as it would have had the browser reached the callback port, and its state is answered as it stands. The address is put in
   * no refusal and no log. Refused — `McpSignInRefused`, its `reason` saying why — where no sign-in to `name` waits (`NoneWaiting`),
   * and where the address is not that sign-in's redirect with a code and a state (`callbackRefusal`), nothing handed on.
   * The sign-in is the one kept for `name` and `harnessFolder`.
   */
  readonly mcpSignInCallback: (name: string, url: string, harnessFolder?: string) => Effect.Effect<McpSignInState, McpSignInRefused>;
  /**
   * `name`'s sign-in ended: a waiting one, by a code or by the browser, is cancelled (`ended: 'cancelled'`) and its state reads `none`;
   * otherwise the token this engine holds is removed, or Claude Code's sign-in cleared from its store (`claude mcp remove --scope
   * local`, in the folder its sign-in added it in), so a session handed the same bytes reads `needs-auth` (`ended: 'signed-out'`).
   * Refused as `mcpSignIn` is, and kept by `harnessFolder` as it is.
   */
  readonly mcpSignOut: (name: string, server: RemoteMcpServer, harnessFolder?: string) => Effect.Effect<McpSignedOut, McpSignInRefused>;
  /**
   * A harness's own account signed in to, started (`service/harness-sign-in.ts`): answers the address the person opens, and when the
   * sign-in stops waiting, in a state that reads `waiting`. Held in this engine's memory until it settles, the person cancels it
   * (`harnessSignInCancel`) or its time passes; no task is touched and nothing is journalled. Refused — `HarnessSignInRefused` — for a
   * harness with no account sign-in, `Held` where one waits, and `NotStarted` where the harness gave no address.
   */
  readonly harnessSignIn: (harness: string) => Effect.Effect<HarnessSignInState, HarnessSignInRefused>;
  /**
   * The state of `harness`'s last account sign-in, from memory, spawning nothing: `none` where none was asked. Refused as
   * `harnessSignIn` is.
   */
  readonly harnessSignInState: (harness: string) => Effect.Effect<HarnessSignInState, HarnessSignInRefused>;
  /**
   * The one-time code the person pasted back for `harness`'s waiting sign-in, handed on; the answer is the state it ends in, `connected`
   * with the account or `failed`. The code is in no refusal, no state and no log. Refused where none waits (`NoneWaiting`), or where
   * the paste is no code (`empty`, `credential`, `spaced`), nothing handed on.
   */
  readonly harnessSignInCode: (harness: string, code: string) => Effect.Effect<HarnessSignInState, HarnessSignInRefused>;
  /** `harness`'s account sign-in ended: a waiting one is cancelled, and its state reads `none`. Refused as `harnessSignIn` is. */
  readonly harnessSignInCancel: (harness: string) => Effect.Effect<HarnessSignInState, HarnessSignInRefused>;
  /**
   * Answer a task held open (`holdOpen`) that waits for one — phase `input-required`. Journalled as an `input` entry — `at`,
   * `text`, and `config` if given — which is returned, and which `view` carries as `state.inputs`. The next tick starts
   * the task's next turn: an attempt that continues the session that ended (`--resume`), told `text` in place of the
   * brief, with `config` laid over the task's own if given, and admitted at `priority` if given — the turn's own, as a Pod's,
   * which goes before the waiting turns below it and takes the room kept for it (`keptRoom`) — else at the task's filing's. A turn
   * gives its own spend cap and nothing else (`config: { budgetUsd }`, `TURN_ARGS`): the rest of its configuration is the session's
   * it continues. Nothing is sent to any session: none is running.
   *
   * Refused — `InputRefused`, and nothing journalled — for an empty `text`; a `config`
   * with any key but `budgetUsd`, or a `budgetUsd` that is not dollars above 0, or one its harness would not keep (as
   * `file` refuses one); a `priority` that is not a whole number in int32; a `budgetUsd` given beside `config` rather than in it,
   * naming where it goes; a task this engine has no record of; one not filed to be held open; one settled, closed or asked to stop;
   * and one not waiting — an attempt running (`say` reaches it), between attempts, not started, or answered already and its next
   * turn not yet begun. Two answers journalled before the next turn begins are told to it both, in order.
   */
  readonly answer: (taskId: string, text: string, options?: AnswerOptions) => Effect.Effect<Input, InputRefused | JournalError>;
  /**
   * Settle a task held open that waits for an answer: journalled as a `closed` entry, and settled `succeeded`, note
   * `closed`, by the next tick. Refused — `InputRefused`, nothing journalled — as `answer` is, for a task
   * that is not waiting for one. To end one that is running, `stop` it.
   */
  readonly close: (taskId: string) => Effect.Effect<void, InputRefused | JournalError>;
  /**
   * Count the bodies of the store no journal and no feed entry names, put more than a day ago (`BODY_GRACE_MS`), with their bytes;
   * given `{ yes: true }`, remove them, each only if no put came since it was counted, and say those removed and their bytes. A long
   * text a journal holds — a brief's part, a schema, a nudge, an answer — is kept once, as a body named by the sha256 of its text, and
   * read back whole. A store that keeps no bodies has none to count. Refused — `BodyRefused` — for an argument other than nothing or
   * `{ yes }`.
   */
  readonly sweep: (options?: { yes?: boolean }) => Effect.Effect<SweepReport, BodyRefused | JournalError>;
  /**
   * Remove the body `ref`, the sha256 of its text, as `sweep` would. Refused — `BodyRefused`, nothing removed — for a `ref` that is
   * no reference, a body the store does not have, one a journal or the feed still names (naming it), one put within a day, whose
   * line may still be on its way, and one put again while it was being removed.
   */
  readonly removeBody: (ref: string) => Effect.Effect<void, BodyRefused | JournalError>;
  /**
   * Forget the settled tasks `taskIds`: their journals, the files their harness keeps of each session, and their lines in the
   * feed, every cursor keeping its place. Without `{ yes: true }`, count what would go and remove nothing (`forgotten: false`). What
   * a harness keeps of its own, a transcript or a remote party's Task, stays and is named in `left`; given `{ records: true }`, the
   * sessions' records go with them as `removeRecords` removes them, each said on its session's `records`. A body goes only by `sweep`.
   * Refused — `ForgetRefused`, nothing removed, every id asked first — for an argument other than a list of ids and nothing or
   * `{ yes, records }`; a store with no `forget`; an id the store does not list; a journal that cannot be read; a task not settled; one
   * filed on a harness this engine does not have; and one whose harness still lists a session of it, or could not be read.
   */
  readonly forget: (
    taskIds: readonly string[],
    options?: { yes?: boolean; records?: boolean },
  ) => Effect.Effect<ForgetReport, ForgetFailure>;
  /**
   * Remove what the harnesses recorded of the sessions the settled tasks `taskIds` ran and continued, and keep the tasks: their journals
   * and their sessions' files stay, and each reads as it did but for its transcript, said `gone: 'removed'`. Without `{ yes: true }`,
   * count what would go and remove nothing (`removed: false`). A record goes only from the harness folders the tasks were handed and the
   * runtime's own: one in the machine user's own harness folder is left and named, as is one in no folder handed, one a task that has not
   * let its records go still names, and one a journal that does not read might name. A second call finds nothing, and is no error.
   * Refused, `RecordsRefused`, nothing removed, every id asked first: as `forget` refuses.
   */
  readonly removeRecords: (taskIds: readonly string[], options?: { yes?: boolean }) => Effect.Effect<RecordsReport, RecordsFailure>;
  /**
   * The records of sessions no task of the store names, under the harness folders `folders` and the runtime's own, and nowhere else: a
   * folder that is the machine user's own is not looked in, and is named in `left`. With `{ yes: true }` each is removed but one that may
   * be a session at work's, or a journal's that does not read; `sessions` narrows the ask to those ids, and one of them a task names is
   * then said and left. A harness that keeps its records in no folder a task is handed has none to tell. Refused, `RecordsRefused`,
   * nothing removed, for an argument it does not take.
   */
  readonly strayRecords: (
    folders: readonly string[],
    options?: { sessions?: readonly string[]; yes?: boolean },
  ) => Effect.Effect<StrayReport, RecordsFailure>;
  /**
   * What is kept on the disk for the sessions this engine ran, in bytes, by task (`KeptReport`): each listed task's journal, the
   * bodies it is first to name, the files its harness keeps of its sessions, and the harness's own record of each session its
   * journal names by id. Takes nothing, removes nothing and reads no body; a task at work is answered, its `files` as a settled
   * one's, and no record of an attempt still at work, whose id its journal names only once it has ended or the task settled. A
   * record whose task was forgotten is named by no journal, and is counted for none. What could not be measured of a task is said
   * on its `unread`, and stops no other. Refused — `KeptRefused`, nothing measured — for any argument.
   */
  readonly kept: () => Effect.Effect<KeptReport, KeptRefused | JournalError>;
  /**
   * Count the output each harness keeps of its sessions whose worker has ended, with its bytes and what it would take reduced: of a
   * conversation's capture, only what the harness's readers read, and all of it once, the log and the order of its streams, as output is
   * once its session ends (`RunnerOps.compact`); given `{ yes: true }`, reduce it so, one session at a time, and keep what was read of each
   * capture anew. `logs`, `output` and `outputPage` answer after as before; what cannot be reduced so is left whole and named, as is output
   * at work, output kept in parts, what no run file names and a capture its reader refuses. No journal, no final answer and no other
   * file is written. A harness that keeps no session's output on this disk is not asked. Refused — `CompactRefused`, nothing written — for
   * an argument other than nothing or `{ yes }`.
   */
  readonly compact: (options?: { yes?: boolean }) => Effect.Effect<CompactReport, CompactRefused | RunnerError>;
  /**
   * Everything that has happened since `after`, and where to resume. An entry no runtime wrote is skipped, the cursor past it, and
   * said on `refused` (`FeedRefusal`), so it is met by one read and stops no reader. Lines of tasks forgotten since are counted on
   * `forgotten`, the count of those after `after`. A cursor before the oldest line the store keeps has expired: the answer names the
   * cursor the kept lines begin after on `expired`, with those lines, and a task's journal holds the whole history.
   */
  readonly feed: (
    after?: Cursor,
  ) => Effect.Effect<{ entries: FeedEntry[]; cursor: Cursor; refused?: FeedRefusal[]; forgotten?: number; expired?: Cursor }, JournalError>;
  /**
   * Watch everything that happens, as it happens — the engine's event-driven surface.
   *
   * A consumer reacts to work finishing without polling a task or knowing what a tick is. Pushed
   * by the store when it can signal (the file store watches the feed), and backed by a timer so
   * that a store which cannot signal — or an OS that drops the event — costs latency rather than
   * correctness. Delivery is in order and at-least-once; starting at
   * 0 replays the feed the store keeps first, and a cursor before what it keeps is said to `onError` (`expired`). An entry no
   * runtime wrote is skipped, and said to `onError` as an `Error` naming it.
   *
   * One read of the feed runs at a time, so a push and a tick of the timer that arrive together never deliver an entry twice
   * or out of order. The timer holds the process open until `stop()`, whatever the store: a store pushes only
   * where it can (`subscribe`), and one that cannot is watched all the same.
   */
  readonly watch: (options: {
    onEntry: (entry: FeedEntry) => void | Promise<void>;
    from?: Cursor;
    intervalMs?: number;
    onError?: (e: unknown) => void;
  }) => Effect.Effect<{ stop: () => void }>;
  /**
   * The ids of the tasks whose detached sessions have just ended, as their workers say it on the store's socket, one for each message. It
   * only wakes: the run file is the record and `tick` the only thing that takes an end. The socket opens when the stream runs and closes
   * with it, so one process subscribes per store; a second is refused (`EndedRefused`). A message lost, or sent while nobody listens, is
   * found by `look`.
   */
  readonly ended: () => Stream.Stream<TaskId, EndedRefused>;
  /**
   * A look at the sessions the last pass left at work, and only them: the tasks whose sessions have ended since, for the next pass to
   * take. It reads no feed and no journal and writes nothing. An engine that has made no pass names none.
   */
  readonly look: () => Effect.Effect<LookReport, RunnerError>;
  /**
   * Whether this machine walls its sessions, as the engine's next start reads it (`WallRead`): it does, or what it lacks and the commands
   * that mend it. The machine is asked by a child process, waited for at the first read alone; a missing answer is asked again behind
   * a read once it is 10 s old, so a wall installed while the engine runs is found with no restart.
   */
  readonly wall: () => Effect.Effect<WallRead>;
  /** What this engine's reads, spawns and observes have cost so far (`EngineIo`): running totals, read by nothing in the engine. */
  readonly io: () => Effect.Effect<EngineIo>;
  /**
   * `program` run in a tally of its own (`Tally`): inside it, `io` answers what the program and all it starts have read, spawned and
   * observed, and never another caller's work in the same moment, which the process's totals count beside it. Fails, dies and is
   * interrupted as `program` is.
   */
  readonly tallied: <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  /**
   * Make this process the holder of the Claude Code sessions the engine runs attached (`harness/claude/attached.ts`), for as long as
   * the scope it is taken in lasts: while held, a Claude Code task that runs to its end is spawned attached on the Agent SDK, and a
   * session parked, or left by a holder that is gone, is resumed under its own id on the next look. As the scope closes it holds back
   * the new tool calls of each session with none in flight, waits at most `LET_GO_MS` for each call in flight to end, then stops each
   * session and parks it for the next holder, a call it cut at that bound kept on the session's run file and said on the log. A
   * Claude Code job — a task with no `restartPolicy` — runs on its own process (`bin/ae-claude-job.ts`) whether or not the sessions are
   * held, so the hold neither takes it nor ends it (`drainSessions` holds it); an engine that never takes the hold refuses a long-lived
   * task's spawn `unstartable`: a long-lived Claude Code session runs attached, and nowhere else.
   *
   * Answers what the hold serves (`Served`): a loopback port of its own, speaking A2A as a reading surface alone — the card,
   * `GetTask` and `SubscribeToTask` — behind one bearer token, for the sessions of each harness that declares `hold`, and no
   * other: those are the ones this process holds attached, and the only ones another process cannot read live
   * for itself. The address, the token and each harness's card are for whoever started the engine to pass on to a viewer
   * (`EngineOptions.holder`); the port and the token last exactly as long as the scope. `null` for an engine with no such
   * harness, which holds nothing and serves nothing.
   */
  readonly hold: () => Effect.Effect<Served | null, never, Scope.Scope>;
  /**
   * Hold back the new tool calls of the attached sessions the process `holder` holds, each at its hook until the drain is lifted or the
   * process that put it ends, or with `null` lift it. A call in flight runs on, and so does a call that belongs to one, or the call in
   * flight could never end; another process's holder is not held. Refused — `DrainRefused` — for a holder that is neither a process id
   * nor null.
   */
  readonly drain: (holder: number | null) => Effect.Effect<void, DrainRefused>;
  /**
   * Put the store's sessions' drain, with how long a call in flight is given to finish (`graceMs`), or with `null` lift it. While it stands
   * every Claude Code session finishes its call in flight and holds its next main-thread call at its hook. A job, on its own process,
   * past the grace with a call in flight, or held past its bound, ends itself parked, and the engine continues it as the same try once
   * the drain is lifted. An attached session, past the grace with a call in flight, has its turn interrupted by its holder and the cut
   * call kept, and is told the cut once the drain is lifted, under the same session. Put again with the grace it stands with, the drain
   * is kept as it stands, its `at` unmoved, so a pass may put it on every tick; put with another grace, it is stamped anew, so a grace
   * of 0 cuts at once. Apart from the holder's drain (`drain`): a restart drains and lifts its holder and neither holds nor releases the
   * jobs. Refused — `DrainRefused` — for anything but `{ graceMs }` of whole milliseconds from 0 with no other key, or null.
   */
  readonly drainSessions: (given: { graceMs: number } | null) => Effect.Effect<void, DrainRefused>;
  /**
   * Tick on a timer until stopped. Ticks never overlap: a beat that comes while a tick runs is skipped, so a tick that
   * outruns the interval is not joined by a second pass over the same store. The timer holds the process open, as a control
   * loop must: `stop()` gives the process back.
   */
  readonly up: (options?: {
    intervalMs?: number;
    onTick?: (r: TickReport) => void;
    onError?: (e: unknown) => void;
  }) => Effect.Effect<{ stop: () => void }>;
};

/** The W3C trace context of the span this runs in (`traceparentOf`): the filing's, for its sessions to join; undefined where none is. */
const filingSpan = Effect.currentSpan.pipe(Effect.match({ onFailure: () => undefined, onSuccess: traceparentOf }));

/** An observe count with nothing counted: a harness this engine has not observed yet. */
const NONE: ObserveCount = { calls: 0, ms: 0, listed: 0, spawned: 0, unread: 0 };

/** The harnesses' observe counts as they stand, each copied, so a later call does not move what was read. */
const copyOf = (observed: Record<string, ObserveCount>) =>
  Object.fromEntries(Object.entries(observed).map(([name, o]) => [name, { ...o }]));

/** `Engine.io`: the innermost tally's open where it is asked, else the process's totals and this engine's observes; each a copy. */
const ioHere = (observedNow: () => Record<string, ObserveCount>) => {
  const t = talliesHere().at(-1);
  return t ? { ...t.counts, observed: copyOf(t.observed) } : { ...ioCounts(), observed: observedNow() };
};

/** `Engine.io` over this engine's observes, and `Engine.tallied`. */
const ioVerbsOf = (observedNow: () => Record<string, ObserveCount>) => ({
  wall: () => wallNow,
  io: () => Effect.sync(() => ioHere(observedNow)),
  tallied: talliedVerb,
});

/** `Engine.tallied`: `program` forked as a fiber that starts with a fresh tally open, and joined; interrupted with its caller. */
const talliedVerb = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Effect.context<R>(), (context) => {
    const fiber = tallied({ counts: noCounts(), observed: {} }, () => Effect.runForkWith(context)(program));
    return Effect.onInterrupt(Fiber.join(fiber), () => Fiber.interrupt(fiber));
  });

/**
 * `up` over `tick`, a pass: one pass every `intervalMs` (3 s by default), none while the last still runs, each report handed to
 * `onTick` and each failure to `onError`, until the handle's `stop`.
 */
const upOf = (tick: EngineShape['tick']) =>
  ((o = {}) =>
    Effect.sync(() => {
      const every = o.intervalMs ?? 3_000;
      let running = false;
      let stopped = false;
      const timer = setInterval(async () => {
        if (running || stopped) return;
        running = true;
        try {
          o.onTick?.(await Effect.runPromise(tick()));
        } catch (e) {
          o.onError?.(e);
        } finally {
          running = false;
        }
      }, every);
      return {
        stop: () => {
          stopped = true;
          clearInterval(timer);
        },
      };
    })) satisfies EngineShape['up'];

/** `logs` of the task `view` reads, asked of its own harness: `(no session yet)` before its harness names one. */
const logsOf = <E, R>(view: Effect.Effect<TaskView, E, R>, harnessOf: (state: State) => Harnessed) =>
  Effect.gen(function* () {
    const v = yield* view;
    if (!v.sessionId) return '(no session yet)';
    return yield* harnessOf(v.state).runner.logs(v.sessionId);
  });

/**
 * Why `quota` refuses the harness `name` of those `declared`, by the reason `verbHarnessOf` gives: a name this engine does not have,
 * naming the ones it has; or one that does not declare `quota`, or none that does, naming the ones that do.
 * @param reason Why `verbHarnessOf` found no harness: a name unknown, or none that declares `quota`.
 * @param name The name of the harness asked.
 * @param declared The engine's harnesses, each with what it declares.
 */
export const quotaRefusalOf = (reason: VerbRefusal, name: string, declared: readonly HarnessDeclared[]) => {
  if (reason === 'unknown')
    return `\`${name}\` is not a harness this engine has. Its harnesses are: ${declared.map((h) => h.name).join(', ')}.`;
  const some = takersOf('quota', declared);
  return `the \`${name}\` harness reports no quota. ${some.length ? `Ask one that does: ${some.join(', ')}.` : 'None of the harnesses this engine has does.'}`;
};

/**
 * `quota` over `runners`, the engine's harnesses as the seam offers them: the quota of the harness named, or with none named of
 * `fallback`, the default harness, where it declares `quota`, else of the first that does (`verbHarnessIn`), as its runner answers it
 * (`RunnerOps.quota`). Refused with `QuotaRefused`, in this order: an argument that is not one harness's name; a harness this engine
 * does not have; and one that declares no quota, or none that does (`quotaRefusalOf`). Each call is one ask, and nothing is
 * journalled.
 *
 * Traced only where it asks a harness, as `Engine.quota` with the `harness` asked: a refusal asks nothing and makes no span, so a
 * harness that reports no quota, asked as every harness is, is no error on a trace.
 */
const quotaVerbOf = (runners: Record<string, SeamOps>, declared: readonly Harnessed[], fallback: string) =>
  Effect.fnUntraced(function* (harness?: string) {
    const refuse = (message: string, reason: RefusalReason = 'Unsupported') => Effect.fail(new QuotaRefused({ reason, message }));
    const args = [...arguments];
    if (args.length > 1 || (harness !== undefined && typeof harness !== 'string')) {
      return yield* refuse(
        `takes one harness's name, or nothing for the default harness (\`${fallback}\`); it was handed ${args.map((a) => JSON.stringify(a)).join(', ')}.`,
        'BadArgument',
      );
    }
    const taken = verbHarnessIn('quota', harness, declared, fallback);
    if (taken.kind === 'refused') return yield* refuse(quotaRefusalOf(taken.reason, harness ?? fallback, declared));
    const ask = own(runners, taken.name)?.quota;
    if (!ask) return yield* refuse(quotaRefusalOf('undeclared', taken.name, declared));
    return yield* ask.pipe(Effect.withSpan('Engine.quota', { attributes: { harness: taken.name } }));
  });

/**
 * `models` over `runners`: the models the harness named lists (`RunnerOps.models`), or `undefined` for one this engine does not have or
 * whose runner lists none. Traced only where it asks a harness, as `Engine.models`.
 */
const modelsVerbOf = (runners: Record<string, SeamOps>) => (harness: string) => {
  const ask = own(runners, harness)?.models;
  return ask === undefined ? Effect.succeed(undefined) : ask.pipe(Effect.withSpan('Engine.models', { attributes: { harness } }));
};

/**
 * `ops` with its observes counted into `observed`, under `name`, on the way (`ObserveCount`): each call, its time, what it listed, the
 * registries it asked (`spawned`), and whether it left anything unread, a failed look counting as unread.
 */
const countedInto =
  (observed: Record<string, ObserveCount>) =>
  <R extends RunnerOps>(name: string, ops: R) => {
    const count = <A>(look: Effect.Effect<A, RunnerError>, read: (a: A) => { listed: number; unread: boolean }) =>
      Effect.suspend(() => {
        const t0 = performance.now();
        const spawned = countsHere().spawned;
        return Effect.onExit(look, (exit) =>
          Effect.sync(() => {
            const ms = performance.now() - t0;
            const more = countsHere().spawned - spawned;
            const r = Exit.isSuccess(exit) ? read(exit.value) : { listed: 0, unread: true };
            for (const into of [observed, ...talliesHere().map((t) => t.observed)]) {
              const o = (into[name] ??= { ...NONE });
              o.calls++;
              o.ms += ms;
              o.spawned += more;
              o.listed += r.listed;
              if (r.unread) o.unread++;
            }
          }),
        );
      });
    const observeFor = ops.observeFor;
    return {
      ...ops,
      observe: count(ops.observe, (m) => ({ listed: m.size, unread: false })),
      ...(observeFor
        ? {
            observeFor: (expected: readonly ExpectedSession[]) =>
              count(observeFor(expected), (o) => ({ listed: o.seen.size, unread: o.unread.size > 0 })),
          }
        : {}),
    };
  };

/**
 * The verbs a person writes to the session of a task in flight, over the journal and the harnesses: `say` and `interrupt`, which both
 * take what `interruptVerbOf` takes.
 */
const writtenVerbsOf = (...given: Parameters<typeof interruptVerbOf>) => ({
  say: sayVerbOf(...given),
  interrupt: interruptVerbOf(...given),
  answerAsk: answerVerbOf(...given),
});

/**
 * The engine over `options` that `Engine.layer` builds: the file-backed store under the `root` given — required, with no default — or
 * the `journal` given, and the `harnesses` given — by default `claude`, `codex` and `command`. Built once, and shared by every
 * verb:
 *
 * - the store, and its `subscribe` where it has one (the file store's does), which pushes to `watch`;
 * - each harness behind its A2A agent, reached through the SDK's client in this process (`a2a/client.ts`): the agent holds
 *   nothing, and answers a task it never started off the harness and this journal, so a restart loses no session. A remote
 *   agent is A2A already, spoken to by the SDK's client over HTTP, and wrapped in no seam of ours;
 * - every observe of a harness — a pass's, a view's, and an `observeFor`, an observe told what to look for — made through its
 *   runner and counted on the way (`ObserveCount`, `io`), where `spawned` says whether it asked a registry;
 * - one memo of the settled tasks its passes may skip (`core/engine/memo.ts`), which lives as long as this engine, and a new engine
 *   starts from the store's settled marks, folding on its first pass every task it holds none of;
 * - what its passes admit under (`admissionOf`): `maxConcurrent`, `unschedulable`, and each harness's pool; and whether the sessions' drain
 *   stands, read off its store's file once per pass (`passReadsOf`).
 *
 * Fails with `EngineRefused` for what `optionsRefusalOf` refuses.
 */
/**
 * The verbs that ask a harness something in a session of their own, opened for the ask and let go with it: what is left of a plan's
 * usage (`quota`), the state of each server a caller hands (`mcpState`), and a server's sign-in and sign-out (`mcpSignIn`,
 * `mcpSignInState`, `mcpSignInCallback`, `mcpSignOut`), whose waiting sign-ins this engine holds. Each finds the Claude Code it runs at
 * each ask, `executable` first, then the one in `harnessBin` (`claudeExecutableOf`).
 */
const askedVerbsOf = (
  runners: Record<string, SeamOps>,
  harnesses: Record<string, HarnessConfig>,
  declared: readonly Harnessed[],
  fallback: string,
  root: string,
  executable: string | undefined,
  harnessBin: string | undefined,
  secrets: Secrets | undefined,
) =>
  ({
    quota: quotaVerbOf(runners, declared, fallback),
    models: modelsVerbOf(runners),
    mcpState: mcpStateVerbOf(harnesses, root, executable, undefined, harnessBin, secrets),
    ...mcpSignInVerbsOf(harnesses, root, executable, {}, harnessBin, secrets),
    ...harnessSignInVerbsOf(harnesses, root, executable, {}, harnessBin),
  }) satisfies Pick<
    EngineShape,
    | 'quota'
    | 'models'
    | 'mcpState'
    | 'mcpSignIn'
    | 'mcpSignInState'
    | 'mcpSignInCallback'
    | 'mcpSignOut'
    | 'harnessSignIn'
    | 'harnessSignInState'
    | 'harnessSignInCode'
    | 'harnessSignInCancel'
  >;

/**
 * A look at the harness `harness` that failed with `cause`, as a view reads it: nothing seen, and the session `name` — the last
 * attempt's, where there is one — unread, with the failure's words (`TaskView.unreadWhy`), as the pass keeps a name its look could
 * not read, rather than as a session gone.
 */
const unreadLookOf = (harness: string, name: string | undefined) => (cause: Cause.Cause<unknown>) => ({
  seen: new Map<string, Sighting>(),
  unread: new Set(name === undefined ? [] : [name]),
  ...(name === undefined
    ? {}
    : { unreadWhy: new Map([[name, `the \`${harness}\` harness could not be read: ${wordsOf(Cause.squash(cause))}`]]) }),
});

/**
 * `view` over the engine's harnesses: the task's journal folded, and its harness asked only where the record cannot say — a session
 * in flight looked at, a session's id found where its end recorded none. A look or a find that failed keeps the session unread, with
 * its words (`unreadLookOf`), never read as a session gone.
 */
const viewVerbOf = (harnessOf: (state: State) => Harnessed, runners: Record<string, SeamOps>, fallback: string) => (taskId: string) =>
  Effect.gen(function* () {
    const events = yield* Effect.flatMap(Journal, (j) => j.read(TaskId.read(taskId)));
    const state = fold(taskId, events);
    const last = state.attempts.at(-1);
    const { name: harness, runner } = harnessOf(state);
    const { find, observe, observeFor } = runner;
    const unreadOf = unreadLookOf(harness, last ? nameFor(taskId, last.n) : undefined);
    const look = observeFor
      ? observeFor(state.attempts.map((a) => ({ name: nameFor(taskId, a.n), harness: state.harness })))
      : observe.pipe(Effect.map((seen) => ({ seen, unread: new Set() }) satisfies Observation));
    const observed = look.pipe(
      Effect.catchCause((cause) => Effect.succeed(unreadOf(cause))),
      Effect.map((o) => viewOfState(state, o.seen, o.unreadWhy, runner.bridgeAsked)),
    );
    const recorded = Effect.sync(() => viewOfState(state, new Map(), undefined, runner.bridgeAsked));
    if (!Object.hasOwn(runners, state.harness ?? fallback)) return yield* recorded;
    if (!state.settled && (!find || last?.ended === null)) return yield* observed;
    if (!last || (find && last.nativeId)) return yield* recorded;
    const found = find
      ? yield* find(nameFor(taskId, last.n)).pipe(Effect.catchCause((cause) => Effect.succeed(unreadOf(cause))))
      : undefined;
    if (found && 'unread' in found)
      return state.settled ? yield* recorded : viewOfState(state, found.seen, found.unreadWhy, runner.bridgeAsked);
    if (found) return { ...(yield* recorded), sessionId: found.sessionId };
    if (!state.settled) return yield* observed;
    const v = yield* recorded;
    return { ...v, sessionId: handleOf(events, last.n) ?? v.sessionId };
  });

/** What an answer is given beside its words: the turn's configuration (`config`) and its priority at admission (`priority`). */
type AnswerOptions = { config?: HarnessArgs; priority?: number };

/** A task's events, read through the Task door `journal` gives. */
const readOn = (journal: Layer.Layer<Journal>, taskId: string) =>
  Effect.flatMap(Journal, (j) => j.read(TaskId.read(taskId))).pipe(Effect.provide(journal));

/** The ask counts a pass added to those `before` it, by harness, each harness it asked at all. */
const observedSince = (before: Record<string, ObserveCount>, now: Record<string, ObserveCount>) =>
  Object.fromEntries(
    Object.entries(now).flatMap(([name, o]) => {
      const b = before[name] ?? NONE;
      return o.calls > b.calls
        ? [
            [
              name,
              {
                calls: o.calls - b.calls,
                ms: o.ms - b.ms,
                listed: o.listed - b.listed,
                spawned: o.spawned - b.spawned,
                unread: o.unread - b.unread,
              },
            ],
          ]
        : [];
    }),
  );

/** The machine's wall read once before a pass starts anything, waited for where nobody has: a start is chosen by it (`chosenBackend`). */
const wallAsked = Effect.suspend(() => (wallLast() === undefined ? Effect.asVoid(wallNow) : Effect.void));

/**
 * The harnesses of `harnesses` whose walled sessions have a home of their own, each by its name, as the engine runs it (`specIn`).
 * @param harnesses The engine's harnesses, by name.
 * @param harnessBin The folder each harness's program is looked for in first; undefined for none.
 */
const homedOf = (harnesses: Record<string, HarnessConfig>, harnessBin: string | undefined) =>
  Object.entries(harnesses).flatMap(([name, h]) => {
    const home = isSpec(h) ? specIn(h, harnessBin).home : undefined;
    return home === undefined ? [] : [{ name, home }];
  });

/**
 * The backend that chooses at each start where a session runs, and the sessions Claude Code holds attached on it: the engine's other
 * runners are handed the same backend, but for a privileged harness's, which is handed the host's (`host`, `runnersOf`). The folder
 * Claude Code keeps every sign-in in is kept from each walled session, whatever its harness, asked at each start since the file may appear
 * while the engine runs (`claudeKeepsFile`), and so is the host's own home of each harness whose sessions have one of theirs
 * (`HarnessSpec.home`), which are answered too (`homed`).
 * @param options The engine's options: where its store is, the Claude Code it runs, the slice its scopes are made in and its `wall`.
 * @param harnesses The engine's harnesses, by name.
 */
const heldOf = (options: EngineOptions, harnesses: Record<string, HarnessConfig>) => {
  const homed = homedOf(harnesses, options.harnessBin);
  const host = hostBackend({ cgroupParent: options.cgroupParent });
  const denied = () => [
    ...(options.wall?.denied ?? []),
    ...(claudeKeepsFile() ? [claudeCredentialsHome()] : []),
    ...homed.map(({ home }) => home.host()),
  ];
  const backend = chosenBackend({ cgroupParent: options.cgroupParent, root: options.root, ...options.wall, denied });
  const { harnessBin, secrets } = options;
  const attached = attachedSessions(options.root, options.claudeExecutable, { backend, harnessBin, secrets });
  return { backend, host, attached, homed };
};

/**
 * `heard`, the conversation of the task's attempt `last`, its events masked by `masks`, said gone where its record is and nothing may still
 * write it (`transcriptGone`).
 */
const conversationOf = (heard: Transcript | null, nothing: Transcript, last: State['attempts'][number], state: State, masks: Masks) => {
  const { gone, ...read } = heard ?? nothing;
  const said = transcriptGone({ found: gone === undefined, ended: last.nativeId !== null, letGo: state.recordsLetGoAt !== undefined });
  return { ...read, events: maskedEvents(masks, read.events), ...(said === undefined ? {} : { gone: said }) } satisfies Transcript;
};

/** Why `after` is no cursor to read the conversation of a harness configured `h` from, or undefined. */
const cursorRefusal = (h: HarnessConfig, after: TranscriptCursor | undefined) =>
  after !== undefined && readsOwnTranscript(h) && !isTranscriptCursor(after)
    ? `\`${after}\` is not a cursor a transcript read gave. Pass the \`cursor\` the last read returned, or none to read from the start.`
    : undefined;

/**
 * What a tick keeps fresh for the tasks it viewed (`tokensKept`), in the engine's scope: the tokens the runtime holds and the copies of
 * the sign-ins of Claude Code and of each harness whose sessions have a home of their own, whose files are watched from the first copy
 * handed on (`signInWatch`).
 * @param options The engine's options: where its store is and the Claude Code it runs.
 * @param harnesses The engine's harnesses, by name: which of a task's runs on Claude Code.
 * @param homed Those whose sessions have a home of their own.
 * @param fallback The harness a task that names none runs on.
 */
const keepingOf = (options: EngineOptions, harnesses: Record<string, HarnessConfig>, homed: ReturnType<typeof homedOf>, fallback: string) =>
  Effect.gen(function* () {
    const { root, claudeExecutable: executable, harnessBin, secrets } = options;
    const isClaude = (harness: string | undefined) => own(harnesses, harness ?? fallback) === 'claude';
    const [held, claudes] = [heldSources(root, secrets), claudeSources({ root, executable, harnessBin }, isClaude, secrets)] as const;
    const copies = homed.map(({ name, home }) => ({ name, copy: home.signIn(root) }));
    const homes = copies.map(({ name, copy }) => homeSources(copy, (harness) => (harness ?? fallback) === name));
    const watches = [yield* claudeWatch(root), ...(yield* Effect.forEach(copies, ({ copy }) => signInWatch(copy.watched)))];
    const keep = tokensKept(yield* Effect.scope, (views) => [held, claudes, ...homes].flatMap((sources) => sources(views)));
    return (views: Parameters<typeof keep>[0]) => Effect.andThen(Effect.all(watches, { discard: true }), keep(views));
  });

/**
 * `Engine.tick` over `pass`, the runtime's own: its report with what the pass cost, and its next move the soonest of the pass's own and of
 * the next refresh of the tokens the tasks it viewed use, which it starts where due (`keepingOf`).
 */
const tickVerbOf = <A extends Pick<TickReport, 'views' | 'dueInMs'>, E, R>(
  pass: Effect.Effect<A, E, R>,
  observedNow: () => Record<string, ObserveCount>,
  keepTokens: Effect.Success<ReturnType<typeof keepingOf>>,
) =>
  Effect.fn('Engine.tick')(function* () {
    const refused = tickRefusalOf([...arguments]);
    if (refused) return yield* Effect.fail(new TickRefused({ reason: 'BadArgument', message: refused }));
    const t0 = performance.now();
    const before = observedNow();
    const report = yield* pass;
    const during = observedSince(before, observedNow());
    const refresh = yield* keepTokens(report.views);
    const due = refresh === null ? {} : { dueInMs: Math.min(refresh, report.dueInMs ?? refresh) };
    return { ...report, ...due, ms: performance.now() - t0, observed: during };
  });

/** The verbs that read a task's session where its harness keeps it, observing nothing: its streams, whole or by page, what it holds. */
const sessionReadsOf = (...given: Parameters<typeof outputVerbOf>) => ({
  output: outputVerbOf(...given),
  outputPage: outputPageVerbOf(...given),
  inUse: inUseVerbOf(...given),
});

const make = (options: EngineOptions) =>
  Effect.gen(function* () {
    const refused = optionsRefusalOf(options);
    if (refused) return yield* Effect.fail(new EngineRefused({ reason: 'BadArgument', message: refused }));
    const { root } = options;
    const harnesses = options.harnesses ?? DEFAULT_HARNESSES;
    const fallback = fallbackOf(harnesses, options.defaultHarness);

    const journalOps = options.journal ?? Journal.filesOps(root);
    const journal = Journal.layer(journalOps);
    const events = (taskId: string) => Effect.runPromise(readOn(journal, taskId));
    const observed: Record<string, ObserveCount> = {};
    const counted = countedInto(observed);
    const observedNow = () => copyOf(observed);
    const { backend, host, attached, homed } = heldOf(options, harnesses);
    const made = runnersOf(harnesses, { ...options, root, attached, backend, host });
    const runners = Object.fromEntries(Object.entries(made).map(seamOf(harnesses, events, counted, options)));
    const byName = harnessedOf(harnesses, runners);
    const declared = Object.values(byName);
    const fallen = own(byName, fallback);
    if (fallen === undefined)
      return yield* Effect.fail(new EngineRefused({ reason: 'BadArgument', message: noFallbackRefusal(fallback, harnesses) }));
    const layer = Layer.mergeAll(journal, Runner.layer(composite(runners, fallback)), tickMemoLayer(), passReadsOf(options, harnesses));
    const go = <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => e.pipe(Effect.provide(layer));
    const read = (taskId: string) => go(Effect.flatMap(Journal, (j) => j.read(TaskId.read(taskId))));

    const harnessOf = (state: State) => own(byName, state.harness ?? fallback) ?? fallen;
    const viewOf = viewVerbOf(harnessOf, runners, fallback);

    const fileVerb = Effect.fn('Engine.file')(function* (spec: TaskSpec) {
      const task = { ...spec, harness: spec.harness ?? fallback, traceparent: options.telemetry ? yield* filingSpan : undefined };
      const refused = refusalOf(task) ?? argsRefusalOf(task) ?? harnessRefusalOf(task, harnesses);
      if (refused) return yield* Effect.fail(new FileRefused({ reason: 'BadArgument', message: refused }));
      return yield* go(file(task));
    });

    const pass = go(Effect.andThen(wallAsked, tick())).pipe(Effect.catchTag('TickMemoDiverged', (e) => Effect.die(e)));
    const tickVerb = tickVerbOf(pass, observedNow, yield* keepingOf(options, harnesses, homed, fallback));

    const transcriptVerb = Effect.fn('Engine.transcript')(function* (taskId: string, after?: TranscriptCursor, asked: Asked = {}) {
      const refuse = (reason: RefusalReason, message: string) => Effect.fail(new TranscriptRefused({ reason, message }));
      const events = yield* read(taskId);
      if (!events.length) return yield* refuse('UnknownTask', unknownTask(taskId));
      const state = fold(taskId, events);
      const { name: harness, runner, config: h } = harnessOf(state);
      const transcriptOf = runner.transcriptOf;
      if (!transcriptOf)
        return yield* refuse(
          'Unsupported',
          `the \`${harness}\` harness keeps no conversation this engine can read. \`logs\` gives what its session printed.`,
        );
      const unread = cursorRefusal(h, after);
      if (unread !== undefined) return yield* refuse('BadArgument', unread);
      const start = noTranscript().cursor;
      const nothing: Transcript = { events: [], cursor: after ?? start };
      const last = yield* attemptAsked(state.attempts, asked.attempt);
      if (!last) return nothing;
      const heard = yield* go(transcriptOf(nameFor(taskId, last.n), after === start ? undefined : after));
      return conversationOf(heard, nothing, last, state, masksNow(options.secrets, taskId, state));
    });

    const answerVerb = Effect.fn('Engine.answer')(function* (taskId: string, text: string, options: AnswerOptions = {}) {
      const misplaced = answerOptionsRefusalOf(options);
      if (misplaced) return yield* Effect.fail(new InputRefused({ reason: 'BadArgument', message: misplaced }));
      const { config, priority } = options;
      const events = yield* read(taskId);
      const state = events.length ? fold(taskId, events) : undefined;
      const refused =
        answerRefusalOf(taskId, state, text, config, priority) ??
        badArgument(
          state && config ? harnessRefusalOf({ ...filingOf(state, config), harness: harnessOf(state).name }, harnesses) : undefined,
        );
      if (refused) return yield* Effect.fail(new InputRefused(refused));
      return yield* go(answer(taskId, text, config, priority));
    });

    const feedVerb = (after: Cursor = 0) => go(Effect.flatMap(Journal, (j) => j.feed(after)));

    return Engine.of({
      file: fileVerb,
      tick: tickVerb,
      admit: (taskIds) => go(admit(taskIds)),
      view: (taskId) => go(viewOf(taskId)),
      path: (taskId) => read(taskId).pipe(Effect.map((events) => pathOf(taskId, events))),
      ...listVerbsOf(go),
      stop: (taskId) => go(requestStop(TaskId.read(taskId))),
      logs: (taskId) => go(logsOf(viewOf(taskId), harnessOf)),
      transcript: transcriptVerb,
      ...sessionReadsOf(read, harnessOf),
      follow: followVerbOf(read, harnessOf, options.secrets),
      ...writtenVerbsOf(go, read, harnessOf),
      ...askedVerbsOf(runners, harnesses, declared, fallback, root, options.claudeExecutable, options.harnessBin, options.secrets),
      answer: answerVerb,
      close: (taskId) => go(close(taskId)),
      feed: feedVerb,
      ...bodyVerbsOf(go),
      ...keepingVerbsOf(go, journalOps, runners, harnessOf, fallback),
      watch: watchOf(feedVerb, journalOps.subscribe),
      ...endingVerbsOf(root, go),
      ...ioVerbsOf(observedNow),
      up: upOf(tickVerb),
      ...attachVerbsOf(attached, root, servingOf(declared, made, events)),
    });
  });

/** `list` and `unfinished` over `go`, the engine's store and runners: `list` behind its refusal of what is no list of task ids. */
const listVerbsOf = (go: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.Effect<A, E>) => ({
  list: Effect.fn('Engine.list')(function* (taskIds?: readonly string[]) {
    const refused = listRefusalOf([...arguments]);
    if (refused) return yield* Effect.fail(new ListRefused({ reason: 'BadArgument', message: refused }));
    return yield* go(taskIds === undefined ? everyView() : viewsOf(taskIds));
  }),
  unfinished: () => go(unfinishedViews()),
});

/**
 * A harness's runner as the engine runs it: through its A2A agent unless it is a remote one already, its observes counted, and its
 * `follow` alone asking, at each call, the engine that holds its sessions where `options.holder` names one (`holderSeamOf`).
 */
const seamOf =
  (
    harnesses: Record<string, HarnessConfig>,
    events: Parameters<typeof a2aOps>[2],
    counted: ReturnType<typeof countedInto>,
    options: EngineOptions,
  ) =>
  ([name, ops]: [string, RunnerOps]) =>
    [
      name,
      holderSeamOf(
        options.holder && Object.hasOwn(options.holder, name) ? options.holder[name] : undefined,
        name,
        options.credentials,
        counted(name, remoteIn(harnesses, name) ? ops : a2aOps(name, ops, events)),
      ),
    ] satisfies [string, SeamOps];

/**
 * What a holder serves while it holds: the ops of each harness that declares `hold`, by name, and no other — those are the sessions
 * one process holds attached, and the only ones another process cannot read live for itself. An engine with no such harness serves
 * nothing, and its `hold()` answers `null`.
 */
const servingOf = (declared: readonly Harnessed[], made: Record<string, RunnerOps>, events: Parameters<typeof a2aOps>[2]) => {
  const held = declared.filter((h) => h.can.includes('hold')).map((h) => h.name);
  return { ops: Object.fromEntries(Object.entries(made).filter(([name]) => held.includes(name))), events };
};

/**
 * The verbs of the sessions run attached: `hold`, with the port it serves while it holds (`servedOf`), and `drain`, which writes the
 * drain's file or removes it; and `drainSessions`, which does the same of the sessions' drain. Neither asks which harness declares
 * `drain`: each is a record of the store, read by every engine and job over it, and a harness is held by it only where it declares
 * `drain`, which is judged where the record is read (`SessionsDrained`).
 */
const attachVerbsOf = (attached: Attached, root: string, serving: ReturnType<typeof servingOf>) => ({
  hold: () =>
    Effect.flatMap(attached.hold, () =>
      Object.keys(serving.ops).length > 0 ? servedOf({ root, ops: serving.ops, events: serving.events }) : Effect.succeed(null),
    ),
  drain: Effect.fn('Engine.drain')(function* (holder: number | null) {
    yield* drainChecked(holder);
    yield* Effect.sync(() => (holder === null ? liftHolderDrain(root) : putDrain(root, holder)));
  }),
  drainSessions: Effect.fn('Engine.drainSessions')(function* (given: { graceMs: number } | null) {
    yield* drainSessionsChecked([...arguments]);
    yield* Effect.sync(() => (given === null ? liftSessionDrain(root) : putSessionDrain(root, given)));
  }),
});

/**
 * The engine, as a service. `Engine.layer(options)` builds one from `EngineOptions`, whose `root` is required and has no default, so
 * an engine built with none does not compile; it fails with `EngineRefused` for what `optionsRefusalOf` refuses; a test of a layer
 * above takes the stand-in, `testEngine` of `agent-runtime/testing`. The default harness, `defaultHarness` or else the first, takes a
 * task that names none, and answers `logs`, `transcript` and `say` for a task whose harness this engine does not have, whose `view`
 * asks no harness.
 */
export class Engine extends Context.Service<Engine, EngineShape>()('agent-runtime/Engine') {
  static readonly layer = (options: EngineOptions) => Layer.effect(Engine, make(options)) satisfies Layer.Layer<Engine, EngineRefused>;
}
