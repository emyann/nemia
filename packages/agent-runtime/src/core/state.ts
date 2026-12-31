/**
 * The runtime's state of a task and what the machine sees of it, as data: read by `domain.ts` (`decide`, `lifecycleOf`, `observe`) and by
 * their contracts.
 */
import type { HarnessArgs } from '../harness/args.ts';
import type { PermissionFacts, TranscriptMark } from '../harness/seam.ts';
import type { AdmissionWait } from './admission.ts';
import type { Monotonic } from './clock.ts';
import type { FormerReason } from './event-schema.ts';
import type { Outcome, SessionState } from './session.ts';
import type { Refusal } from './lifecycle.ts';
import type { UncheckedReason } from '../../contracts/unchecked.contract.ts';

/**
 * What a task's own cgroup said of its memory, for one run under a memory limit (`resources.limits.memory`): the limit in bytes, its
 * peak where the kernel keeps one, how many processes any OOM killer ended in it, the machine's included (`oomKills`), and how many
 * times its own limit was reached (`oom`, absent on a record written before it was carried), and the most it was read to hold in use,
 * without file cache (`inUsePeakBytes`, absent where no read told it). Read by the runner off the cgroup's files
 * (`cgroupMemoryOf`, `harness/cgroup.ts`); carried, never read by `decide`.
 */
type MemoryUse = { limitBytes: number; peakBytes?: number; oomKills: number; oom?: number; inUsePeakBytes?: number };

/**
 * What a task asks of its host's resources, as a container's `resources`: a memory limit and a memory request, each a Kubernetes
 * quantity. The limit is what its cgroup holds it to; the request what admission counts it at against the machine (`needBytesOf`).
 */
export type TaskResources = { limits?: { memory?: string }; requests?: { memory?: string } };

/**
 * One session as the machine sees it. Keyed by name, because the name is ours.
 *
 * `nativeId` is the harness's own identifier — the thing `--resume` takes. It is not the key and
 * is often not known until the session has started, which is exactly why it is not the key.
 * `usage` is present only when the runner can see inside a session, `exitCode` only for a harness
 * that ends by exiting.
 */
