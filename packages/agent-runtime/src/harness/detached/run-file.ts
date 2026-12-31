/**
 * A detached run's file, as the worker (`bin/ae-worker.ts`) and the spawn write it: its schema, its read, the first one a spawn
 * writes, and its state as a sighting says it, the lease of its heartbeat included.
 */
import { Result, Schema } from 'effect';
import { firstRefusal, type SessionState } from '../../core/index.ts';
import { instantNow } from '../../core/engine/now.ts';
import type { LeaseWord } from '../../../contracts/lease.contract.ts';
import { IMAGE } from '../image.ts';
import { elapsedMs, type Instant, type Monotonic } from '../../core/clock.ts';

export { TERMINATION_MESSAGE_BYTES } from '../command/vocabulary.ts';

/**
 * What a resumed session's parent printed and its own totals carry on: cost, API time, and its whole session's tokens in their
 * classes (`carriedOf`). Each absent when the parent gave none; the tokens absent from a run file written before they were kept.
 */
export const CarriedSchema = Schema.Struct({
  costUsd: Schema.optionalKey(Schema.Finite),
  apiMs: Schema.optionalKey(Schema.Finite),
  uncachedTokens: Schema.optionalKey(Schema.Finite),
  cacheWriteTokens: Schema.optionalKey(Schema.Finite),
  cacheReadTokens: Schema.optionalKey(Schema.Finite),
  outputTokens: Schema.optionalKey(Schema.Finite),
});

/**
 * How long a run file may go unbeaten before `observe` looks for its worker's process, and calls it dead once that is gone or cannot be
 * told (`leaseWord`): never a bound on a start, since a live worker slow to beat is working. The worker beats every 5s. Measured from
 * its `beat` on the monotonic clock when it was written in this boot, else from its `heartbeatAt` on the wall clock (`elapsedMs`).
 */
export const STALE_MS = 30_000;

/** What the detached worker writes of its harness's process: its own words, which a run file on disk keeps. */
type WorkerState = 'working' | 'done' | 'failed' | 'stopped';

/**
 * A run file's state in A2A's names — the one place this runner translates, since codex, the check and a Claude Code job all
 * run under the worker:
 *
 *   working, heartbeat fresh                         → working    the worker is at work
 *   working, heartbeat stale, worker seen running    → working    slow, not dead: its first beat not yet written, or late under load
 *   working, heartbeat stale, worker gone or unknown → failed     nobody is left to write its end: the whole lease
 *   done                                             → completed  the harness exited 0
 *   failed                                           → failed     it exited otherwise, or the worker could not start it
 *   stopped                                          → canceled   a stop ended it
 *
 * The worker is seen by the identity its spawn recorded (`WorkerSeen`, `launched.ts`); a run that names none, spawned before one was
 * recorded or on a machine with no `/proc`, is judged by the clock alone, as it was before.
 *
 * No run is waiting on a person: a harness the worker runs has no registry that says so (`Sighting.waitingFor`).
 */
const WORKER_STATES: Record<WorkerState, SessionState> = { working: 'working', done: 'completed', failed: 'failed', stopped: 'canceled' };

/** What one look found of a run's worker process (`lease.contract.ts`): `running`, `gone`, or `unknown` where nothing can say. */
export type WorkerSeen = 'running' | 'gone' | 'unknown';

/**
 * The word a run file's state is read as (`lease.contract.ts`): the worker's own word, except a `working` one whose beat is past the
 * lease while its worker is not seen running, which is `failed`. An age that cannot be read (`NaN`) is past it.
 * @param state The state the worker wrote in its run file.
 * @param beatAgeMs How long ago its last beat was, in milliseconds; `NaN` where it cannot be read.
 * @param leaseMs How long a beat holds the lease, in milliseconds.
 * @param worker Whether the worker is seen running (`workerSeen`).
 * @public
 */
export const leaseWord: LeaseWord = (state, beatAgeMs, leaseMs, worker) =>
  state !== 'working' || beatAgeMs <= leaseMs || worker === 'running' ? state : 'failed';

/** What of a run file its lease reads: its state, and its last beat on both clocks. */
type Beaten = { state: string; heartbeatAt: string; beat?: Monotonic };

