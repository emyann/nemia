#!/usr/bin/env node
/**
 * The detached worker: one harness process, babysat, reported.
 *
 * Every harness the runtime runs on a process of its own is run through it. It is deliberately dependency-free and dull — it
 * starts before the engine can help it and outlives the engine that started it, so anything clever in here is a thing that
 * breaks while nobody is watching.
 *
 * Its whole contract is the run file: `{ state, pid, heartbeatAt, beat, nativeId, startRefused, harness }`, rewritten as the
 * session moves and on a timer. The heartbeat is what makes "the worker was killed" observable —
 * a stopped session and a stalled one are indistinguishable on disk without it. That is the cost
 * of owning a registry, and owning a registry is the cost of being harness-agnostic. `beat` is the heartbeat on the monotonic
 * clock, read by the runtime's own `monoNow`, so the lease is measured whatever the wall clock is set to.
 *
 * A harness that reads its messages on its stdin (`HarnessSpec.input`) is given them here: the brief's line first, then
 * each line of the run's inbox as it is appended — the person's file, which this only reads — until a line of the
 * harness's output closes its input, when stdin is ended. How far into the inbox has been written on is on the run file
 * (`inputAt`), written before each line is, so a worker started again on the run file writes no word twice: at most once,
 * never twice. What it cannot give a harness it starts again is the words the one before heard.
 *
 * A stop sent before its pid is on disk has no process to signal, so the driver leaves it as a file (`stopFile`) and reads
 * the pid again. The worker's half, in this order, so that one of the two always sees the other and a stop is heard
 * whenever it lands:
 *
 * 1. It hears SIGTERM and SIGINT before it publishes its pid: a stop is sent to the pid on disk, and a worker that met
 *    SIGTERM before it had a handler would die of it, leaving its harness running under a run file that says `working`
 *    until the lease calls it dead. Node runs a signal handler on the event loop, never inside this synchronous start, so
 *    `child` is set by the time one runs.
 * 2. It publishes its pid, in its first write of the run file.
 * 3. It reads the stop file after the pid is published, never before: a stop that finds no pid leaves the file first, and
 *    one that leaves it after this read finds the pid. Asked already, it starts nothing, writes `stopped` and exits. Only a
 *    worker `spawn` launched reads it, whose run file has no pid: one started again on a run file its worker left is not
 *    the run a stop asked before was asked of.
 * 4. It starts the harness.
 *
 * A stop heard once the harness runs ends its process group, and kills what is left of it `STOP_GRACE_MS` later: the worker
 * exits only once the group is empty, since a child that ignored SIGTERM, left behind by a harness that did not, has
 * nothing to find it by after. A harness a stop ended is written with no exit code, -1, whatever it exited with: how a process
 * ends on SIGTERM is no answer of its own.
 *
 * The harness's pid and its start (`processStart`) go on the run file (`harness`) as soon as it is spawned, once every handler a write
 * may reach is set: what a run leaves in its harness's process group once this worker has ended, or died, is found by it and stopped by
 * the runner (`harness/detached/left.ts`), since nobody here is left to.
 *
 * The run file is the session. Removed — the file alone, or the store it is in — the session has been taken away, and
 * nobody is left who could stop its harness: `stop` finds a worker by its run file. So the worker takes a run file gone
 * from under it for a stop, writes nothing again, so the file is never made anew, and exits. It notices at its next write:
 * the heartbeat, within `BEAT_MS`, or sooner at a word or an id. Its parent going is not a stop: outliving the engine
 * is what it is for.
 *
 * The harness's own id for its session (`nativeId`) is read from its start event (`HarnessSpec.start`): the first whole line of its
 * stdout that is a JSON object whose own keys hold each of `start.event`'s values. Lines before it are passed over, so a key of the
 * same name on another line is never taken for it, and stderr is not read for it. Its `start.id` field must be an id, a string of hex
 * and dashes, 16 or more: otherwise the start is refused, `startRefused` naming the line, the field and what was there, and its session
 * is unread, never read as having no id. A stream that ends with no start event keeps no id and no refusal: its harness never started a
 * session.
 *
 * A harness that fails before it prints its start event, or that could not be spawned, never started a session: the last line it wrote on
 * stderr (the wall's words where the wall refused it), or the spawn's error, goes on the run file as `startError`, beside the exit code.
 *
 * The harness's environment is the worker's, with the plan's `env` over it. Its stdout and stderr both go to the log, in the order
 * they arrive; with `streams`, each also goes whole to a file of its own, the one place a reader finds one apart from the other.
 *
 * A plan with `keep` is of a run kept running for as long as it is wanted, whose output has no end: its log and its streams are written
 * in parts within those bounds, the oldest removed (`keptWriter`, `harness/detached/kept-output.ts`), and each write is on disk before
 * the harness's next output is read. A worker started again on the run file goes on from the newest part.
 *
 * A plan with `once` is of a run whose output is kept once when it ends: this counts the bytes each stream wrote in turn, and once its
 * files are closed, before it writes the run's end, writes that order beside the log and removes the streams' files (`keepCounted`,
 * `harness/detached/kept-once.ts`), where the files' sizes agree with the count. It reads none of the output back, and a failure there
 * leaves the files for the pass that compacts, and never stops the end from being written.
 *
 * A plan with `masks` names the variables of this worker's environment that hold a secret's value: each value is masked in all this writes
 * of the run (`harness/secret-mask.ts`) — the log, each stream's file, the bytes counted for the order, a start's error and a refused
 * start, the termination message — and in the closing statement the harness wrote itself (`answerFile`), before the run's end is written.
 * What it reads of the output itself, the start event and the line that closes the input, it reads as the harness printed it.
 *
 * A plan with `terminationMessagePath` has that file read once, at the harness's exit, and what it held written as `terminationMessage`
 * beside the exit code (`terminationMessageAt`).
 *
 * A plan with `scoped` was started in a scope of its own (`scopeArgv`, `harness/cgroup.ts`), this worker the one process in it: its first
 * write records the scope's folder (`cgroup`), read off its own cgroup with no race, for the runner to end the scope whole once the run
 * has ended, from outside it. The worker never ends its own scope. A worker started again on a run file its worker left keeps the
 * folder the first recorded, and reads none of its own.
 *
 * A plan with `memoryLimit` was started in such a scope under that limit, this worker beside its harness in it: on each beat and at the
 * harness's exit it reads its own cgroup's files (`cgroupMemoryOf('self')`) and writes what they say as `memory`, the last read kept
 * where a read finds nothing. It outlives the harness in the cgroup, so the OOM kill that ended a runaway child is still counted there
 * when it writes the end.
 *
 * A worker started with `--scope-by <argv> --` (a run with no limit, `startWorker`'s `bareIfRefused`) is started bare and starts the
 * worker that runs the session behind that argv, on the same run file, then waits. Once that worker has published its pid (its first
 * write), it names it in the run's `.launched`, as the spawn named this one, and exits, writing nothing on the run file: from then on
 * there is one worker, in its scope. Where the scope's program exits before any worker published a pid (`systemd-run` refusing, a user
 * manager gone since the probe passed), it runs the session itself, bare, as a worker with no scope does, and writes why (`unscoped`)
 * with no folder: a session with no limit never needed a scope to run. That refusal is read off the run file as it was handed, word
 * for word: a run file that says no pid says it of the next run as well, spawned again under the name once the scope's worker ran
 * this one to its end unseen, and a file that changed or went is no run of this worker's to start.
 *
 * Once it has written the run's last state (the harness's exit, a spawn error, or a stop found before the start) it sends the session's
 * name as one line on the plan's `wake` socket (`harness/detached/wake.ts`), and only then leaves. The send is bounded, drops every
 * error, and is skipped for a run that vanished: the engine's listener only wakes, and the run file is the record. A run file with no
 * `wake` sends nothing.
 *
 * argv: <runFile> [--scope-by <scope argv> --]  — JSON: { cmd, args, cwd, logFile, env?, streams?, stopFile?, start?, input?,
 * inputAt?, stopGraceMs?, beatMs?, keep?, once?, terminationMessagePath?, memoryLimit?, scoped?,
 * masks?, answerFile? }
 */
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { quote } from '../src/core/quote.ts';
import { WORKER_BEAT_MS, WORKER_STOP_GRACE_MS } from '../src/harness/detached/worker-bounds.ts';
import { terminationMessageAt } from '../src/harness/detached/termination-message.ts';
import { cgroupMemoryOf, cgroupNow, memoryKept, type CgroupMemory } from '../src/harness/cgroup.ts';
import { monoNow } from '../src/core/engine/now.ts';
import { processStart } from '../src/process/alive.ts';
import { sendWake } from '../src/harness/detached/wake.ts';
import { keepCounted, turnsCounted } from '../src/harness/detached/kept-once.ts';
import { keptWriter } from '../src/harness/detached/kept-output.ts';
import { byteMask, maskedText, masksOf } from '../src/harness/secret-mask.ts';
import { ownBytesOf } from '../src/core/own-bytes.ts';
import { replaceFile } from '../src/core/replace.ts';
import { TERMINATION_MESSAGE_BYTES } from '../src/harness/command/vocabulary.ts';
import type { OutputBounds, OutputPartBounds } from '../src/core/output-part.ts';