export type Sighting = {
  sessionId: string;
  state: SessionState;
  /**
   * Is the session's process doing something *right now*?
   *
   * A second, independent fact — not a finer grade of `state`. `working` means "a turn is running
   * OR the session is between steps of work it drives itself"; `busy` is what tells those apart.
   * So `working` + not busy is a session that believes it has work and is computing nothing, which
   * is what a stalled step looks like from outside. Reported, not acted on: being between steps is
   * legitimate, and only a deadline can honestly end an ambiguous wait.
   */
  busy?: boolean;
  nativeId?: string;
  /** What the session has consumed, as far as its runner could measure. Absent when it could not. */
  usage?: Usage;
  /**
   * What the session at work has spent so far, as its harness last told it (`SpentSoFar`): a figure it is still adding to, never a
   * measured cost. Absent from a harness that says none, from a session told nothing yet, and once its process has ended. **Carried,
   * never judged**: `decide` does not read it.
   */
  spent?: SpentSoFar;
  /** How the harness's process exited. A fact about the process, not a verdict on the work. */
  exitCode?: number;
  /** What the process left in its task's `terminationMessagePath` when it exited, for a harness that reads one. */
  terminationMessage?: string;
  /**
   * Why the session never started, in the words of what refused it (the wall, the harness), for a process that ended before it said it
   * had one, or why a held session was not resumed as it was taken up. Absent from any other session. **Carried,
   * never judged**: `decide` does not read it.
   */
  error?: string;
  /** What the cgroup its process tree ran in said of its memory, for a task run under a memory limit (`MemoryUse`). */
  memory?: MemoryUse;
  /**
   * What the workload said when it finished, and WHEN it said it — present only for a harness that
   * can take a structured final answer, and only once one was given.
   *
   * The time is not decoration. A resumed session can carry a statement its parent made, and the
   * engine keeps one only if it was made after this attempt began. A runner whose session cannot carry
   * another attempt's statement gives no time, and the engine keeps the statement whatever the clock says:
   * a remote agent's, and a detached run's, whose spawn cleared the last one's before it launched it.
   */
  closeout?: { payload: unknown; at?: number };
  /**
   * How long the session has been quiet — nothing written — present once that is long enough that its runner holds it
   * has stopped rather than paused between steps it drives itself (Claude Code: ninety seconds).
   *
   * **A sighting can be `busy` and quiet at once**: a session whose
   * process is doing something other than the work — a background shell it left running — while the last word in its
   * conversation is its own closing statement. Whether a runner can tell those apart is its harness's business; this
   * field is the answer, and `busy` is a separate fact about the process. So a reader of a sighting, and a runner
   * written against this type, must not take quiet to mean not busy. (`endedOnStatement` in `engine.ts` does refuse to act on
   * a statement from a busy session — a verdict it may yet revise — which is why quiet, not the statement, is what
   * ends such an attempt.)
   *
   * A fact about the session, not a verdict on the work: a quiet session has ended, and `decide` records it `succeeded` —
   * with `closedOut: false` where its task asked for a closing statement and was told none, which the layer above judges.
   * Only the journal knows the task, so `decide` reads this, and no runner turns it into `succeeded`.
   */
  quietMs?: number;
  /**
   * What the harness says this session is waiting for, in the harness's own words — `authentication`, as a remote
   * A2A agent's Task says it beside `state: 'blocked'`. Absent from a harness that says nothing, and from
   * a session that is not waiting on anybody.
   *
   * **Its words are carried, never judged.** The engine owns no vocabulary for it and no enum of it: it is a container's
   * `state.waiting.reason`, a word a person reads, and Claude Code may add another in any release. `decide` never reads its
   * words, and nothing here turns it into a state — `state` already says a session waits on a person (`input-required`, or
   * `auth-required` to sign in), and this says what it waits on. Only whether it is there is read, and only for a
   * long-lived task (`idleOf`): one waiting on a person for something it names is not idle. Level-triggered like every
   * other field of a sighting: read afresh each pass, so a session that stops waiting simply stops carrying it.
   */
  waitingFor?: string;
  /**
   * A limit its configuration set that the harness says it ended the session at, in one word — `budget`, when `claude -p`'s
   * result says `subtype: error_max_budget_usd` (the cap its `config` gave it). As the harness printed it, never a measure
   * compared with a limit, which nothing here does. **Carried, never judged**: written on the attempt's end, and `decide`
   * does not read it — the session's end is its state, and whether a limit reached is a failure is the caller's to say.
   */
  limit?: string;
  /**
   * Every tool call the harness denied the session, as the harness recorded it, in the order it first did: a session
   * with no approval surface carries on past a denial, and this is the only trace of it. `[]` when the harness measured and
   * denied nothing; absent when it cannot say. **Carried, never judged**:
   * `decide` does not read it; a person, and the upper layer, do.
   */
  denials?: Denial[];
  /**
   * Every skill the session loaded, one per call, by its name without its plugin's: `[]` when it loaded none. Absent when the
   * harness cannot say. **Carried, never judged**: `decide` does not read it.
   */
  skills?: string[];
  /**
   * Every file the session read or wrote through its file tools, once, relative to its folder, one outside it by its absolute path:
   * `[]` when it touched none. Absent when the harness cannot say. **Carried, never judged**: `decide` does not read it.
   */
  files?: string[];
  /**
   * What the session really ran on, as the harness resolved the alias it was asked for — `opus` is an alias, and which model it
   * names is the harness's to decide and moves with its version. Absent when the harness cannot say. **Carried, never judged**:
   * `decide` does not read it, and nothing here compares it with what was asked for. Named for what happened rather than for the
   * harness argument that asked for it, which the core may not so much as spell (`test/core-reads.test.ts`).
   */
  ranOn?: string;
  /**
   * The permission mode or sandbox the session ran in, as its harness said it (Claude Code's `init`, the last one it printed) or the
   * runtime's spawn gave it (Codex's `-s`). Absent where nothing said one. **Carried, never judged**: `decide` does not read it.
   */
  ranIn?: string;
  /**
   * The code the session's process runs, as that process reports it: the real folder of the runtime package that spawned or holds
   * it — a Pod's container image (`containerStatuses[].image`). A job keeps the one it was spawned with; a long-lived session
   * names the holder that has it now, so a new holder on new code says so. Absent when its runner cannot say, and from a session
   * spawned before it was recorded. **Carried, never judged**: `decide` does not read it, and what release it is is the layer
   * above's to say.
   */
  image?: string;
  /**
   * The version of the harness the session runs on, as the harness said it — Claude Code's init message's `claude_code_version`,
   * from the last one it printed. Absent when the harness says none. **Carried, never judged**: `decide` does not read it.
   */
  harnessVersion?: string;
  /**
   * Whether the harness still holds the session's process — Claude Code's registry lists a pid for it. A fact about the
   * process, beside `state`, which is the turn's: a turn that ended (`completed`, or Claude Code's idle `blocked`) leaves a
   * process that is still there. Absent from a harness that cannot say, which reads as not held. Read by `decide` only for a
   * long-lived task (`restartPolicy`): held, its idle session is open (`idleOf`); listed live and not held, its harness is
   * respawning it (`respawning`).
   */
  held?: boolean;
  /** The id of the process the harness holds the session in, when it says. Journalled for a long-lived task as it changes. */
  pid?: number;
  /**
   * The link that opens the session in a browser or on a phone, where its harness bridged it there, or why there is none as a
   * sentence: Claude Code's Remote Control, read off the registration it writes for the process. Absent from a harness that cannot
   * say, and from a session it holds no process for. **Carried, never judged**: `decide` does not read it, and the view says
   * whether it was asked for (`TaskView.bridge`).
   */
  bridge?: Bridge;
  /**
   * The tool call the session is in, the earliest of those in flight, and since when (ISO), for a harness that sees its calls start and
   * end (Claude Code attached on the Agent SDK). Absent between two calls, and from a harness that cannot say. **Carried, never
   * judged**: `decide` does not read it; a person learns from it which call a stop of the engine's process waits for.
   */
  calling?: { tool: string; since: string };
  /**
   * The main-thread tool call its session made that waits at its hook, held while a sessions' drain stands, and since when (ISO), for a
   * harness whose job holds its calls (Claude Code's job on the Agent SDK). Absent while no call waits, and from a harness that cannot
   * say. **Carried, never judged**: `decide` does not read it; a person learns from it that the job is held, not stalled. `after`: the
   * main-thread call that ended last before the hold, where its harness kept it.
   */
  heldBack?: { since: string; after?: { tool: string } };
  /**
   * The job ended itself under a sessions' drain — past the drain's grace with a call in flight, or held past its bound — or crashed while
   * it was held or draining, as its runner read it (`Parked`). Read by `decide` on an ended attempt alone, where its end carries it.
   */
  parked?: Parked;
  /**
   * The questions and permissions the session is waiting on a person for, each held open where its task may ask one
   * (`config.mayAsk`), for a harness that holds such a call (Claude Code attached on the Agent SDK). `[]` from such a harness while
   * none waits, and absent from one that cannot say. **Carried, never judged**: `decide` does not read it; a layer above draws each
   * question and answers it (`RunnerOps.answer`).
   */
  asks?: SessionAsk[];
  /**
   * The asks of this session whose held call took the person's answer, by their ids, for the same harness. What tells an answer that
   * reached the session through its own call from one whose call was cut — a turn ended, a holder let go — which the layer above owes
   * the session as words instead. **Carried, never judged.**
   */
  asksTaken?: string[];
};

