/**
 * What `Engine.layer` is built from and what it answers with: the harnesses it names, its options, the task it files and the
 * reports it gives — and what the engine refuses of its options before it builds anything.
 */
import { Layer, Predicate } from 'effect';
import path from 'node:path';
import { own, type Event } from '../core/index.ts';
import type { HarnessArgs, RunnerOps } from '../harness/index.ts';
import { Admission, type IoCounts, type ObserveCount, type RefusedMove, type StoreOps, type TaskView } from '../core/engine/index.ts';

export type { ObserveCount } from '../core/engine/index.ts';
import { claudeCodeOps, type Attached } from '../harness/claude/index.ts';
import { DEFAULT_HARNESSES } from './default-harnesses.ts';
import { memoryBytesOf, memoryQuantityRefusal } from '../core/memory.ts';
import { machineMemory, sliceFolderOf, sliceMemoryOf, type MachineReading } from './machine.ts';
import type { TaskResources } from '../core/domain.ts';
import { detachedOps, type DetachedOptions, type HarnessSpec } from '../harness/detached/detached.ts';
import { hasHome, ownHomeOps } from '../harness/detached/own-home.ts';
import { CAPABILITIES } from '../harness/declaration.ts';
import { CLAUDE_DECLARATION } from '../harness/claude/vocabulary.ts';
import { REMOTE_DECLARATION } from '../a2a/vocabulary.ts';
import { tokened } from '../harness/mcp-token.ts';
import type { Backend } from '../harness/backend.ts';
import type { BareLeave } from '../harness/chosen-backend.ts';
import { hostBackend } from '../harness/host.ts';
import { secreted, type Secrets } from '../harness/secret-env.ts';
import { telemetered, telemetryRefusalOf, type Telemetry } from '../harness/telemetry.ts';
import {
  holderRefusal,
  remoteConfigRefusal,
  remoteOps,
  type Credentials,
  type HolderAgent,
  type MissingCredential,
  type RemoteAgent,
} from '../a2a/index.ts';

/**
 * A harness, as one of four things:
 *   `'claude'`      Claude Code as the engine runs it, every session on the Agent SDK: each task a job (its own process,
 *                   detached by us, or attached beside the held sessions while this process holds them), and a long-lived
 *                   one (`restartPolicy: 'Always'`) held attached
 *   a `HarnessSpec` any CLI that runs a prompt and exits — we keep the registry
 *   a `RemoteAgent` an A2A agent another party runs, by its URL or its card (`a2a/remote.ts`) — we keep the registry of
 *                   what we sent it; its secrets come from `credentials`
 *   a `RunnerOps`   anything else at all: a runner the consumer wrote, its sightings in A2A's names
 *
 * Each counts its sessions under the engine's ceiling (`maxConcurrent`, or its pool's own, `poolCeilings`) in a pool of its own,
 * named as the harness is; one brought as
 * an object may name a `pool` instead (`Pooled`), so two harnesses under one rate limit share one ceiling. A `HarnessSpec` may be marked
 * `privileged` (`Privileged`), and its tasks then run on the host whatever the engine's backend walls.
 */
export type HarnessConfig = 'claude' | (HarnessSpec & Pooled & Privileged) | (RemoteAgent & Pooled) | (RunnerOps & Pooled);

/** The pool a harness brought as an object counts its sessions in, when not its own: a name of one or more characters. */
export type Pooled = { pool?: string };

/**
 * Whether a harness's tasks run on the host, outside the wall the engine puts its other sessions behind: a privileged container's word, set
 * here on the harness and never on a task, since whoever files a task could then ask to leave the wall (`docs/backends.md`).
 */
export type Privileged = { privileged?: true };

/** The room an engine keeps for the turns of a priority or higher, and the pools its memory is lent to (`EngineOptions.keptRoom`). */
export type KeptRoomOption = { priority: number; sessions: number; memory?: string; memoryLentTo?: readonly string[] };

/** What a long wait raises a queued task to (`EngineOptions.raiseWaiting`). */
export type RaiseWaitingOption = { priority: number; afterMs: number };

/** The largest priority the kept room names: a Pod's priority is an int32. */
const KEPT_PRIORITY_MOST = 2 ** 31 - 1;

/** The keys a kept room takes. */
const KEPT_ROOM_KEYS = new Set(['priority', 'sessions', 'memory', 'memoryLentTo']);

/** Why the pools the kept memory is lent to cannot be read, or `undefined`: anything but a list of pool names. */
const memoryLentToRefusalOf = (given: unknown) =>
  given === undefined || (Array.isArray(given) && given.every((pool) => typeof pool === 'string' && pool !== ''))
    ? undefined
    : `\`keptRoom.memoryLentTo: ${JSON.stringify(given) ?? typeof given}\` is not a list of pools. Give the names of the pools whose tasks may start in the kept memory, as \`['short']\`, or leave it out to lend it to none.`;

/**
 * Why `keptRoom` cannot be held, or `undefined`: anything but `{ priority, sessions, memory?, memoryLentTo? }`, a `priority` not a
 * whole number in int32, `sessions` not a whole number from 0, a `memoryLentTo` that is no list of pool names, a `memory`
 * `memoryBytesOf` does not read.
 */
const keptRoomRefusalOf = (given: unknown) => {
  if (given === undefined) return undefined;
  const fix = "Give `{ priority: 1000, sessions: 1, memory: '4Gi' }`, or leave it out to keep none.";
  if (!Predicate.isObject(given) || Object.keys(given).some((k) => !KEPT_ROOM_KEYS.has(k)))
    return `\`keptRoom: ${JSON.stringify(given) ?? typeof given}\` is not a kept room. ${fix}`;
  const { priority, sessions, memory } = given;
  if (typeof priority !== 'number' || !Number.isInteger(priority) || priority < -KEPT_PRIORITY_MOST - 1 || priority > KEPT_PRIORITY_MOST)
    return `\`keptRoom.priority: ${JSON.stringify(priority) ?? typeof priority}\` is not a priority. Give a whole number from ${-KEPT_PRIORITY_MOST - 1} to ${KEPT_PRIORITY_MOST}: the turns at it or above take the kept room.`;
  if (typeof sessions !== 'number' || !Number.isInteger(sessions) || sessions < 0)
    return `\`keptRoom.sessions: ${JSON.stringify(sessions) ?? typeof sessions}\` is not a count of places. Give a whole number from 0, the places kept in each pool beyond \`maxConcurrent\`.`;
  const lent = memoryLentToRefusalOf(given.memoryLentTo);
  if (lent !== undefined || memory === undefined) return lent;
  if (typeof memory !== 'string') return `\`keptRoom.memory: ${JSON.stringify(memory)}\` is not a quantity. ${fix}`;
  const words = memoryQuantityRefusal(memory);
  return words ? `\`keptRoom.memory\`: ${words}` : undefined;
};