/** The run file the worker is started on, its one argument; a worker started without one says how to start it, and exits 2. */
const runFile = ((given: string | undefined) => {
  if (given !== undefined) return given;
  process.stderr.write('ae-worker: give the run file to work from, as `node bin/ae-worker.ts <runFile>`\n');
  process.exit(2);
})(process.argv[2]);
/** The run file as the spawn wrote it and this worker read it: one that still reads so has had no worker publish on it. */
const handed = fs.readFileSync(runFile, 'utf8');
const plan = JSON.parse(handed) as {
  name?: string;
  wake?: string;
  cmd: string;
  args: string[];
  cwd: string;
  logFile: string;
  env?: Record<string, string>;
  streams?: { stdout: string; stderr: string };
  stopFile?: string;
  start?: { event: Record<string, string>; id: string };
  pid?: number;
  input?: { first: string; inbox: string; from: number; closesOn: { key: string; value: string } };
  inputAt?: number;
  stopGraceMs?: number;
  beatMs?: number;
  keep?: OutputBounds;
  once?: true;
  terminationMessagePath?: string;
  memoryLimit?: number;
  scoped?: true;
  cgroup?: string;
  unscoped?: string;
  masks?: string[];
  answerFile?: string;
};

/** What is masked in all this worker writes of the run: the values of the variables the plan names. */
const masks = masksOf((plan.masks ?? []).flatMap((name) => process.env[name] ?? []));