/**
 * One call a session is waiting on a person for, as its harness recorded it: the call's own id, when it was made, what it is
 * (`kind`), and the questions it asks. A `question` is the session's own question (`AskUserQuestion`); a `permission` is a call its
 * harness would prompt a person for, held as one question whose choices are the answers to the prompt, with what the harness said of
 * it beside (`permission`, the harness's own shape, `harness/seam.ts`, which the core carries and never opens). Carried whole, in
 * the harness's own shape — what an ask means, and which of them a person sees first, is the layer above's.
 */
export type SessionAsk =
  | { id: string; at: string; kind: 'question'; questions: AskQuestion[] }
  | { id: string; at: string; kind: 'permission'; questions: AskQuestion[]; permission: PermissionFacts };

/** What a session's ask is: a question the session asked, or a permission its harness would prompt a person for. */
export type SessionAskKind = SessionAsk['kind'];

/**
 * One question of an ask: what it asks, the short word it is labelled by, the choices offered, and whether a person may pick several.
 * Carried, never judged.
 */
export type AskQuestion = { question: string; header: string; options: AskOption[]; multiSelect: boolean };

/** One choice of a question: what it reads as, what it means, and the mock-up it carries where it has one. Carried, never judged. */
export type AskOption = { label: string; description: string; preview?: string };

/**
 * A job parked under a sessions' drain: what its end says beside its state, so that the runtime continues it once the drain is lifted.
 * `calling`, the tool call it was in that did not finish, and since when (ISO); absent where it was parked between two calls.
 */
export type Parked = { calling?: { tool: string; since: string } };

/** A session's bridge: the link that opens it, or no link and why, in words that say what to do. */
export type Bridge = { url: string } | { url: null; why: string };

/**
 * One tool call a harness denied: the tool, and what it was asked for — a command's first word, a skill's name, a
 * file's path — when the harness said. Printed `Tool(what)`, as a permission rule is written. A Bash call also carries `command`,
 * its text with assignment values, secret-named flags, URL credentials and auth headers removed, cut at 300 characters
 * (`deniedCommandOf`). `unchecked` is why nobody judged the call, on one the harness refused without its safety check; absent on a call a
 * rule, a mode or the check refused, on a record written before it was kept, and on one seen while the session works, whose live line does
 * not say. `denialText` never says it: the engine matches what it has journalled by that text.
 */
export type Denial = { tool: string; what?: string; command?: string; unchecked?: UncheckedReason };

/**
 * What a session at work has spent so far, as its harness said it while it ran: `usd`, the attempt's own dollars, `capUsd`, the cap
 * its harness holds the attempt to, and `at`, when it said so, an ISO time. Read afresh from the harness's own record on every look,
 * never added up across looks; the attempt's measured cost (`Usage.costUsd`), once it has one, replaces it.
 */
export type SpentSoFar = { usd: number; capUsd: number; at: string };

/**
 * What a session consumed, as its runner measured it.
 *
 * Every field is a measurement. A count the runner could not see is absent, never 0, and a runner
 * that measured nothing reports no usage at all, so its attempt records `null`. A zero that means
 * "nobody counted" reads as "cost nothing", which is the one reading a record must never allow.
 */
export type Usage = {
  /**
   * Model responses, each counted once however many lines it was written as. Absent from a runner
   * that cannot see them: Codex's stream reports turns of a prompt, not the responses inside one. A journal an older runtime
   * wrote counts them as `turns`, read as these (`upgrade` in `journal.ts`).
   */
  responses?: number;
  /** Tool calls the model made. Absent when its runner could not count them. */
  toolCalls?: number;
  /**
   * Every input token the model read, cached ones included: the sum of the three classes below when its runner measured
   * them, and a field of its own so a journal an older runtime wrote, which has only this, still folds.
   */
  inputTokens?: number;
  /**
   * The input tokens in their three classes, as the runner measured them — priced some twenty-fold apart, so a sum hides
   * what an attempt cost: read from the cache, written to it, and neither. Each absent when its runner could not see it.
   */
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  uncachedTokens?: number;
  /**
   * How large the attempt's context got: the largest input — the three classes together — any one of its responses read.
   * A resumed attempt's first response carries its parent's conversation, so its peak starts where its parent ended.
   */
  peakContextTokens?: number;
  /**
   * The attempt's first response: the context it read, and how much of it was written to the cache. A continuation's first
   * response reads its parent's conversation — from the cache, or, where the cache missed, written to it again at a write's
   * price. Absent where the runner saw no single response.
   */
  firstContextTokens?: number;
  firstCacheWriteTokens?: number;
  /**
   * How many times the attempt compacted its conversation: past about its window, a session summarises and carries on. Absent where none
   * was seen.
   */
  compactions?: number;
  outputTokens?: number;
  /**
   * What the session cost, in dollars, as its harness priced it — never computed here from tokens. Claude Code writes a
   * session's total into its transcript as its process exits (`cost-state`), and `claude -p` prints it as it exits
   * (`total_cost_usd`). This attempt's own: a resumed session's total, which carries the one before it, less that one.
   */
  costUsd?: number;
  /** Milliseconds spent waiting on the model's API, as the harness counted them. This attempt's own, as `costUsd` is. */
  apiMs?: number;
  /** Milliseconds spent running tools, as the harness counted them. This attempt's own, as `costUsd` is. */
  toolMs?: number;
  /**
   * The harness used a model it has no price for, so its total is not the whole cost: `costUsd` is absent rather than
   * too low, and this says why (Claude Code's `hasUnknownModelCost`).
   */
  unpricedModel?: true;
};