/**
 * The run's word as of `now` (`leaseWord`), its worker looked for (`worker`) only where its beat is stale, since that costs a read of
 * `/proc`: given as a thunk, it is asked at most once.
 * @param run The run file's state and its last beat, on both clocks.
 * @param now The instant the run is read as of.
 * @param worker Whether the worker is seen running, or a thunk that looks, asked only where the beat is stale.
 */
export const leased = (run: Beaten, now: Instant, worker: WorkerSeen | (() => WorkerSeen)) => {
  const age = elapsedMs({ at: Date.parse(run.heartbeatAt), mono: run.beat }, now);
  const fresh = run.state !== 'working' || age <= STALE_MS;
  return leaseWord(run.state, age, STALE_MS, fresh ? 'unknown' : typeof worker === 'function' ? worker() : worker);
};

/**
 * A word of a run file as a sighting says it. A word no worker writes is `failed`, as a lease gone is.
 * @param word The state a run file says.
 */
export const stateOfWord = (word: string) => (Object.hasOwn(WORKER_STATES, word) ? WORKER_STATES[word as WorkerState] : 'failed');

/**
 * A run file's state as a sighting says it, as of `now`, its worker as `worker` found it (`leased`).
 * @param run The run file's state and its last beat, on both clocks.
 * @param now The instant the run is read as of.
 * @param worker Whether the worker is seen running, or a thunk that looks, asked only where the beat is stale.
 */
export const detachedStateOf = (run: Beaten, now: Instant, worker: WorkerSeen | (() => WorkerSeen)) =>
  stateOfWord(leased(run, now, worker));

/** The size of a part of an output, in bytes (`OutputPartBounds`). */
const PartBounds = Schema.Struct({ least: Schema.Finite, most: Schema.Finite });

/**
 * A run file as the worker (`bin/ae-worker.ts`) and the spawn write it: what the worker writes about one session, and the
 * whole of what a detached harness knows of it.
 *
 * Its `state` is the worker's own word, kept on disk as it is — one of `working | stopped | done | failed`, the four
 * `ae-worker.ts` writes: `detachedStateOf` translates it, and reads a word no worker writes as `failed`, so the schema takes
 * any text there. **Never `blocked`**: these harnesses run a process and watch it exit, and a process that is waiting on
 * somebody is, from out here, a process that is running. So no detached session reaches the engine's `needs-human`, and
 * none carries a `Sighting.waitingFor`: there is nothing to carry, not something dropped. Only a harness that says a session
 * is waiting, and says what for — a remote A2A agent's Task — can fill that field.
 *
 * The file is the session: `stop` finds the worker by it. Removed, alone or with the store it is in, the worker takes it
 * for a stop, ends its harness and exits, and never writes the file again.
 */