/**
 * Why `raiseWaiting` cannot be held, or `undefined`: anything but `{ priority, afterMs }`, a `priority` not a whole number in int32, or
 * an `afterMs` not a number of milliseconds from 0.
 */
const raiseWaitingRefusalOf = (given: unknown) => {
  if (given === undefined) return undefined;
  const fix = 'Give `{ priority: 1, afterMs: 1800000 }`, or leave it out to raise none.';
  if (!Predicate.isObject(given) || Object.keys(given).some((k) => k !== 'priority' && k !== 'afterMs'))
    return `\`raiseWaiting: ${JSON.stringify(given) ?? typeof given}\` is not a raise. ${fix}`;
  const { priority, afterMs } = given;
  if (typeof priority !== 'number' || !Number.isInteger(priority) || Math.abs(priority) > KEPT_PRIORITY_MOST)
    return `\`raiseWaiting.priority: ${JSON.stringify(priority) ?? typeof priority}\` is not a priority. ${fix}`;
  if (typeof afterMs !== 'number' || !Number.isFinite(afterMs) || afterMs < 0)
    return `\`raiseWaiting.afterMs: ${JSON.stringify(afterMs) ?? typeof afterMs}\` is not a time in milliseconds. ${fix}`;
  return undefined;
};

/**
 * What `Engine.layer` builds an engine from. `maxConcurrent` is the engine's ceiling: how many sessions of each pool may be at work at
 * once, a whole number from 1. With it, a pass admits the tasks filed `queued` while their pool has room, the highest `priority`
 * first, then the earliest filed; without it, a queued task waits for `admit`. A task filed unqueued starts on the next pass, ceiling
 * or not.
 */