/**
 * Why an attempt ended, in the only categories the engine can tell apart.
 *
 *   `harness`      the harness reported a terminal state — or the session went quiet, which is the only end it has.
 *                  It ran, and this is what it concluded. Whether it gave the closing statement its task asked for
 *                  is `closedOut` on the end, a fact beside the reason: the layer above judges it, not the engine.
 *                  A journal an older runtime wrote may give an end a reason of its own judging (`FORMER_REASONS`),
 *                  read as `harness` with `closedOut: false` and that reason kept as the end's `former` (`upgrade`).
 *   `lost`         we never heard: the session vanished, or a detached worker stopped beating.
 *                  The work in the transcript is real; nobody said it was finished.
 *   `unstartable`  the spawn failed and the harness vouched that nothing started. Nothing ran.
 *                  A harness that ended the session at a limit its configuration set — a spend cap — ends it `harness`
 *                  too, with the limit beside it (`limit`), a fact the layer above judges. A journal an older runtime
 *                  wrote may record such an end `budget`, which is read as `harness` with `limit: 'budget'`
 *                  (`upgrade` in `journal.ts`).
 *   `operator`     a person asked the task to stop, and the attempt was stopped before its harness ended it. Recorded
 *                  `stopped`. A journal an older runtime wrote may settle such an attempt without ending it.
 *   `deadline`     the task ran past its deadline, and the attempt was stopped before its harness ended it. Recorded
 *                  `failed`, and the task settles `failed`.
 *
 * Every ended attempt carries the agent's statement, untouched, or one of these as the reason it has none — never
 * neither, and never words the machine wrote in the agent's name. (`harness` on a task that asked for no statement:
 * the harness's own state is all it has, and all it was asked for.)
 *
 * The runtime makes one attempt per start: whatever the reason, an attempt that did not succeed and
 * was not stopped settles its task `failed`. The reason is recorded rather than inferred later so that the layer
 * above, which decides whether to try again and which session to continue, can tell a lost session's unjudged work
 * from a conclusion and from a spawn that ran nothing.
 */
export type EndReason = 'harness' | 'lost' | 'unstartable' | 'operator' | 'deadline';