const RunFileSchema = Schema.StructWithRest(
  Schema.Struct({
    name: Schema.optionalKey(Schema.String),
    state: Schema.String,
    pid: Schema.Finite,
    heartbeatAt: Schema.String,
    /** The same beat on the monotonic clock, with its boot's id; absent where the writer could not read one. */
    beat: Schema.optionalKey(Schema.Struct({ boot: Schema.String, ms: Schema.Finite })),
    startedAt: Schema.optionalKey(Schema.String),
    nativeId: Schema.optionalKey(Schema.String),
    logFile: Schema.String,
    exitCode: Schema.optionalKey(Schema.Finite),
    /** For a command given `config.terminationMessagePath`: the file the worker reads once at the process's exit. */
    terminationMessagePath: Schema.optionalKey(Schema.String),
    /**
     * What that file held at the exit, its first `TERMINATION_MESSAGE_BYTES` bytes (`terminationMessageAt`), written beside
     * `exitCode`. Absent where the file was missing or no regular file.
     */
    terminationMessage: Schema.optionalKey(Schema.String),
    /**
     * For a run under a memory limit: the limit in bytes its scope holds (`MemoryMax=`), written by the spawn. Absent: no limit, and
     * the worker reads no cgroup.
     */
    memoryLimit: Schema.optionalKey(Schema.Finite),
    /**
     * The spawn put the worker behind a scope's argv (`scopeArgv`), limited or not: the worker records the scope's folder (`cgroup`).
     * Absent where the host makes no scope, and from a run file written before every session ran in one.
     */
    scoped: Schema.optionalKey(Schema.Literal(true)),
    /**
     * The scope's folder under the cgroup mount, as the worker read its own (`cgroupNow('self')`) in its first write, inside the scope:
     * what an ended run's stop and release end whole, once `scopeToEnd` allows it. Absent with no scope.
     */
    cgroup: Schema.optionalKey(Schema.String),
    /**
     * Why a run with no limit runs bare though the host passed the probe, written by its worker: the scope's program exited before it
     * ran the worker, so the worker it was handed to runs the session bare (`--scope-by`) rather than not at all. Its words are in the
     * run's log.
     */
    unscoped: Schema.optionalKey(Schema.String),
    /**
     * What the run's scope said of its memory (`cgroupMemoryOf`), read by the worker on each beat and at the harness's exit, the last
     * read kept: the run's `Sighting.memory`. Absent where it ran under no limit, or no read found its cgroup.
     */
    memory: Schema.optionalKey(
      Schema.Struct({
        limitBytes: Schema.Finite,
        peakBytes: Schema.optionalKey(Schema.Finite),
        oomKills: Schema.Finite,
        oom: Schema.optionalKey(Schema.Finite),
        inUsePeakBytes: Schema.optionalKey(Schema.Finite),
      }),
    ),
    /** The harness's own id this run resumed, the host's word: its conversation is then this run's to grow (`recordTaken`). */
    resumeFrom: Schema.optionalKey(Schema.String),
    /**
     * The totals its parent printed, read once at the spawn of a run of a harness that carries them on, and taken off its own: each
     * absent when the parent printed none, `{}` when there was no parent. Absent from a run file spawned before it was
     * written, whose parent is looked for among the run files instead.
     */
    carried: Schema.optionalKey(CarriedSchema),
    /**
     * The code the run's worker runs (`IMAGE`), written by the spawn and kept by the worker: the run's `Sighting.image`. Absent from a
     * run file spawned before it was written.
     */
    image: Schema.optionalKey(Schema.String),
    /**
     * The mode its spec's command runs the session in (`HarnessSpec.command`'s `ranIn`), written by the spawn: the run's
     * `Sighting.ranIn` where its output says none. Absent where the command gave none, and from a run file spawned before it was written.
     */
    ranIn: Schema.optionalKey(Schema.String),
    /**
     * The spend cap its request asked for (`config.budgetUsd`), in dollars, written by the spawn: what tells a run whose harness says
     * what it has spent so far (`HarnessSpec.transcript.spent`) from one whose harness says none. Absent where it asked none, and
     * from a run file spawned before it was written, whose record is never read for a spend so far.
     */
    capUsd: Schema.optionalKey(Schema.Finite),
    /**
     * The harness folder its request named (`config.harnessFolder`), written by the spawn: where the host keeps the harness's own
     * record of the session (`HarnessSpec.transcript`), and the folder a session of no wall ran under. Absent where it asked none, and
     * from a run file spawned before it was written, whose record is looked for in the engine's own folder.
     */
    harnessFolder: Schema.optionalKey(Schema.String),
    /**
     * The harness folder of its own a walled session ran under (`SpawnRequest.sessionFolder`), written by the spawn: where its record is
     * until the host takes it back. Absent with no wall, and from a run started before a session had one, which is read to its end in
     * its `harnessFolder`.
     */
    sessionFolder: Schema.optionalKey(Schema.String),
    /**
     * The variables of the worker's own environment that hold a secret's value, by name, never a value: what the worker masks in all it
     * writes of the run (`secret-mask.ts`). Absent where the run is given no secret.
     */
    masks: Schema.optionalKey(Schema.Array(Schema.String)),
    /**
     * Where the harness writes its closing statement itself (`HarnessIO.closeoutFile`), which the worker masks at its exit. Absent where
     * the run is given no secret, or its harness is given no such file.
     */
    answerFile: Schema.optionalKey(Schema.String),
    /** For a spec with `input`: what the worker writes on the harness's stdin. Absent, the run takes no words. */
    input: Schema.optionalKey(
      Schema.Struct({
        first: Schema.String,
        inbox: Schema.String,
        from: Schema.Finite,
        closesOn: Schema.Struct({ key: Schema.String, value: Schema.String }),
      }),
    ),
    /**
     * How far into the inbox the worker has written on, in bytes: every line before it was handed to the harness, or was
     * about to be — the worker writes this before it writes the line, so a worker started again on this run file never
     * writes one twice. Absent, nothing has been, and the worker starts at `input.from`.
     */
    inputAt: Schema.optionalKey(Schema.Finite),
    /** The worker's stop grace and heartbeat, as the spawn wrote them (`DetachedOptions`); absent from a run file written before. */
    stopGraceMs: Schema.optionalKey(Schema.Finite),
    beatMs: Schema.optionalKey(Schema.Finite),
    /**
     * The size the run's output is kept within, written by the spawn of a long-lived run (`plannedOutput`): its log and its streams are in
     * parts (`kept-output.ts`). Absent: each is one file, kept whole.
     */
    keep: Schema.optionalKey(Schema.Struct({ stream: PartBounds, log: PartBounds })),
    /**
     * The worker keeps the run's output once at its end (`keepCounted`, `kept-once.ts`), written by the spawn of a run whose streams are
     * kept whole and as they are. Absent: a run in parts, one whose capture is cut first (`HarnessSpec.keepOutput`), and one spawned
     * before.
     */
    once: Schema.optionalKey(Schema.Literal(true)),
    /** The socket the worker wakes the engine on at its end (`wakeSocketOf`); absent from one spawned before. */
    wake: Schema.optionalKey(Schema.String),
    /** The harness printed the line that closes its input, and the worker ended its stdin: words said now reach nobody. */
    inputClosed: Schema.optionalKey(Schema.Literal(true)),
    /**
     * The harness printed its start event (`HarnessSpec.start`) with no id there: the 1-based `line` of its stdout, the `field`
     * read, and what was `found` in it, as JSON cut at 200 characters, or `nothing`. The run is unread (`startRefusalOf`).
     */
    startRefused: Schema.optionalKey(Schema.Struct({ line: Schema.Finite, field: Schema.String, found: Schema.String })),
    /**
     * Why the harness never started a session: the last line it wrote on stderr, where it failed before its start event, or why it could
     * not be spawned. The run's `Sighting.error`. Absent from a run whose session started, and where nothing said why.
     */
    startError: Schema.optionalKey(Schema.String),
    /**
     * The harness's process, as the worker wrote it the moment it spawned it: its pid, which leads the harness's process group, and when
     * it started (`processStart`), absent where there is no `/proc`. What a run left behind is found by it once its worker has ended or
     * is gone (`left.ts`). Absent before the harness was started, and from a run file written before it was kept.
     */
    harness: Schema.optionalKey(Schema.Struct({ pid: Schema.Finite, start: Schema.optionalKey(Schema.String) })),
  }),
  [Schema.Record(Schema.String, Schema.Unknown)],
);