export type EngineOptions = {
  /**
   * The memory limit a task filed with no resources of its own runs under, as a LimitRange's default lands on a Pod when it is
   * created: a Kubernetes quantity (`Resources`). Never written onto the task: applied as each attempt starts and recorded on its
   * `starting` event, so the journal says what each ran under, a resize reaches every task not yet started, and an attempt
   * already started keeps its own. Refused at `Engine.layer` unless `memoryBytesOf` reads it. Absent: no default.
   */
  defaultLimits?: { memory: string };
  /**
   * The memory request a task filed with no resources of its own runs under, as a LimitRange's defaultRequest: a Kubernetes
   * quantity, applied beside `defaultLimits` as each attempt starts, and what admission counts the task at against the machine
   * (`reserved`), as the engine holds it when it admits. Refused at `Engine.layer` unless `memoryBytesOf` reads it, and when above
   * `defaultLimits.memory`. Absent: a task with no request of its own is counted at its limit, else at nothing.
   */
  defaultRequests?: { memory: string };
  /**
   * The memory kept off the machine for the daemon and the machine itself, as kubelet's system-reserved: a Kubernetes quantity.
   * Given, each pass admits a queued task only while the memory requests of every task holding a slot, the newcomer's among them,
   * fit the machine's total less it, and the newcomers with what holds a slot and has no process yet fit the memory available now
   * less it (`admitting`); a task that does not fit waits, its view saying so (`TaskView.waits`). Refused at `Engine.layer` unless
   * `memoryBytesOf` reads it. Absent: the ceiling alone admits.
   */
  reserved?: { memory: string };
  /**
   * The machine's memory as one reading gives it, asked once per pass while `reserved` is given: its total and what is available
   * now, in bytes, or `undefined` where it cannot be read, and that pass admits by the ceiling alone. Absent: `/proc/meminfo`
   * (`machineMemory`), and with `cgroupParent` given, the slice's ceiling and working set (`sliceMemoryOf`): a reading of its own may carry
   * `slice`. A test plants its own.
   */
  machine?: () => MachineReading | undefined;
  /**
   * The systemd slice each limited task's scope is made in (`systemd-run --slice=`), as Docker's `--cgroup-parent`: the slice an
   * operator caps to bound every limited session together. A unit name ending `.slice`. Absent: the user manager's root slice.
   */
  cgroupParent?: string;
  /**
   * What the wall backend grants or keeps from a walled session, besides the home and the runtime's store it always keeps (`wallBackend`):
   * `reads`, folders and files every session may read (the layer above's own, such as the file a client finds its daemon by), and
   * `denied`, folders no session may read. Each an absolute path, as `path.resolve` gives it. Absent: none.
   *
   * `bare`, whether a session may run with no wall on a machine that cannot make one: `allowed`, asked at each start,
   * and `words`, what a session refused for it is told to do after what the machine lacks. A machine that can wall always walls,
   * allowed or not. Absent: every session may run bare.
   */
  wall?: { reads?: string[]; denied?: string[]; bare?: BareLeave };
  /** The sessions at work at once in each pool: a whole number from 1. Absent: no ceiling, and nothing is admitted but by `admit`. */
  maxConcurrent?: number;
  /**
   * A pool's own ceiling in place of `maxConcurrent`, by the pool's name, or `null` for none: a pool no ceiling bounds, whose tasks
   * never wait for a slot and are admitted by the machine's memory (`reserved`) and `unschedulable` alone, as a namespace with no
   * ResourceQuota is bounded by its node. A whole number from 1, or `null`. Refused at `Engine.layer` without `maxConcurrent`.
   */
  poolCeilings?: Record<string, number | null>;
  /**
   * The room kept for the turns of `priority` or higher (a task's filed priority, or its turn's, given with an answer): `sessions`
   * places in each pool beyond `maxConcurrent`, and `memory`, a Kubernetes quantity, of the machine's room while `reserved` is given,
   * which no turn below `priority` is admitted into — as a ResourceQuota scoped to a PriorityClass bounds the other classes, kept by
   * admission alone, since nothing running is stopped for it. A turn that may take it takes a kept place before a place under the
   * ceiling. `memoryLentTo` names the pools whose tasks may start in the kept memory all the same, never in a kept place: short work,
   * which gives it back as it ends. What such a task takes is not counted as used of it, so the other turns below `priority` still see
   * all of it kept. Refused at `Engine.layer` for a `priority` that is not a whole number in int32, `sessions` that is not a whole
   * number from 0, a `memory` `memoryBytesOf` does not read, and a `memoryLentTo` that is not a list of names. Absent: none is kept.
   */
  keptRoom?: KeptRoomOption;
  /**
   * What a long wait raises a queued task to: one that has waited `afterMs` milliseconds, from its filing or its last answer, takes its
   * turn at `priority` where its own is lower, the earliest filed first among them. Without it a task of a low priority waits as long as
   * higher ones keep coming. It never takes the room kept for a person's turn (`keptRoom`), which reads the priority filed. Refused at
   * `Engine.layer` for a `priority` that is not a whole number in int32 and an `afterMs` below 0. Absent: none is raised.
   */
  raiseWaiting?: RaiseWaitingOption;
  /**
   * Asked on every pass before it admits, of each pool a queued task waits in: while it says true of a pool the pass admits no queued
   * task of it, as a node marked `unschedulable` takes no new Pod but those that tolerate it (a DaemonSet's); what is at work goes on,
   * `admit` still admits, and a task filed unqueued still starts. Absent: every pool is always schedulable.
   */
  unschedulable?: (pool: string) => boolean;
  /**
   * Where the file-backed store lives. Required, and with no default: an engine made with no root would write into the person's own
   * `~/.agent-engine`, so the caller that knows where the store is says so (`AE_ROOT`, read in `src/cli/main.ts` alone). Ignored when
   * you bring your own `journal`, which is where the records then go.
   */
  root: string;
  /**
   * The store to keep the engine's records in, instead of the files under `root`: any `StoreOps`, a `JournalOps` among them. Every
   * `append` goes on its `feed` too, and a store that can signal an append (`subscribe`) wakes `watch` at once.
   */
  journal?: StoreOps;
  harnesses?: Record<string, HarnessConfig>;
  defaultHarness?: string;
  /**
   * The secret for a remote agent's security scheme, asked on every request that needs one: `scheme` is the scheme's name on
   * the agent's card, `agentUrl` the agent's configured URL (for an agent given by its card, the URL of the interface it is
   * reached on), `harness` the name the agent is configured under. `undefined` when there is none, and a task on an agent
   * whose card asks for it is refused before anything is sent. A secret is sent as a header and written nowhere: not on the
   * task, the journal, the registry or the feed.
   */
  credentials?: Credentials;
  /**
   * What to do when `credentials` gives no secret for a scheme, in words: the end of the refusal a task on that agent is
   * refused with, `unstartable`. A caller that keeps its secrets somewhere of its own names the place — the variable to
   * set, say. Absent, the refusal says to give `Engine.layer` a `credentials` that answers for the scheme.
   */
  missingCredential?: MissingCredential;
  /**
   * The value of each secret a task names in `config.secretEnv`, asked at every spawn (`secreted`) and each time a held session is
   * taken up again: `name` is the secret's name and `task` the id of the task. `undefined` when there is none, and a spawn that names it is
   * refused before anything runs, a held session ended `failed` rather than resumed. The
   * value is laid in the session's process and written nowhere: not on the task, the journal, the feed or a run file; and where the
   * session says one of 8 characters or more as it was given, what is recorded and served of it says `***` (`harness/secret-mask.ts`).
   */
  secrets?: Secrets;
  /**
   * Where the sessions this engine starts export their telemetry: an OTLP/HTTP collector the process chose, handed to every spawn
   * (`telemetered`), tagged with the task's id and labels, and with the trace context of the span that filed the task. A harness that
   * exports says it in its own variables; one that does not ignores it. Absent: no session exports, whatever the process's
   * environment.
   */
  telemetry?: Telemetry;
  /**
   * The Claude Code the attached sessions are run with (`pathToClaudeCodeExecutable`), where it is not the Agent SDK's own bundled
   * CLI: a command of this runtime's own, as a container's is. Read by both roads the SDK runs — a held session (`hold`) and a
   * job's own process (`claudeJobSpec`, as `AE_CLAUDE_EXECUTABLE`) — and by the session a state read opens (`mcpState`), which is
   * the same road. Absent: the SDK's own.
   */
  claudeExecutable?: string;
  /**
   * The folder each harness's program is looked for in first (`<harnessBin>/claude`, `<harnessBin>/codex`), read at every spawn so a
   * program put there after the engine started is run: a layer above's tools folder, where a person activates a harness. Named by
   * `claudeExecutable` or `AE_CLAUDE_EXECUTABLE`, Claude Code is run as named; absent or empty, the Agent SDK's own bundled CLI, then
   * the program on PATH.
   */
  harnessBin?: string;
  /**
   * The names of this process's environment let through to every process a task starts, whatever its harness, as an administrator lists
   * them in systemd's `PassEnvironment=`: beside them a process inherits what any program needs and what its harness signs in by, and
   * nothing else (`inheritedEnv`). An unset one is ignored, and the telemetry's never pass. Carried by the runners and never by a task, so
   * none is journalled. Absent: none.
   */
  inherits?: readonly string[];
  /**
   * The engines that hold the sessions this one only reads, by the harness each holds: for each, a function asked at every follow
   * of that harness's sessions, answering the card that engine served on its own port (`Served.cards`), as the JSON it answered, or
   * `undefined` for a harness no one holds now. Given a card, this engine's `follow` of that session is dialled on that port
   * (`holderSeamOf`) and nothing else is: a spawn, a stop, words said, a view, a transcript, logs and output are read here, off the
   * files both engines share, so this engine still answers with the holder down — just not live, which is also what `undefined`
   * answers: that follow reads the files, exactly as an engine given no holder at all does.
   *
   * A function and not a value, because a holder's port is ephemeral while a layer above may build its engine once for its whole
   * process: a value would be the holder that was up when the engine was built, and a viewer would dial a dead port after any
   * restart of the holder. The token is not here: `credentials` gives it for the card's `bearer` scheme, and a `holder` with no
   * `credentials` that answers is refused at the first follow, in words naming the fix.
   *
   * Named for a harness this engine does not run, or does not run as Claude Code attached (`'claude'`), it is refused before the
   * engine builds (`holderRefusal`): no other harness's sessions are held by a process of ours. What the function answers is
   * refused at the follow that asked for it (`holderAgentRefusal`), since there is nothing to read until then.
   */
  holder?: Record<string, () => HolderAgent | undefined>;
};