/**
 * One entry of a task's journal. Every side effect is bracketed by two entries: the intent, then the result. That bracket
 * is what makes a crash between them recoverable — `decide` can always tell which side it is on.
 *
 * - `filed`: the desired state, said once. A `filed` an older runtime wrote may also carry keys folded unread:
 *   `maxAttempts` and `resume`, how many attempts a turn had and which session a later one continued — the runtime makes
 *   one attempt per start, and trying again is the layer above's. It may carry the spend
 *   cap beside `config`, read as one of the harness's arguments, under it (`upgrade` in `journal.ts`).
 * - `starting`: INTENT — the engine is about to spawn `nameFor(taskId, attempt)`. `nudge` is what a continued session is
 *   told instead of the brief — a later turn's answer; in a journal an older runtime wrote, also why a session that
 *   stopped with no statement was back — decided here with `resumeFrom`, and never re-derived.
 * - `spawned`: RESULT — the spawn call returned, and the session is the harness's problem now. `error` when the call
 *   failed without the harness vouching that nothing started: whether a session exists is then the grace window's to
 *   find out.
 * - `ended`: an attempt reached a terminal state, as observed — never as assumed. `usage`, `exitCode`, `terminationMessage`,
 *   `denials`, `skills`, `files`, `ranOn`, `ranIn` and `limit` come from the same sighting, when its runner measured them; `decide` reads
 *   none of them. `error`: why nothing started, the refused spawn's words or the sighting's. `parked`, from the same sighting, says the
 *   job ended itself under a sessions' drain (`Parked`): `decide` reads it, and continues the job.
 *   `closedOut`, on an end read off a sighting of a task that asked for a closing statement: whether one came. A fact, never a
 *   verdict — `decide` does not read it, and the layer above judges what a missing statement means. Absent from an end an older runtime
 *   wrote, and from an end with no sighting behind it (`lost`, `unstartable`, a cut). `former`, on an end an older runtime gave a
 *   reason of its own judging (`FORMER_REASONS`): that reason, the end read as the harness's with `closedOut: false` (`upgrade`).
 * - `measured`: what an ended attempt consumed, read once its session was let go — for a harness that writes part of it
 *   only as the session's process exits, which is after the end was written (Claude Code's cost). Merged into the
 *   attempt's `usage`. A fact for the record, written once; `decide` never reads it.
 * - `exited`: how an ended attempt's process exited, read once it had — for an attempt whose end was written before its
 *   process exited, as one ended on its statement while its process still runs is: written by the engine once, off the sighting
 *   of the session it still looks for (`releaseFinished`), where the record has no exit and the sighting has one. Sets the
 *   attempt's `exitCode`. A fact for the record; `decide` never reads it.
 * - `counted`: what a long-lived attempt in flight has consumed so far, its counts and never a cost, written by the engine off a
 *   sighting each time they differ from the record (`countedFacts`). Replaces the attempt's `usage` whole, so a count its runner
 *   no longer gives — tokens past a compaction — is dropped, not kept stale; an end that carries none keeps it. `decide` never
 *   reads it.
 * - `denied`: a tool call the harness refused the attempt in flight, as it said so while the attempt ran: written by the engine
 *   off a working sighting, once per denial past those the attempt holds (`deniedFacts`). Joins the attempt's `denials`; an
 *   end that names its own replaces them. `decide` never reads it.
 * - `image`: the code an attempt in flight runs on (`image`) and its harness's version (`harnessVersion`), as its sighting said
 *   them, and the mode it runs in (`ranIn`), which rides here rather than on an event of its own: written by the engine off a
 *   sighting of an unended attempt whenever one differs from what the attempt holds (`imageFacts`), so a new holder, a resumed
 *   process on another version or a turn in another mode writes again. The latest of each wins. `decide` never reads it.
 * - `stop-requested`: the operator asked for it to stop.
 * - `said`: a person's words, handed to the session of the attempt in flight through its harness (`say`). Written once
 *   the harness took them, so it means they were handed over — not that the session read them, or did what they asked.
 *   `after` is the last event the session's transcript held just before they were handed over, read on the session's own
 *   record, so whatever the session wrote of them stands after it in that order; null when it held none or could not be read.
 *   `decide` never reads it: what was said to a session is a fact for whoever reviews the work, not a judgement on it.
 *   With `ahead`, the words were kept for the attempt before it started, no session being there to hand them to: the entry stands
 *   before that attempt's `starting`, held so by every store's own write, and the brief the attempt is spawned with holds them
 *   (`briefWithSaid`). `by` is who said them, in the caller's words, where it named them.
 * - `input`: a person's answer to a task held open and waiting (A2A's follow-up message on an `INPUT_REQUIRED` task): the
 *   words its next turn is told, continuing the session that ended, and what that turn's configuration gives for itself
 *   when they gave any — its spend cap. Read by `decide`: an input starts a turn. Refused by `answer` unless the task
 *   waits for one.
 * - `closed`: a person's word that a task held open is finished with: it settles once no attempt of it runs. Read by
 *   `decide`.
 * - `admitted`: the layer above's word that a queued task's current turn may start: the next pass starts it. Names no
 *   turn: it admits the turn current when it is written, and a later turn — a person's answer to a task held open — waits
 *   for one of its own. Written by `admit`, and only while the task waits for it.
 * - `waits`: why a pass left a queued task waiting (`AdmissionWait`): its pool at the ceiling, or the machine's memory, with the need
 *   and the room. Written by the pass only when it differs from the one the task holds, as a Pod's PodScheduled condition says
 *   Unschedulable; `admitted` and `starting` clear it. A status for a person: `decide` and admission never read it.
 * - `gap`: a long-lived attempt's session was first listed live with no process — its harness respawning it — at `at`.
 *   Written once per gap, by the engine off a sighting (`sightingFacts`); `decide` reads when it opened (`gapSince`).
 * - `process`: the same attempt's session was listed held in a process — `pid`, when its harness said — after a gap, or
 *   in a process it had not been seen in. Closes the gap. Written by the engine off a sighting; reported, never acted on.
 * - `held`: an attempt in flight was first seen held back at its hook (`Sighting.heldBack`), at `at`; `released`: one held was
 *   first seen going on again. Written once per hold and once per release, by the engine off a sighting (`sightingFacts`), for
 *   any task; `decide` reads them for the deadline (`deadlineFrom`, `heldNow`: `deadline.ts`).
 * - `settled`: terminal. Nothing moves after this. `nativeId` is the session of an attempt it left open — stopped by a
 *   person, or past its deadline, with no `ended` to carry it — as the harness still listed it: what `logs` reads once
 *   that session has been let go. `decide` never reads it.
 * - `records-let-go`: a caller's word that what the harness recorded of a settled task's sessions may go. The one entry written after
 *   `settled`, once a task, by `removeRecords` and by `forget` with `records`, before anything is removed; from then on the task names no
 *   session whose record must stay. `decide` never reads it.
 */