export type RunFile = typeof RunFileSchema.Type;

/** A run file read, by the name its run is under. */
export type Run = { name: string; run: RunFile };

/** What a resumed run's parent printed as its totals, as `RunFileSchema` keeps it. */
export type Carried = NonNullable<RunFile['carried']>;

const isRunFile = Schema.is(RunFileSchema);

/**
 * The run file in `text`, or why it is none: the first field a worker would have written otherwise. JSON that does not parse
 * is none too — a worker rewriting it is caught mid-write, and the next read finds it whole.
 * @param text The run file's text, as read from disk.
 */
export const runFileIn = (text: string) => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return `it is not JSON yet (${e instanceof Error ? e.message : String(e)})`;
  }
  if (isRunFile(parsed)) return parsed;
  const decoded = Schema.decodeUnknownResult(RunFileSchema)(parsed);
  if (Result.isSuccess(decoded)) return decoded.success;
  const { path, words } = firstRefusal(RunFileSchema, parsed, 'a worker writes');
  const key = path.map(String).join('.');
  return key ? `its \`${key}\` is not what a worker writes (${words})` : 'it is no run file a worker writes';
};

/**
 * The run file the spawn writes before its worker starts: `plan`, working, with no pid yet, its first beat on both clocks, and the
 * code it is spawned from (`image`).
 * @param plan What the spawn plans for the run, written onto the run file for the worker to read.
 */
export const firstRunFile = (plan: object) => {
  const now = instantNow();
  return JSON.stringify({ ...plan, image: IMAGE, state: 'working', pid: 0, heartbeatAt: new Date(now.at).toISOString(), beat: now.mono });
};