/** A task to file (`Engine.file`). */
export type TaskSpec = {
  brief: string;
  /**
   * The brief cut into parts, for storage alone: a store that keeps bodies keeps each long part once, however many tasks file it,
   * and a session is told `brief`, whole, as ever. Refused unless the parts, put end to end, are `brief`.
   */
  briefParts?: string[];
  cwd: string;
  harness?: string;
  deadlineSeconds?: number;
  /** Continue an existing session of this harness instead of starting cold. */
  resumeFrom?: string;
  /**
   * How the harness starts the session — its model, permission mode, tools, effort, MCP servers, context window, Remote
   * Control, worktree and spend cap (`HarnessArgs`, each key described there). The adapter's configuration: carried on the task,
   * handed to the runner at every spawn, and read by nothing else — `decide` and the loop never open it. Refused, before
   * anything is journalled, when a key is no harness argument, a value is one no harness could use, or its harness does
   * not take it; and a harness argument filed beside `config` rather than in it is refused, naming where it goes.
   */
  config?: HarnessArgs;
  /**
   * A JSON Schema for the workload's closing statement, handed to the harness verbatim.
   *
   * A harness that can take a structured final answer uses it — Claude Code as its StructuredOutput
   * tool, Codex as `--output-schema` — and the moment the workload gives one, the attempt is over.
   * The statement is recorded on the attempt (`state.attempts[n].closeout`) and never read by the
   * engine: its shape is yours.
   */
  closeoutSchema?: object;
  /**
   * Hold the task open when an attempt ends, rather than settle it: the task waits, phase `input-required` — A2A's
   * `TASK_STATE_INPUT_REQUIRED` — with no process running, until a person `answer`s it, which starts its next turn, or
   * `close`s it, which settles it. A turn is one attempt, under `deadlineSeconds` and a budget of its own, so a task may
   * wait on a person for as long as they take; a turn that does not end `succeeded` settles the task `failed`. `stop` settles it `stopped`,
   * waiting or not. Refused unless `true`.
   */
  holdOpen?: true;
  /**
   * Wait for the word to start: the task is filed and a pass starts nothing of it until `admit` names it — then
   * the next pass starts it. A task held open waits for the word again before each later
   * turn. For a layer above that decides itself what runs when; `view` says `admission: 'queued'` while it waits, and its
   * phase stays `pending`. Absent, or `false`, starts it on the next pass. Refused unless true or false.
   */
  queued?: boolean;
  /**
   * Long-lived, a Pod's `restartPolicy: Always`: the session stays open while idle — the end of a turn, an idle listing and silence are not
   * its end — and only `stop` ends it; a person can `say` it words, or attach to it, at any time. A session that ends with no stop asked
   * settles the task `failed`. Taken only by Claude Code (`'claude'`), whose long-lived session runs attached in the process that holds the
   * sessions (a spawn with no holder ends `unstartable`), and a `RunnerOps` brought as its own; refused beside `holdOpen`,
   * `deadlineSeconds` or `closeoutSchema`, and unless `'Always'`.
   */
  restartPolicy?: 'Always';
  /**
   * What of the network the session may reach: `'open'`, the default, or `'none'`. Which a session gets is the engine's backend's to hold:
   * the host's cannot wall, so a task asking `'none'` ends `unstartable` there, naming what to change.
   */
  network?: 'open' | 'none';
  /** Choose the id yourself, to keep it in step with a row in your own database. */
  id?: string;
  /**
   * Which queued task a free slot of its pool goes to first, higher first, as a Pod's priority: a whole number in int32. Absent is 0;
   * tasks of one priority go in the order they were filed. Read by the pass's admission alone (`maxConcurrent`).
   */
  priority?: number;
  /**
   * The caller's labels, a Pod's `metadata.labels`: names to texts, said on each of the task's sessions' telemetry beside `task`, its
   * id. Carried, never judged. Refused unless at most 16 entries, each named by a lowercase word other than `task`, with a text of 1
   * to 256 characters and no control character.
   */
  labels?: Record<string, string>;
  /**
   * What the task's process tree may use, a container's `resources`: `limits.memory` alone, a Kubernetes quantity (`8Gi`, `512Mi`,
   * `4G`). Its harness and every child it starts run in a cgroup of their own under it, and a process that passes it is ended by the
   * kernel there alone; the attempt says so (`Attempt.memory`). Absent: the engine's `defaultLimits` as it holds them when each
   * attempt starts, else no limit. Taken by every harness that runs a process here, refused on a remote agent's; any other key is
   * refused.
   */
  resources?: Resources;
};

/**
 * A task's resources, a container's: its limits and its requests, of memory alone, each a Kubernetes quantity. The request is what
 * admission counts it at against the machine (`EngineOptions.reserved`); absent, its limit stands for it. Refused when above the limit.
 */
export type Resources = { limits?: { memory?: string }; requests?: { memory?: string } };

/**
 * One pass: how many tasks it read, how many actions it took, the sessions at work on each harness as it left them — its
 * last attempt open, and `working` or not yet listed; a `blocked` one is not — and the
 * view of every task it left unsettled — built off the pass's one observation of each harness and the fold it made, so a
 * layer above that decides what to `admit` reads the store without asking any harness again — and what the pass
 * cost, as facts: `ms`, its wall time, and `observed`, each harness's observes made during it (`ObserveCount`). Nothing decides on
 * them.
 *
 * `refused` is every move the task's lifecycle had no edge for in this pass, off the same steps: the task, the state
 * it was in and the event it was handed. Such a task did nothing and will be asked again next pass, so a refusal that persists
 * is on every report until something changes; a layer above says it once (`wf up`). Empty on a healthy store, and a settled
 * task is never on it.
 *
 * `unreadable` says why each task whose journal did not read was left out of the pass, naming its file, the entry and the field —
 * on every report while it lasts, as a refusal is — and each feed entry no runtime wrote that the pass skipped, on the report of
 * the pass that met it. Every other task is moved all the same. Empty on a healthy store.
 *
 * `unobserved` says why a harness's look failed this pass, one sentence each, naming the harness and in its words (a registry row
 * that does not decode names the row, its field and the fix): on every report while it lasts, on none after. The names that look
 * was to find are unread (`observed`'s `unread` counts it), and no rule reads the words. Empty on a healthy store.
 */
export type TickReport = {
  tasks: number;
  actions: number;
  running: Record<string, number>;
  views: TaskView[];
  ms: number;
  observed: Record<string, ObserveCount>;
  refused: RefusedMove[];
  unreadable: string[];
  unobserved: string[];
  /**
   * How long until the engine's next move by its own clock (`dueIn`, `core/due.ts`): the soonest of the unsettled tasks' deadlines, grace
   * windows, respawn gaps and restart backoffs that count now, and the next refresh of an MCP token, or of a copy of Claude Code's own
   * sign-ins, a session in flight uses (`mcp-refresh.ts`). Absent when none does: only a write or the layer above's backstop wakes it.
   */
  dueInMs?: number;
};

/**
 * What this engine's reads and spawns have cost, as running totals: the runtime's own reads and spawns (`IoCounts`, per process), and
 * each harness's observes, whichever call made them — a pass, a `view`, a `transcript` (per engine). Read inside `Engine.tallied`, the
 * same totals of that program's own work alone. A caller that wants one call's cost takes the difference before and after it.
 */
export type EngineIo = IoCounts & { observed: Record<string, ObserveCount> };

/**
 * The session an attempt ended as, as its harness named it then (the `ended` entry's `sessionId`, the sighting's): what an
 * observe would have listed it by. Undefined for an attempt no harness ever named, whose end says so in parentheses.
 * @param events The task's journal.
 * @param attempt The number of the attempt.
 */