export type Event =
  | {
      kind: 'filed';
      at: string;
      brief: string;
      cwd: string;
      /** Which harness runs it: the adapter's name. */
      harness?: string;
      deadlineSeconds?: number;
      /** A session of this harness that the task's attempt should continue rather than start cold. */
      resumeFrom?: string;
      /**
       * The harness's arguments — model, permission mode, effort, tools, MCP servers, context window, worktree, bridge —
       * as one object, `HarnessArgs`. Carried, never read here: a runner hands them to its harness, and `decide` never
       * learns what any of them is. A journal an older runtime wrote may have them beside it, and is read as though it
       * had them here (`upgrade` in `journal.ts`).
       */
      config?: HarnessArgs;
      /**
       * A JSON Schema for the workload's closing statement, handed to the harness verbatim.
       *
       * The workload's own word on whether it has finished, which is worth more than anything we
       * can infer from outside. The engine passes the schema through and records what comes back;
       * it never learns the shape, because the shape is somebody else's vocabulary.
       */
      closeoutSchema?: object;
      /**
       * Filed to wait for the layer above's word: each turn starts only once an `admitted` entry names it, and a task not
       * queued starts on the next pass. Written on every filing, `false` when not asked for; a journal an older runtime
       * wrote has no key and reads as queued, so a store an older daemon filed into is held for the layer above's
       * admission rather than started all at once. A Job's `suspend: true`.
       */
      queued?: boolean;
      /**
       * Which waiting task a free slot of its pool goes to first, higher first: a Pod's priority. Carried for the pass's
       * admission (`core/admission.ts`), never read by `decide`. Absent reads as 0.
       */
      priority?: number;
      /**
       * Held open: an attempt that ends leaves the task waiting on a person — `input-required`, no process
       * running — rather than settled. Their answer (`input`) is a new turn, an attempt continuing the session; a `closed`
       * settles it. Absent on a task not held open, which settles on its first end.
       */
      holdOpen?: true;
      /**
       * Filed long-lived, a Pod's `restartPolicy: Always`: a session that stays open while idle, whose end of a turn, idle
       * listing or silence is not its end, and that only a stop from outside ends. Absent on a job, which runs to its end.
       */
      restartPolicy?: 'Always';
      /** The network the task was filed asking for, `'open'` or `'none'`, carried for the backend, never read by `decide`. Absent: open. */
      network?: 'open' | 'none';
      /**
       * The layer above's labels, a Pod's `metadata.labels`: names to texts its sessions' telemetry says beside the task's id.
       * Carried for the runner, never read by `decide`. Absent when none were given.
       */
      labels?: Record<string, string>;
      /** The W3C trace context of the span that filed the task, when its engine exports. Carried for the runner, never read by `decide`. */
      traceparent?: string;
      /**
       * What its process tree may use of the host, a container's `resources`: `limits.memory`, held by a cgroup of its own. The
       * task's own, as filed (on a journal an older runtime wrote, its engine's defaults written then): a task with none takes its
       * engine's defaults as each attempt starts (`starting`). Carried for the runner, never read by `decide`.
       */
      resources?: TaskResources;
    }
  | {
      kind: 'starting';
      at: string;
      attempt: number;
      resumeFrom?: string;
      nudge?: string;
      mono?: Monotonic;
      /**
       * What the attempt's process tree runs under (`runsUnder`, `core/admission.ts`): the task's own, else its engine's defaults in
       * force as it starts, as a LimitRange's land on a Pod when it is created. Absent where it runs under none, and on a journal an
       * older runtime wrote, whose attempt ran under its `filed` resources. Carried for the runner, never read by `decide`.
       */
      resources?: TaskResources;
    }
  | { kind: 'spawned'; at: string; attempt: number; error?: string; mono?: Monotonic }
  | {
      kind: 'ended';
      at: string;
      attempt: number;
      sessionId: string;
      observed: Outcome;
      reason: EndReason;
      nativeId?: string;
      closeout?: unknown;
      closedOut?: boolean;
      former?: FormerReason;
      usage?: Usage;
      exitCode?: number;
      terminationMessage?: string;
      memory?: MemoryUse;
      denials?: Denial[];
      skills?: string[];
      files?: string[];
      ranOn?: string;
      ranIn?: string;
      limit?: string;
      parked?: Parked;
      error?: string;
      mono?: Monotonic;
    }
  | { kind: 'measured'; at: string; attempt: number; usage: Usage }
  | { kind: 'exited'; at: string; attempt: number; exitCode: number }
  | { kind: 'counted'; at: string; attempt: number; usage: Usage }
  | ({ kind: 'denied'; at: string; attempt: number } & Denial)
  | { kind: 'image'; at: string; attempt: number; image?: string; harnessVersion?: string; ranIn?: string }
  | { kind: 'gap'; at: string; attempt: number; mono?: Monotonic }
  | { kind: 'process'; at: string; attempt: number; pid?: number }
  | { kind: 'held'; at: string; attempt: number; mono?: Monotonic }
  | { kind: 'released'; at: string; attempt: number; mono?: Monotonic }
  | { kind: 'stop-requested'; at: string }
  | ({ kind: 'said' } & Said)
  | ({ kind: 'input' } & Input)
  | { kind: 'closed'; at: string }
  | { kind: 'admitted'; at: string }
  | { kind: 'waits'; at: string; wait?: AdmissionWait }
  | { kind: 'settled'; at: string; outcome: Outcome; note?: string; nativeId?: string }
  | { kind: 'records-let-go'; at: string };

/**
 * Words said to a running attempt's session, when the engine wrote them down, and where its transcript stood as they were handed over
 * (`after`): a fold gives every entry one, null where the journal holds none. Or, with `ahead`, words kept for an attempt that had not
 * started, which its brief holds. `by` is who said them, as the caller named them, and `actor` the same as the caller's own
 * fields, kept as given and never read here. See the `said` event.
 */
export type Said = {
  at: string;
  attempt: number;
  text: string;
  after?: TranscriptMark | null;
  ahead?: true;
  by?: string;
  actor?: Readonly<Record<string, string>>;
};

/**
 * A person's answer to a task held open, and what the turn it starts gives its configuration for itself when they gave any
 * (`TURN_ARGS` in `harness/args.ts`: its spend cap), over the task's own. Carried whole, never opened here. See the `input` event.
 */