/** The argv this worker was handed to start the session's worker behind (`--scope-by`), its `--` last; absent with none. */
const scopeBy = process.argv[3] === '--scope-by' ? process.argv.slice(4) : undefined;
/** How often a worker handed `--scope-by` reads the run file for the pid of the worker it started. */
const SCOPED_POLL_MS = 20;
/** The run file as it reads now: `undefined` once it is gone. */
const runFileNow = () => {
  try {
    return fs.readFileSync(runFile, 'utf8');
  } catch {
    return undefined;
  }
};
/** The pid `text`, a run file, says its worker published: 0 before any did, or where it cannot be read. */
const publishedPid = (text: string) => {
  try {
    const pid: unknown = (JSON.parse(text) as { pid?: unknown }).pid;
    return typeof pid === 'number' && Number.isInteger(pid) ? pid : 0;
  } catch {
    return 0;
  }
};
/**
 * Names the worker `pid` in the run's `.launched` in this process's place: its pid, start and boot, as `harness/detached/launched.ts`
 * reads them.
 */
const nameLaunched = (pid: number) => {
  const start = processStart(pid);
  const boot = monoNow()?.boot;
  fs.writeFileSync(
    runFile.replace(/\.json$/, '.launched'),
    JSON.stringify({ pid, ...(start ? { start } : {}), ...(boot ? { boot } : {}) }),
  );
};
/**
 * Starts the session's worker behind `scope`, and answers whether this worker is to run nothing: `true` once the run file no longer
 * reads as it was handed (`handed`), and a pid published there is then named in the run's `.launched` (`nameLaunched`); `false` where
 * the process started exited and the run file still reads as handed, the scope refused. A file that changed with no pid on it is the
 * run spawned again under the name, and one gone, the run taken away: neither is this worker's to run.
 */