export const handleOf = (events: readonly Event[], attempt: number) => {
  const end = [...events].reverse().find((e) => e.kind === 'ended' && e.attempt === attempt);
  return end?.kind === 'ended' && !['(never seen)', '(never started)'].includes(end.sessionId) ? end.sessionId : undefined;
};

/**
 * A harness given as a spec: an object that names its `command`.
 * @param h The harness as configured.
 */
export const isSpec = (h: HarnessConfig): h is HarnessSpec & Pooled & Privileged => typeof h === 'object' && 'command' in h;
/**
 * A remote A2A agent: an object that is neither a spec (`command`) nor a runner (`spawn`).
 * @param h The harness as configured.
 */
export const isRemote = (h: HarnessConfig): h is RemoteAgent => typeof h === 'object' && h !== null && !('command' in h) && !('spawn' in h);

/**
 * What the harness `h` declares it can do: Claude Code's declaration for the literal `'claude'`, a spec's own `can` (with its range of
 * windows), a remote agent's (`REMOTE_DECLARATION`, which takes no task's config of ours) — and `undefined` for a `RunnerOps` brought as
 * its own, the consumer's, which is asked nothing. Every check of what a harness takes reads this, never the harness's kind or name.
 * @param h The harness as configured.
 */
export const declarationOf = (h: HarnessConfig) =>
  h === 'claude'
    ? CLAUDE_DECLARATION
    : isSpec(h)
      ? { can: h.can, ...(h.contextTokens === undefined ? {} : { contextTokens: h.contextTokens }) }
      : isRemote(h)
        ? REMOTE_DECLARATION
        : undefined;

/** What `runnersOf` builds each harness with, beside the harnesses themselves: each read by the harnesses that need it. */
type RunnersGiven = {
  /** The store's root, under which each harness keeps its registry. */
  root: string;
  /** A remote agent's secrets, and the words for one not given (`EngineOptions`). */
  credentials?: Credentials;
  missingCredential?: MissingCredential;
  /** What a session's secret environment is given from (`secreted`). */
  secrets?: Secrets;
  /** Where each spawn exports its telemetry (`telemetered`). */
  telemetry?: Telemetry;
  /** The sessions Claude Code holds attached, in this process. */
  attached?: Attached;
  /** The Claude Code a session runs, where it is not the Agent SDK's own. */
  claudeExecutable?: string;
  /** The folder each harness's program is looked for in first, at every spawn (`EngineOptions.harnessBin`). */
  harnessBin?: string;
  /** The names of the engine's environment let through to every process a task starts (`EngineOptions.inherits`). */
  inherits?: readonly string[];
  /** Where each session runs, chosen at each start (`chosenBackend`). Absent: the host's, in the user manager's own slice. */
  backend?: Backend;
  /** Where a privileged harness's tasks run (`Privileged`), the host's backend. Absent: the host's, in the user manager's own slice. */
  host?: Backend;
};

/**
 * Each configured harness as the seam's value, by name: composed into one `Runner`, and asked directly for a task's logs. With
 * `telemetry`, each spawn is told where to export (`telemetered`), before its secrets are given (`secreted`), which may keep its tools'
 * details back; and its secrets are given before its servers' tokens are looked for (`tokened`), since a token is held under its server's
 * headers and one of them may be a secret.
 * @param harnesses The engine's harnesses, each by its name.
 * @param given What every runner is made with: the store's root, the credentials, the telemetry and where programs are found.
 */
export const runnersOf = (harnesses: Record<string, HarnessConfig>, given: RunnersGiven) => {
  const host = given.host ?? hostBackend();
  const backend = given.backend ?? host;
  return Object.fromEntries(
    Object.entries(harnesses).map(([name, h]) => {
      const ops = runnerOf(name, h, given, host, backend);
      const handed = secreted(tokened(ops, given.root), given.secrets);
      return [name, given.telemetry ? telemetered(handed, given.telemetry) : handed] satisfies [string, RunnerOps];
    }),
  ) satisfies Record<string, RunnerOps>;
};

/**
 * The spec `h` as the engine runs it: one that looks for its program (`inHarnessBin`) looks in the engine's `harnessBin` first.
 * @param h The spec as it is configured.
 * @param harnessBin The folder each harness's program is looked for in first; undefined for none.
 */
export const specIn = (h: HarnessSpec, harnessBin: string | undefined) => (harnessBin && h.inHarnessBin ? h.inHarnessBin(harnessBin) : h);

/** The runner of the spec `h`: one whose walled sessions have a home of their own hands them it. */
const specOps = (h: HarnessSpec, root: string, options: DetachedOptions) =>
  hasHome(h) ? ownHomeOps(h, root, options) : detachedOps(h, root, options);

/**
 * The harness `h`, configured under `name`, as the seam's value, a spec's program looked for as `specIn` says: a privileged one's tasks
 * run on `host`, every other's on `backend`.
 */
const runnerOf = (name: string, h: HarnessConfig, given: RunnersGiven, host: Backend, backend: Backend) => {
  const { root, credentials, missingCredential, harnessBin, inherits } = given;
  const onHost = isSpec(h) && h.privileged === true;
  return (
    h === 'claude'
      ? claudeOf(given, backend)
      : isSpec(h)
        ? specOps(specIn(h, harnessBin), root, { backend: onHost ? host : backend, onHost, ...(inherits ? { inherits } : {}) })
        : isRemote(h)
          ? remoteOps(name, h, root, credentials, undefined, { missingCredential })
          : h
  ) satisfies RunnerOps;
};

/** Claude Code's runner, built from what `runnersOf` is given. */
const claudeOf = ({ root, attached, claudeExecutable, harnessBin, inherits }: RunnersGiven, backend: Backend) =>
  claudeCodeOps(
    {
      root,
      ...(claudeExecutable ? { claudeExecutable } : {}),
      ...(harnessBin ? { harnessBin } : {}),
      ...(inherits ? { inherits } : {}),
      backend,
    },
    attached,
  ) satisfies RunnerOps;

/**
 * Which of `harnesses` a holder can hold: those whose declaration declares `hold` — Claude Code configured as the literal `'claude'`, and
 * no other the runtime ships. Those are the sessions one process holds attached, and the only ones another process cannot read live off
 * the files both engines share — a remote agent's are the other party's, a detached one's and a command's are on the store. One rule,
 * read by what a holder serves (`servingOf` in `engine.ts`), by what `holder` may name (`holdersRefusalOf`), and by a layer above that
 * configures a viewer off the runtime's door: a copy of it elsewhere drifts the day the rule changes.
 * @param harnesses The engine's harnesses, each by its name.
 */
export const heldHarnessesOf = (harnesses: Record<string, HarnessConfig>) =>
  Object.entries(harnesses)
    .filter(([, h]) => declarationOf(h)?.can.includes('hold') === true)
    .map(([name]) => name);