export type Input = {
  at: string;
  text: string;
  config?: HarnessArgs;
  /**
   * Which waiting turn a free slot of its pool goes to first, higher first, as filed with the answer: the turn's own priority, as a
   * Pod's, in place of its task's filing. Carried for the pass's admission, never read by `decide`.
   */
  priority?: number;
};

export type Attempt = {
  n: number;
  /** When the intent was journalled. The deadline runs from the FIRST of these, not from filing:
   *  a task queued for admission has not started burning its time. */
  startedAt: string;
  /** The same moment on the monotonic clock, when the engine that journalled it read one. */
  startedMono?: Monotonic;
  /**
   * What its process tree runs under, as its `starting` entry recorded: the task's own, else its engine's defaults in force then.
   * Absent where it runs under none, and on an attempt an older runtime started, which ran under the task's `filed` resources.
   */
  resources?: TaskResources;
  /** Null until the spawn call returned: the window a crash can land in. */
  spawnedAt: string | null;
  /** The spawn's moment on the monotonic clock, when the engine that journalled it read one. */
  spawnedMono?: Monotonic;
  ended: Outcome | null;
  /** The `at` of the `ended` entry: when the engine wrote the end down. Null while the attempt runs. */
  endedAt: string | null;
  /** The end's moment on the monotonic clock, when the engine that journalled it read one. */
  endedMono?: Monotonic;
  reason: EndReason | null;
  /** The harness's own id for this attempt, once something has seen it. What `--resume` takes. */
  nativeId: string | null;
  /** What this attempt was told to continue, decided when it started and never re-derived. */
  resumeFrom?: string;
  /**
   * What it was told instead of the task's brief: a later turn's answer (in a journal an older runtime wrote, also why a session that ended
   * with no statement was back). Carried, never read.
   */
  nudge?: string;
  /** What the workload said when this attempt ended, if it said anything. Carried, never read. */
  closeout?: unknown;
  /**
   * Whether the closing statement its task asked for came, as its end reported it: `false` is a session its harness
   * let go with none. Absent where its task asked for none, where no sighting ended it, and on an end an older runtime
   * wrote. Carried, never read: whether that is a failure is the caller's judgement, not the runtime's.
   */
  closedOut?: boolean;
  /**
   * The reason an older runtime gave this attempt's end that today's are no word for (`FORMER_REASONS`), its end read as the
   * harness's with `closedOut: false`. Absent from every end this runtime writes. Carried, never read.
   */
  former?: FormerReason;
  /** What this attempt consumed; `null` when its runner measured nothing, never zeros. Carried, never read. */
  usage: Usage | null;
  /** How its process exited; `null` for a harness whose process is not ours, or one that never exited. */
  exitCode: number | null;
  /**
   * What its process left in its task's `terminationMessagePath` at its exit, at most 4096 bytes; absent where it left none, or its
   * task named no file. Carried, never read.
   */
  terminationMessage?: string;
  /**
   * What its cgroup said of its memory as it ended, for a task run under a memory limit: `oomKills` above 0 is the kernel ending a
   * process of it, at its limit where `oom` is above 0 too, else the machine's own OOM killer. Absent where it ran under none, or its
   * runner read nothing. Carried, never read.
   */
  memory?: MemoryUse;
  /**
   * The tool calls its harness denied, `[]` for none, when its harness measured them; absent where it could not say. Carried, never
   * read.
   */
  denials?: Denial[];
  /** The skills its session loaded, `[]` for none, when its harness said. Carried, never read. */
  skills?: string[];
  /**
   * The files its session read or wrote, relative to its folder (one outside it by its absolute path), `[]` for none, when its harness
   * said. Carried, never read.
   */
  files?: string[];
  /**
   * What its session really ran on, as its harness resolved the alias the task asked for, when its harness said. Absent from an
   * attempt an older runtime recorded, and from one whose harness cannot say. Carried, never read.
   */
  ranOn?: string;
  /**
   * The permission mode or sandbox its session ran in, the latest its sightings said (see `Sighting.ranIn`). Absent where nothing
   * said one. Carried, never read.
   */
  ranIn?: string;
  /**
   * The code its session's process ran on, the latest its sightings said (see `Sighting.image`). Absent from an attempt an older
   * runtime recorded, and from one whose runner cannot say. Carried, never read.
   */
  image?: string;
  /** Its harness's version, the latest its sightings said (see `Sighting.harnessVersion`). Carried, never read. */
  harnessVersion?: string;
  /** The limit its configuration set that its harness says it ended the session at — `budget` — when it said one. Carried, never read. */
  limit?: string;
  /**
   * The job was parked under a sessions' drain, as its end said (`Parked`): `decide` continues it as the next attempt of its task, resumed
   * in its session, once the drain is lifted — unless a stop was asked. Absent from every other end.
   */
  parked?: Parked;
  /**
   * Which turn of a task held open it belongs to: how many `input`s were journalled before it started. Absent for turn 0,
   * so every attempt of a task not held open — and of a journal an older runtime wrote — folds as turn 0.
   */
  turn?: number;
  /**
   * Why nothing started: what a failed spawn call said (the refusal behind `unstartable`, or an error after which a session may still
   * exist), or what its sighting said of a session that never started or was not resumed (`Sighting.error`). Carried, never
   * read, but behind `unstartable`.
   */
  error?: string;
  /** When its session was first listed with no process, while no process has been seen since: an open gap. See `gap`. */
  gapSince?: string;
  /** The moment the open gap began on the monotonic clock, when the engine that journalled it read one. */
  gapMono?: Monotonic;
  /** The processes its session was seen held in, in order, as journalled. Carried, never read but for the last. See `process`. */
  processes?: number[];
  /** When its session was last seen held back at its hook (`Sighting.heldBack`), while held or since: see `held`. */
  heldSince?: string;
  /** The same moment on the monotonic clock, when the engine that journalled it read one. */
  heldMono?: Monotonic;
  /** When its session was first seen going on after its last hold, absent while it is held: see `released`. */
  releasedAt?: string;
  /** The same moment on the monotonic clock, when the engine that journalled it read one. */
  releasedMono?: Monotonic;
};