const startedIn = async (scope: readonly string[]) => {
  const [program, ...args] = scope;
  if (program === undefined) return false;
  const inner = spawn(program, [...args, process.execPath, import.meta.filename, runFile], {
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  let exited = false;
  inner.on('exit', () => (exited = true));
  inner.on('error', () => (exited = true));
  inner.unref();
  for (;;) {
    const was = exited;
    const now = runFileNow();
    if (now !== handed) {
      const pid = now === undefined ? 0 : publishedPid(now);
      if (pid > 0) nameLaunched(pid);
      return true;
    }
    if (was) return false;
    await new Promise((resolve) => setTimeout(resolve, SCOPED_POLL_MS));
  }
};
if (scopeBy !== undefined && (await startedIn(scopeBy))) process.exit(0);
/** Run bare though handed a scope (`--scope-by`): the scope was refused, so it records why, and no folder. */
const unscoped = scopeBy !== undefined;

let status = {
  ...plan,
  state: 'working' as string,
  pid: process.pid,
  startedAt: new Date().toISOString(),
  heartbeatAt: new Date().toISOString(),
  beat: monoNow(),
  nativeId: undefined as string | undefined,
  startRefused: undefined as { line: number; field: string; found: string } | undefined,
  startError: undefined as string | undefined,
  exitCode: undefined as number | undefined,
  terminationMessage: undefined as string | undefined,
  memory: undefined as CgroupMemory | undefined,
  /** A harness started here has closed nothing yet, whatever the one before it did. */
  inputClosed: undefined as true | undefined,
  /** The harness this worker started, once it has: none yet, whatever the one before it was. */
  harness: undefined as { pid: number; start?: string } | undefined,
};
/** Why a run with no limit runs bare: its scope's program refused, in the words it wrote to the run's log just before. */
const UNSCOPED =
  "its scope could not be made (the scope program's words are in the run's log), so it runs with no scope: what it leaves is ended with its harness's process group alone. Check that `systemctl --user` answers where the engine runs.";
/**
 * How long a harness told to stop has to end on SIGTERM before what is left of its group is killed: the plan's, which the spawn
 * writes, or the shipped bound for a run file written before plans carried it.
 */
const STOP_GRACE_MS = plan.stopGraceMs ?? WORKER_STOP_GRACE_MS;
/** How often the run file is rewritten when nothing else moves it: the heartbeat, the plan's or the shipped one. */
const BEAT_MS = plan.beatMs ?? WORKER_BEAT_MS;
let spawned = false;
let gone = false;
let stopping = false;
/** When the harness was first told to stop, on `performance.now()`'s clock: what is left is killed `STOP_GRACE_MS` after. */
let stoppedAt: number | undefined;
/**
 * Writes `patch` on the run file, with a fresh heartbeat; nothing once the run file has gone. In this order:
 *
 * 1. The status is written to a temp file, so a reader never sees half a JSON object.
 * 2. The run file is looked for, just before the rename and after the write: renamed into place, a write would make again the
 *    file that was taken away, and a look made before the write would leave the whole write's time for a removal to be undone.
 *    Found gone, the temp file is removed too.
 * 3. The temp file is renamed over the run file. A removal between the look and the rename, one syscall apart, is still undone:
 *    Node has no rename that replaces only a file that is there (`docs/open-issues.md` #32).
 *
 * A run file found gone, or a directory gone with it (the store removed, `ENOENT`), is `vanished`.
 */
const write = (patch: Partial<typeof status> = {}) => {
  if (gone) return;
  status = { ...status, ...patch, heartbeatAt: new Date().toISOString(), beat: monoNow() };
  const tmp = `${runFile}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(status));
    if (!fs.existsSync(runFile)) {
      fs.rmSync(tmp, { force: true });
      return vanished();
    }
    fs.renameSync(tmp, runFile);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return vanished();
    throw e;
  }
};
/**
 * The run file is gone: the session was taken away. Before the harness is started, nothing is; after, it is stopped. Every
 * write after the first is heard on the event loop, once this start has run to its end, so `beat`, `inbox` and `child`
 * below are set by then.
 */
const vanished = () => {
  gone = true;
  if (!spawned) process.exit(0);
  clearInterval(beat);
  clearInterval(inbox);
  stop();
};
/**
 * Sends `signal` to the harness's process group, and whether it could: not for a group that has ended, nor for a harness that never
 * started, which has no pid and so no group.
 */
const signalGroup = (signal: NodeJS.Signals | 0) => {
  if (child.pid === undefined) return false;
  try {
    process.kill(-child.pid, signal);
    return true;
  } catch {
    return false;
  }
};
/** Sends SIGTERM to the harness's process group, or to the harness alone when the group cannot be signalled. */
const killGroup = () => {
  if (!signalGroup('SIGTERM')) child.kill('SIGTERM');
};
/** Kills what is left of the harness's process group; a group that has ended on SIGTERM is nothing to kill. */
const killLeft = () => {
  signalGroup('SIGKILL');
};
/** Whether anything is left in the harness's process group — the harness itself, or what it started. */
const groupAlive = () => signalGroup(0);
/**
 * Asks the harness's group to end, and gives it `STOP_GRACE_MS` from the first time it was asked; then kills what is left, for
 * a harness that ignores SIGTERM itself, whose exit `leave` would otherwise wait on.
 */
const stop = () => {
  stopping = true;
  killGroup();
  if (stoppedAt !== undefined) return;
  stoppedAt = performance.now();
  setTimeout(killLeft, STOP_GRACE_MS).unref();
};
/**
 * Exits. A worker told to stop first sees its harness's whole group ended: the harness can die on SIGTERM and leave a
 * child that ignores it holding its output, and the drain gives up on that at `DRAIN_MS`. So it waits for the group to
 * empty until `STOP_GRACE_MS` after the stop, and kills what is left.
 */
const leave = async (code: number) => {
  if (stoppedAt !== undefined) {
    while (groupAlive() && performance.now() < stoppedAt + STOP_GRACE_MS) await new Promise((r) => setTimeout(r, 50));
    killLeft();
  }
  process.exit(code);
};
/** Tells the engine the run has ended, once its last state is written: nothing for a run taken away, or one that names no socket. */
const tell = async () => {
  if (!gone && plan.wake !== undefined && plan.name !== undefined) await sendWake(plan.wake, plan.name);
};
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, stop);
/** The scope this worker was started in, read in its first write, before it starts anything: absent where it was started in none. */
const scope = plan.scoped && !plan.pid && !unscoped ? cgroupNow('self') : undefined;
write(unscoped ? { unscoped: UNSCOPED } : scope === undefined ? {} : { cgroup: scope });
if (!plan.pid && plan.stopFile && fs.existsSync(plan.stopFile)) {
  write({ state: 'stopped', exitCode: -1 });
  await tell();
  process.exit(0);
}

/**
 * How the harness is given its messages on its stdin, when its spec reads them there; absent, it has no stdin. In this order:
 *
 * 1. The brief's line is written first.
 * 2. Every `INBOX_MS`, each whole line appended to the inbox past `inputAt` is written on, once `inputAt` says it has been; a
 *    line still being appended waits, and no inbox yet is nothing said. The inbox is cut into lines by bytes: a newline byte
 *    is never part of another character in UTF-8.
 * 3. The harness's stdout is read a whole line at a time (`readers`), each parsed as JSON for `closesOn` — its own `key` holding
 *    `value` — and never matched at its start. At the first such line `inputClosed` goes on the run file, so a word said from then on is
 *    refused rather than appended for nobody, and then stdin is ended: a harness that reads its stdin for more, as a job
 *    reading `--input-format stream-json` does, exits only once it ends.
 *
 * A write that fails because the harness has exited or closed its stdin (EPIPE) is heard and dropped: it must not take down
 * the one process that says how the run ended.
 */
const input = plan.input;
/** How much more the OOM killer weighs the harness's processes than the worker's in a limited scope: half the limit's worth. */
const HARNESS_OOM_SCORE_ADJ = 500;
/**
 * The harness, in a process group of its own (`detached`): not to outlive anything, but so a stop takes its children with it.
 * A harness that shells out, as Codex does, otherwise leaves orphans, and an orphaned build holds the worktree the next
 * attempt wants.
 */
const child = spawn(plan.cmd, plan.args, {
  cwd: plan.cwd,
  env: { ...process.env, ...plan.env },
  stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
  detached: true,
});
spawned = true;
/**
 * Under a memory limit, makes the harness and every child it starts (each inherits it) the ones the kernel's OOM killer ends first in
 * the scope, never this worker, the one process that writes the end: the killer picks the largest by its score, and a worker that has
 * only started its harness can outweigh a child that has only started to run away. Raising a process's score needs no privilege.
 */
const weighHarness = (pid: number | undefined) => {
  if (plan.memoryLimit === undefined || pid === undefined) return;
  try {
    fs.writeFileSync(`/proc/${pid}/oom_score_adj`, String(HARNESS_OOM_SCORE_ADJ));
  } catch {}
};
weighHarness(child.pid);
/** The harness's stdout and stderr, piped as the spawn above asks: Node gives both for a piped stream, started or not. */
const { stdout, stderr } = child;
if (stdout === null || stderr === null) throw new Error('ae-worker: the harness was spawned with stdout and stderr piped, and has none');
/**
 * What writes the output kept at `file`: in parts within `bounds` where the plan keeps it so, else whole, on from what is there (`a`) or
 * anew (`w`). Its error — output that arrives after it is closed, from a child still holding a pipe — is heard and dropped: it must not
 * crash the one process that says how the run ended.
 */
const writerOf = (file: string, bounds: OutputPartBounds | undefined, flags: 'a' | 'w') => {
  if (bounds !== undefined) return keptWriter(file, bounds);
  const stream = fs.createWriteStream(file, { flags });
  stream.on('error', () => {});
  return {
    write: (chunk: Buffer | string) => {
      if (!stream.writableEnded) stream.write(chunk);
    },
    end: (done: () => void) => void stream.end(done),
  };
};
/** The run's log, which takes the harness's stdout and stderr. */
const log = writerOf(plan.logFile, plan.keep?.log, 'a');
/** What writes each stream apart, for a plan with `streams`. */
const apart = plan.streams && {
  stdout: writerOf(plan.streams.stdout, plan.keep?.stream, 'w'),
  stderr: writerOf(plan.streams.stderr, plan.keep?.stream, 'w'),
};
/** The bytes each stream wrote to the log in turn, masked, for a plan with `once`. */
const counted = plan.once && turnsCounted();
/** How much of the end of the harness's stderr is kept in memory, in bytes, for the line `startErrorNow` takes from it. */
const SAID_LAST_BYTES = 4_096;
let saidLast = Buffer.alloc(0);
/**
 * What keeps a stream's output, masked, wherever it is kept: the log, the stream's own file, the count of its turns, and of stderr the end
 * a failed start is told by. `end` keeps what the mask held back, once no more of the stream is to be kept.
 */
const keeperOf = (stream: 'stdout' | 'stderr') => {
  const mask = byteMask(masks);
  const keep = (bytes: Buffer) => {
    if (bytes.length === 0) return;
    log.write(bytes);
    apart?.[stream].write(bytes);
    if (counted) counted.add(stream, bytes.length);
    if (stream === 'stderr' && start && status.nativeId === undefined)
      saidLast = Buffer.concat([saidLast, bytes]).subarray(-SAID_LAST_BYTES);
  };
  return { write: (chunk: Buffer) => keep(mask.write(chunk)), end: () => keep(mask.end()) };
};
const keepers = { stdout: keeperOf('stdout'), stderr: keeperOf('stderr') };
/** Keeps what each stream's mask held back, ends the log and each stream's file, and calls `done` once every one of them is on disk. */
const endFiles = (done: () => void) => {
  keepers.stdout.end();
  keepers.stderr.end();
  const files = [log, ...Object.values(apart ?? {})];
  let left = files.length;
  for (const file of files) file.end(() => --left === 0 && done());
};

/**
 * What reads the harness's stdout a whole line at a time: each is handed every line in order, as text, with its number from 1, and
 * answers whether it reads on. Lines are cut on the newline byte, which is never part of another character in UTF-8, so the edge of a
 * chunk splits neither a line nor a character; the last line, when no newline follows it, is handed at the stream's end, which comes
 * before the drain that writes the run's end. Registered before the log is written, so what a line says is on the run file before the
 * line is in the log.
 */
let readers: Array<(line: string, at: number) => boolean> = [];
let held: Buffer[] = [];
let lineAt = 0;
const hand = (bytes: Buffer) => {
  const line = bytes.toString('utf8');
  lineAt++;
  readers = readers.filter((read) => read(line, lineAt));
};
stdout.on('data', (chunk: Buffer) => {
  if (!readers.length) return;
  let from = 0;
  for (let nl = chunk.indexOf(0x0a); nl !== -1; nl = chunk.indexOf(0x0a, from)) {
    hand(Buffer.concat([...held, chunk.subarray(from, nl)]));
    held = [];
    from = nl + 1;
  }
  if (from < chunk.length) held.push(chunk.subarray(from));
});
stdout.on('end', () => {
  if (held.length && readers.length) hand(Buffer.concat(held));
  held = [];
});
/** The JSON object `line` holds, or `undefined` for a line that holds none. */
const objectIn = (line: string) => {
  try {
    const o = JSON.parse(line) as unknown;
    return typeof o === 'object' && o !== null && !Array.isArray(o) ? (o as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};
/** What an id of a harness's own is: hex and dashes, 16 or more, the whole of the field. */
const ID = /^[0-9a-f-]{16,}$/;
const start = plan.start;
if (start) {
  readers.push((line, at) => {
    const o = objectIn(line);
    if (!o || !Object.entries(start.event).every(([k, v]) => Object.hasOwn(o, k) && o[k] === v)) return true;
    const id = Object.hasOwn(o, start.id) ? o[start.id] : undefined;
    if (typeof id === 'string' && ID.test(id)) write({ nativeId: id });
    else {
      const found = Object.hasOwn(o, start.id) ? maskedText(masks, JSON.stringify(id)).slice(0, 200) : 'nothing';
      write({ startRefused: { line: at, field: start.id, found } });
    }
    return false;
  });
}
stdout.on('data', keepers.stdout.write);
stderr.on('data', keepers.stderr.write);
/** Keeps the output once, its files closed, for a plan with `once`; a failure is none, the files left as they are. */
const keepOutputOnce = () => {
  if (!counted || !plan.streams || gone) return;
  try {
    keepCounted({ log: plan.logFile, ...plan.streams, order: plan.logFile.replace(/\.log$/, '.order') }, counted.turns);
  } catch {}
};

/** The most characters of a start's error a run file keeps: a path and the words around it. */
const START_ERROR_CHARS = 600;
/** Why a harness that says when it starts never did: the last line it wrote on stderr; undefined once it started, or where it said none. */
const startErrorNow = () => {
  if (!start || status.nativeId !== undefined || status.startRefused !== undefined) return undefined;
  const line = saidLast.toString('utf8').trim().split('\n').at(-1)?.trim();
  return line ? quote(line, START_ERROR_CHARS) : undefined;
};

/**
 * What this worker's cgroup says of its memory now, for a plan under a limit, the last read kept where this one finds nothing, and the
 * most it was read to hold in use the largest of the reads (`memoryKept`).
 */
const memoryNow = () => (plan.memoryLimit === undefined ? {} : { memory: memoryKept(status.memory, cgroupMemoryOf('self')) });

const beat = setInterval(() => write(memoryNow()), BEAT_MS);
beat.unref?.();

/** How often the inbox is looked at for words: the most a word waits before it is written on. */
const INBOX_MS = 500;
let inbox: NodeJS.Timeout | undefined;
if (input) {
  const stdin = child.stdin;
  if (stdin === null) throw new Error('ae-worker: the harness was spawned with its stdin piped for its input, and has none');
  stdin.on('error', () => {});
  stdin.write(`${input.first}\n`);
  let at = plan.inputAt ?? input.from;
  const take = () => {
    let fd: number;
    try {
      fd = fs.openSync(input.inbox, 'r');
    } catch {
      return;
    }
    try {
      const base = at;
      const size = fs.fstatSync(fd).size;
      if (size <= base) return;
      const buf = Buffer.alloc(size - base);
      const n = fs.readSync(fd, buf, 0, buf.length, base);
      let start = 0;
      for (let nl = buf.indexOf(0x0a); nl !== -1 && nl < n; nl = buf.indexOf(0x0a, start)) {
        if (stdin.writableEnded) return;
        const line = buf.subarray(start, nl).toString('utf8');
        start = nl + 1;
        at = base + start;
        write({ inputAt: at });
        if (line.trim()) stdin.write(`${line}\n`);
      }
    } finally {
      fs.closeSync(fd);
    }
  };
  inbox = setInterval(take, INBOX_MS);
  inbox.unref?.();

  const { key, value } = input.closesOn;
  readers.push((line) => {
    if (stdin.writableEnded) return false;
    const o = objectIn(line);
    if (!o || !Object.hasOwn(o, key) || o[key] !== value) return true;
    clearInterval(inbox);
    write({ inputClosed: true });
    stdin.end();
    return false;
  });
}

if (child.pid !== undefined) {
  const harnessStart = processStart(child.pid);
  write({ harness: { pid: child.pid, ...(harnessStart ? { start: harnessStart } : {}) } });
}

/**
 * How long, after the harness exits, its output may still be arriving. `exit` can come before its
 * pipes have drained, and a spec reads the final answer from that output — so the end is written
 * only once both pipes have closed and the log is on disk. Bounded, because a child the harness left
 * behind can hold a pipe open for as long as it likes. Whether the run was stopped is read as the harness exits, never once the pipes
 * have drained: a stop that lands while they drain cut nothing, and a harness that ended on its own keeps its end.
 */
const DRAIN_MS = 2_000;
const closed = (s: NodeJS.ReadableStream & { closed?: boolean }) =>
  new Promise<void>((resolve) => {
    if (s.closed) resolve();
    else s.once('close', () => resolve());
  });

/** The run's termination message, masked: its end left out where the cap cut it and it may begin a value. */
const terminationNow = () => {
  const said = plan.terminationMessagePath === undefined ? undefined : terminationMessageAt(plan.terminationMessagePath);
  return said === undefined ? undefined : maskedText(masks, said, Buffer.byteLength(said) >= TERMINATION_MESSAGE_BYTES);
};
/**
 * Masks the closing statement the harness wrote itself, before the run's end is written, so no reader meets a value there. One that is no
 * file of the run's own, or cannot be read, no reader takes either.
 */
const answerMasked = () => {
  if (plan.answerFile === undefined || masks.length === 0 || gone) return;
  try {
    const text = ownBytesOf(plan.answerFile)?.toString('utf8');
    const masked = text === undefined ? undefined : maskedText(masks, text);
    if (masked !== undefined && masked !== text) replaceFile(plan.answerFile, masked);
  } catch {}
};

child.on('exit', (code) => {
  clearInterval(beat);
  clearInterval(inbox);
  const stopped = stopping;
  const drained = Promise.all([closed(stdout), closed(stderr)]);
  const bound = new Promise<void>((resolve) => setTimeout(resolve, DRAIN_MS).unref());
  void Promise.race([drained, bound]).then(() =>
    endFiles(() => {
      keepOutputOnce();
      answerMasked();
      write({
        state: stopped ? 'stopped' : code === 0 ? 'done' : 'failed',
        exitCode: stopped ? -1 : (code ?? -1),
        terminationMessage: terminationNow(),
        startError: stopped || code === 0 ? undefined : startErrorNow(),
        ...memoryNow(),
      });
      void tell().then(() => setTimeout(() => void leave(0), 50));
    }),
  );
});

child.on('error', (e) => {
  clearInterval(beat);
  clearInterval(inbox);
  write({ state: 'failed', exitCode: -1, startError: quote(maskedText(masks, e.message), START_ERROR_CHARS) });
  log.write(maskedText(masks, `\n[worker] spawn failed: ${String(e)}\n`));
  endFiles(() => {});
  void tell().then(() => setTimeout(() => process.exit(1), 50));
});