/** The booleans a `HarnessSpec` said what it takes by, before its `can` list replaced them: each refused at `Engine.layer`, by name. */
const RETIRED_SPEC_FIELDS = ['claudeFlags', 'codexArgs', 'commandArgs', 'env', 'enabledSkills', 'mounts', 'callAdmission'];

/**
 * Why a spec's declaration cannot be read, or `undefined`: a boolean `can` replaced, which would be read as nothing; a `can` that is no
 * list of capability words; a `privileged` other than `true`; a range of windows with no `contextTokens` in `can`, or that word with no
 * range.
 */
const specRefusalOf = (name: string, h: HarnessSpec & Privileged) => {
  const retired = RETIRED_SPEC_FIELDS.find((field) => Object.hasOwn(h, field));
  if (retired !== undefined) {
    return `the \`${name}\` harness's spec carries \`${retired}\`, which a spec no longer says what it takes by: list it in \`can\` instead (\`can: ['${retired === 'mounts' ? 'readOnlyMount' : retired}', ...]\`, the words of \`CAPABILITIES\`), and take \`${retired}\` off.`;
  }
  const privileged: unknown = h.privileged;
  if (privileged !== undefined && privileged !== true) {
    return `the \`${name}\` harness's spec has \`privileged: ${JSON.stringify(privileged) ?? typeof privileged}\`. Give \`privileged: true\` to run its tasks on the host, outside the wall, or leave it out.`;
  }
  const can: unknown = h.can;
  const stray = Array.isArray(can) ? can.find((word) => !(CAPABILITIES as readonly unknown[]).includes(word)) : undefined;
  if (!Array.isArray(can) || stray !== undefined) {
    return `the \`${name}\` harness's spec has the \`can\` ${JSON.stringify(stray ?? can) ?? String(can)}, which is no list of what a harness takes. Give \`can\` the words of \`CAPABILITIES\` it takes, like \`['env', 'memoryLimit']\`, or \`[]\` for none.`;
  }
  if (can.includes('contextTokens') !== (h.contextTokens !== undefined)) {
    return `the \`${name}\` harness's spec ${h.contextTokens === undefined ? 'lists `contextTokens` in `can` with no range of windows' : 'gives a range of `contextTokens` its `can` does not list'}: give both, \`can: ['contextTokens', ...]\` and \`contextTokens: { least, most }\`, or neither.`;
  }
  return undefined;
};

/**
 * Why one of `options.holder`'s names cannot be taken, or `undefined`: the first `holderRefusal` refuses, in the options' order.
 * The harnesses it is read against are the ones the engine will run — `DEFAULT_HARNESSES` where the options name none, as `make`
 * reads them — so a holder of the `claude` harness is taken by an engine that was given no `harnesses` at all. Only the names
 * are read here, and that each entry is a function at all: what a function *answers* is refused at the follow that asks it
 * (`holderAgentRefusal`).
 */
const holdersRefusalOf = (options: Omit<EngineOptions, 'root'>) => {
  const harnesses = options.harnesses ?? DEFAULT_HARNESSES;
  const names = Object.keys(harnesses);
  const held = heldHarnessesOf(harnesses);
  for (const [name, holder] of Object.entries(options.holder ?? {})) {
    const refused = holderRefusal(name, holder, { harnesses: names, claude: held.includes(name) });
    if (refused) return refused;
  }
  return undefined;
};

/** Why `maxConcurrent` is not a ceiling, or `undefined`: anything but a whole number from 1. */
const ceilingRefusalOf = (maxConcurrent: unknown) =>
  maxConcurrent === undefined || (Number.isInteger(maxConcurrent) && (maxConcurrent as number) >= 1)
    ? undefined
    : `\`maxConcurrent: ${typeof maxConcurrent === 'number' ? maxConcurrent : JSON.stringify(maxConcurrent)}\` is not a ceiling. Give the sessions each pool may have at work at once, a whole number from 1, or leave it out for none.`;

/**
 * Why `poolCeilings` is not a set of ceilings, or `undefined`: anything but a plain record of pool names, each a whole number from 1 or
 * null, or one given with no `maxConcurrent`, since an engine with no ceiling admits nothing by itself.
 */
const poolCeilingsRefusalOf = (options: Omit<EngineOptions, 'root'>) => {
  const given: unknown = options.poolCeilings;
  if (given === undefined) return undefined;
  if (typeof given !== 'object' || given === null || Array.isArray(given)) {
    return `\`poolCeilings\` is ${JSON.stringify(given)}, which is no record. Give each pool's name and its ceiling, a whole number from 1 or null for none, or leave it out.`;
  }
  if (options.maxConcurrent === undefined) {
    return '`poolCeilings` is given with no `maxConcurrent`, and an engine with no ceiling admits nothing by itself. Give `maxConcurrent`, or leave `poolCeilings` out.';
  }
  for (const [pool, ceiling] of Object.entries(given)) {
    if (!pool.trim()) return '`poolCeilings` names a pool with no name. Name each pool as its harness is, or by its `pool`.';
    if (ceiling !== null && !(Number.isInteger(ceiling) && (ceiling as number) >= 1)) {
      return `\`poolCeilings\` gives the \`${pool}\` pool ${JSON.stringify(ceiling) ?? typeof ceiling}, which is not a ceiling. Give the sessions it may have at work at once, a whole number from 1, or null for none.`;
    }
  }
  return undefined;
};

/** The name a systemd slice takes: a unit name, its parts joined by `-`, ending `.slice`. */
const SLICE = /^[A-Za-z0-9:_.\\-]+\.slice$/;

/**
 * Why the option `name`, a `{ memory }` of one quantity, cannot be held, or `undefined`: anything but `{ memory }` alone, its quantity
 * one `memoryBytesOf` does not read (`memoryQuantityRefusal`'s words). `what` says what the quantity is for, in the refusal's words.
 */
const memoryOptionRefusalOf = (name: string, given: unknown, what: string) => {
  if (given === undefined) return undefined;
  const memory = Predicate.isObject(given) ? given.memory : undefined;
  if (!Predicate.isObject(given) || typeof memory !== 'string' || Object.keys(given).some((k) => k !== 'memory'))
    return `\`${name}: ${JSON.stringify(given) ?? typeof given}\` is not ${what}. Give \`{ memory: '8Gi' }\`, or leave it out.`;
  const words = memoryQuantityRefusal(memory);
  return words ? `\`${name}.memory\`: ${words}` : undefined;
};

/**
 * Why `wall` cannot be held, or `undefined`: not an object of `reads` and `denied`, each a list of absolute paths, and `bare`, its
 * `allowed` a function and its `words` a text, alone.
 * @param wall The engine's `wall` option, of any shape.
 */