export type State = {
  taskId: string;
  /** The `at` of its `filed` entry. `decide` never reads it: which waiting task a pass admits first is the pass's order. */
  filedAt?: string;
  /** Which waiting task a free slot goes to first, as filed. See the `filed` event. `decide` never reads it. */
  priority?: number;
  brief: string;
  cwd: string;
  /** Which harness runs it. `decide` never reads this — only the runner dispatches on it. */
  harness?: string;
  /** Wall clock across all attempts. Absent means no limit. */
  deadlineSeconds?: number;
  /** What the task's first turn continues. Set at filing. */
  resumeFrom?: string;
  /** The harness's arguments, as filed. See the `filed` event. `decide` never reads them. */
  config?: HarnessArgs;
  /** The shape of the workload's closing statement. See the `filed` event. */
  closeoutSchema?: object;
  attempts: Attempt[];
  /** What was said to the task's sessions while they ran, or kept for one before it started, in the order said. No judgement reads it. */
  said: Said[];
  /** Filed to be held open: an end waits on a person. See the `filed` event. */
  holdOpen?: true;
  /** Filed long-lived: only a stop from outside ends its session. See the `filed` event. */
  restartPolicy?: 'Always';
  /** Filed asking for no network: carried for the backend, never read by `decide`. See the `filed` event. */
  network?: 'open' | 'none';
  /** The layer above's labels, as filed. See the `filed` event. `decide` never reads them. */
  labels?: Record<string, string>;
  /** The trace context of the span that filed the task. See the `filed` event. `decide` never reads it. */
  traceparent?: string;
  /** What its process tree may use of the host, as filed. See the `filed` event. `decide` never reads it. */
  resources?: TaskResources;
  /** Filed to wait for the layer above's word: absent on a journal an older runtime wrote, which reads as queued. See the `filed` event. */
  queued?: boolean;
  /** The turn the last `admitted` entry admitted, which is the turn current when it was written. See the `admitted` event. */
  admitted?: number;
  /** Why the last pass left it queued, until it is admitted or starts. See the `waits` event. `decide` never reads it. */
  waits?: AdmissionWait;
  /** A person's answers to a task held open, in the order given. Each starts a turn; the current turn is how many there are. */
  inputs: Input[];
  /** A person closed a task held open: it settles once no attempt of it runs. */
  closed: boolean;
  stopRequested: boolean;
  settled: Outcome | null;
  /** When its sessions' records were first let go of, once they were. See the `records-let-go` event. `decide` never reads it. */
  recordsLetGoAt?: string;
};

/**
 * The one step `decide` names:
 *
 * - `nothing`: nothing to do. Not an error — the common case on a busy store. `refused` when the lifecycle has no edge for
 *   what was seen.
 * - `start`: journal the intent to run attempt N, continuing `resumeFrom`, what its turn continues — told `nudge`, a later
 *   turn's answer, instead of the brief.
 * - `spawn`: an intent with no spawn behind it. Named in advance, so this cannot double-start.
 * - `record-end`: the harness says this attempt is over — or, `unstartable`, refused to start it, in its words (`error`).
 *   Write it down.
 * - `stop`: stop a session its harness still holds — for a person, for the deadline, or to continue it. Its end is read
 *   on a later pass.
 * - `settle`: the task's terminal entry, its outcome and, where one says why, a `note`.
 */
export type Action =
  | { do: 'nothing'; why: string; refused?: Refusal }
  | { do: 'start'; attempt: number; resumeFrom?: string; nudge?: string }
  | { do: 'spawn'; attempt: number; name: string }
  | {
      do: 'record-end';
      attempt: number;
      sessionId: string;
      observed: Outcome;
      reason: EndReason;
      nativeId?: string;
      closeout?: unknown;
      closedOut?: boolean;
      error?: string;
    }
  | { do: 'stop'; sessionId: string; why: string }
  | { do: 'settle'; outcome: Outcome; note?: string };

/**
 * The clock, and how long a spawned session may go unregistered before it is lost. How many sessions may be at work at
 * once is not here: the layer above chooses what starts and `admit`s it, and a task it has admitted starts.
 */
export type Now = {
  at: Date;
  /**
   * The same moment on the monotonic clock: a duration from a journalled moment stamped in the same boot is measured on it
   * (`elapsedMs`), and on the wall clock `at` otherwise. Absent where the machine gives no monotonic reading.
   */
  mono?: Monotonic;
  graceMs: number;
  /**
   * The session names the pass's observation could not read (`Observation.unread`): its harness failed to list them, so a
   * name here that no sighting has is neither there nor gone. Absent, every name was read.
   */
  unread?: ReadonlySet<string>;
  /**
   * A sessions' drain stands at this pass: a parked job is held (`PARK_HELD`) rather than continued. Absent or false, none stands.
   */
  drained?: boolean;
};