const wallRefusalOf = (wall: unknown) => {
  if (wall === undefined) return undefined;
  const given: Record<string, unknown> = typeof wall === 'object' && wall !== null && !Array.isArray(wall) ? { ...wall } : {};
  const sane = (v: unknown) =>
    v === undefined || (Array.isArray(v) && v.every((p) => typeof p === 'string' && path.isAbsolute(p) && path.resolve(p) === p));
  const leave = (v: unknown) =>
    v === undefined ||
    (Predicate.isObject(v) && typeof v.allowed === 'function' && typeof v.words === 'string' && Object.keys(v).length === 2);
  if (
    typeof wall !== 'object' ||
    wall === null ||
    Array.isArray(wall) ||
    Object.keys(given).some((k) => k !== 'reads' && k !== 'denied' && k !== 'bare') ||
    !leave(given.bare) ||
    !sane(given.reads) ||
    !sane(given.denied)
  ) {
    return `\`wall: ${JSON.stringify(wall) ?? typeof wall}\` is not what the wall takes. Give \`{ reads: ['/abs/path'], denied: ['/abs/path'], bare: { allowed: () => boolean, words: '…' } }\`, each optional and each path absolute, or leave it out.`;
  }
  return undefined;
};

/**
 * Why `defaultLimits`, `defaultRequests`, `reserved`, `machine` or `cgroupParent` cannot be held, or `undefined`: a `defaultLimits`,
 * a `defaultRequests` or a `reserved` that is not `{ memory }` of a quantity (`memoryOptionRefusalOf`); a default request above the
 * default limit, which would file every task promised more than it may use; a `machine` that is not a function; a `cgroupParent`
 * that is not a slice's unit name.
 */
const limitsRefusalOf = (options: Omit<EngineOptions, 'root'>) => {
  const refused =
    memoryOptionRefusalOf(
      'defaultLimits',
      options.defaultLimits,
      'a default limit, a quantity every task filed with no limit of its own is held to',
    ) ??
    memoryOptionRefusalOf(
      'defaultRequests',
      options.defaultRequests,
      'a default request, a quantity every task filed with no resources of its own is counted at',
    ) ??
    memoryOptionRefusalOf('reserved', options.reserved, 'a reserve, the memory kept off the machine for the daemon and the machine');
  if (refused) return refused;
  const limit = options.defaultLimits === undefined ? undefined : memoryBytesOf(options.defaultLimits.memory);
  const request = options.defaultRequests === undefined ? undefined : memoryBytesOf(options.defaultRequests.memory);
  if (limit !== undefined && request !== undefined && request > limit)
    return `\`defaultRequests.memory: ${options.defaultRequests?.memory}\` is above \`defaultLimits.memory: ${options.defaultLimits?.memory}\`: every task filed with neither would be promised more than it may use. Lower the default request to the limit or under it, or raise the limit.`;
  if (options.machine !== undefined && typeof options.machine !== 'function')
    return '`machine` is a function, `() => { totalBytes, availableBytes } | undefined`, asked once per pass: give one, or leave it out for `/proc/meminfo`.';
  const wall = wallRefusalOf(options.wall);
  if (wall !== undefined) return wall;
  const parent: unknown = options.cgroupParent;
  if (parent !== undefined && (typeof parent !== 'string' || !SLICE.test(parent) || parent === '-.slice')) {
    return `\`cgroupParent: ${JSON.stringify(parent) ?? typeof parent}\` is not a systemd slice. Give a unit name ending \`.slice\`, like \`sessions.slice\`, or leave it out for the user manager's own.`;
  }
  return undefined;
};

/**
 * Why the harness `name` cannot be taken as given, or `undefined`: a word other than `'claude'` — `'claude-bg'`, the `claude --bg`
 * road a former runtime had, named with what replaced it — a `pool` that is not a name, a spec's declaration (`specRefusalOf`) and a
 * remote agent's config.
 */
const harnessConfigRefusalOf = (name: string, h: HarnessConfig) => {
  if ((h as unknown) === 'claude-bg') {
    return `the \`${name}\` harness is \`'claude-bg'\`, Claude Code's \`--bg\` sessions, which this runtime no longer runs: every Claude Code session runs on the Agent SDK. Configure it as \`'claude'\`, and file a session meant to stay open with \`restartPolicy: 'Always'\`, which runs attached while a daemon holds the sessions.`;
  }
  if (typeof h !== 'object' && h !== 'claude') {
    return `the \`${name}\` harness is ${JSON.stringify(h) ?? String(h)}, which is no harness: give \`'claude'\`, a \`HarnessSpec\`, a remote agent or a \`RunnerOps\`.`;
  }
  const pooled: Record<string, unknown> = typeof h === 'object' && h !== null ? h : {};
  if (Object.hasOwn(pooled, 'pool') && (typeof pooled.pool !== 'string' || !pooled.pool.trim())) {
    return `the \`${name}\` harness names the \`pool\` ${JSON.stringify(pooled.pool) ?? String(pooled.pool)}, which is not a name. Give the name of the pool its sessions share a ceiling in, or leave it out for a pool of its own.`;
  }
  if (typeof h === 'object' && h !== null && isSpec(h)) return specRefusalOf(name, h);
  const { pool: _, ...agent } = pooled;
  return typeof h === 'object' && h !== null && isRemote(h) ? remoteConfigRefusal(name, agent) : undefined;
};

/**
 * Why an engine cannot be built from these options, in a sentence that says what to do instead — or `undefined`. Asked of the options as
 * handed in, untyped, and refuses, in this order: a `sayTimeoutMs`, which no harness reads now; a `maxConcurrent` that is not a whole
 * number from 1; a `keptRoom` or a `raiseWaiting` it cannot hold (`keptRoomRefusalOf`, `raiseWaitingRefusalOf`); a harness named by a
 * word other than `'claude'`, or brought as
 * an object whose `pool` is not a name; a spec whose `can` cannot be read, or that carries a boolean `can` replaced (`specRefusalOf`);
 * a remote agent's entry `remoteConfigRefusal` refuses, its `pool` aside; a `holder` entry `holderRefusal` refuses; an
 * `unschedulable`, a `credentials` or a `missingCredential` that is not a function; an `inherits` that is no list of text;
 * and a `telemetry` that names no collector.
 * @param options The engine's options as handed in, its `root` aside.
 */
export const optionsRefusalOf = (options: Omit<EngineOptions, 'root'>) => {
  if (Object.hasOwn(options, 'sayTimeoutMs')) {
    return "`sayTimeoutMs` bounded a `say` to a Claude Code `--bg` session's inbox, and this runtime runs no such session: a job and a held session take words on their own input. Leave `sayTimeoutMs` out.";
  }
  const ceiling =
    ceilingRefusalOf(options.maxConcurrent) ??
    poolCeilingsRefusalOf(options) ??
    keptRoomRefusalOf(options.keptRoom) ??
    raiseWaitingRefusalOf(options.raiseWaiting);
  if (ceiling) return ceiling;
  const limits = limitsRefusalOf(options);
  if (limits) return limits;
  for (const [name, h] of Object.entries(options.harnesses ?? {})) {
    const refused = harnessConfigRefusalOf(name, h);
    if (refused) return refused;
  }
  const holders = holdersRefusalOf(options);
  if (holders) return holders;
  if (options.unschedulable !== undefined && typeof options.unschedulable !== 'function') {
    return '`unschedulable` is a function, `(pool) => boolean`, asked on every pass: give one, or leave it out.';
  }
  if (options.credentials !== undefined && typeof options.credentials !== 'function') {
    return '`credentials` is a function, `(scheme, agentUrl, harness) => secret | undefined`: give one, or leave it out.';
  }
  if (options.secrets !== undefined && typeof options.secrets !== 'function') {
    return '`secrets` is a function, `(name, task) => value | undefined`: give one, or leave it out.';
  }
  if (options.missingCredential !== undefined && typeof options.missingCredential !== 'function') {
    return '`missingCredential` is a function, `(scheme, agentUrl, harness) => words`: give one, or leave it out.';
  }
  return inheritsRefusalOf(options.inherits) ?? telemetryRefusalOf(options.telemetry);
};

/** Why `inherits` is no list of names let through to a task's processes, or `undefined`: anything but an array of text. */
const inheritsRefusalOf = (inherits: unknown) =>
  inherits === undefined || (Array.isArray(inherits) && inherits.every((name) => typeof name === 'string'))
    ? undefined
    : "`inherits` is a list of the names of this process's variables to let through to every task, like `['JAVA_HOME']`: give one, or leave it out.";

/**
 * The machine an engine over `options` admits against, as one pass reads it (`AdmissionRule.machine`): its `machine`'s reading, else
 * `/proc/meminfo`'s, with the floor `reserved` keeps off it — and nothing where `reserved` is not given, or the reading answers none.
 */
const machineOf = (options: EngineOptions) => {
  const reservedBytes = options.reserved === undefined ? undefined : memoryBytesOf(options.reserved.memory);
  if (reservedBytes === undefined) return undefined;
  const read: () => MachineReading | undefined = options.machine ?? machineMemory;
  const uid = process.getuid?.();
  const sliceRead =
    options.machine === undefined && options.cgroupParent !== undefined && uid !== undefined
      ? () => sliceMemoryOf(sliceFolderOf(uid, options.cgroupParent ?? ''))
      : () => undefined;
  return () => {
    const reading = read();
    if (reading === undefined) return undefined;
    const slice = reading.slice ?? sliceRead();
    return {
      totalBytes: reading.totalBytes,
      availableBytes: reading.availableBytes,
      reservedBytes,
      ...(slice === undefined ? {} : { slice }),
    };
  };
};

/**
 * The room an engine keeps, as a pass holds it (`AdmissionRule.kept`): the priority, the places per pool, the memory in bytes and the
 * pools it is lent to where some are named; nothing where none is given.
 */
const keptOf = (room: KeptRoomOption | undefined) =>
  room === undefined
    ? undefined
    : {
        priority: room.priority,
        slots: room.sessions,
        bytes: room.memory === undefined ? 0 : (memoryBytesOf(room.memory) ?? 0),
        ...(room.memoryLentTo === undefined ? {} : { memoryLentTo: room.memoryLentTo }),
      };

/**
 * What an engine over `options` admits under (`Admission`): its `maxConcurrent`, its `keptRoom` (`keptOf`), its `raiseWaiting`, its
 * `unschedulable`, the
 * machine it reads while
 * `reserved` is given (`machineOf`), the pool each of `harnesses` counts in — the `pool` it names, else its own name; a task with
 * no harness counts in `default` — and the defaults a task with no resources of its own runs under (`defaultsOf`): `defaultLimits`
 * and `defaultRequests`, for a harness of `harnesses` that runs a process here, never a remote agent's, whose process the other
 * party's and no cgroup of ours holds.
 * @param options The engine's options.
 * @param harnesses The engine's harnesses, each by its name.
 */
export const admissionOf = (options: EngineOptions, harnesses: Record<string, HarnessConfig>) => {
  const machine = machineOf(options);
  const kept = keptOf(options.keptRoom);
  const { defaultLimits, defaultRequests } = options;
  const defaults: TaskResources | undefined =
    defaultLimits === undefined && defaultRequests === undefined
      ? undefined
      : {
          ...(defaultLimits ? { limits: { memory: defaultLimits.memory } } : {}),
          ...(defaultRequests ? { requests: { memory: defaultRequests.memory } } : {}),
        };
  return Layer.succeed(Admission)({
    ...(options.maxConcurrent !== undefined ? { ceiling: options.maxConcurrent } : {}),
    ...(options.poolCeilings !== undefined ? { ceilings: options.poolCeilings } : {}),
    ...(options.unschedulable !== undefined ? { unschedulable: options.unschedulable } : {}),
    ...(machine !== undefined ? { machine } : {}),
    ...(kept !== undefined ? { kept: () => kept } : {}),
    ...(options.raiseWaiting !== undefined ? { raised: options.raiseWaiting } : {}),
    poolOf: (harness) => {
      const h = harness !== undefined && Object.hasOwn(harnesses, harness) ? harnesses[harness] : undefined;
      return typeof h === 'object' && h !== null && typeof h.pool === 'string' ? h.pool : (harness ?? 'default');
    },
    ...(defaults !== undefined
      ? {
          defaultsOf: (harness: string | undefined) => {
            const h = harness === undefined ? undefined : own(harnesses, harness);
            return h === undefined || isRemote(h) ? undefined : defaults;
          },
        }
      : {}),
  });
};

/**
 * Why a record is no record of remote servers to read the state of, as a sentence that says what to do, or `undefined`.
 * @param servers What `mcpState` was handed: the remote servers, by name.
 */
export const mcpStateRefusal = (servers: unknown) => {
  if (typeof servers !== 'object' || servers === null || Array.isArray(servers)) {
    return `takes a map of remote MCP servers by name, as a record holds them; it was handed ${JSON.stringify(servers)}. Give { "<name>": { "type": "http", "url": "https://..." } }.`;
  }
  const names = Object.keys(servers);
  if (!names.length) {
    return 'takes at least one server, and was handed none: a state is read of the servers a record holds. Ask it of a record that holds one, or do not ask.';
  }
  for (const name of names) {
    const server = (servers as Record<string, unknown>)[name];
    if (typeof server !== 'object' || server === null || !('url' in server)) {
      return `\`${name}\` is not a remote server, and a state is read of one alone: a server the harness starts has no connection to report. Give it a \`url\`, or take it off the ask.`;
    }
  }
  return undefined;
};
