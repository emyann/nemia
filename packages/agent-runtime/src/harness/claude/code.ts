/**
 * Claude Code as the engine runs it: every session on the Agent SDK. A task is a job, and a long-lived session
 * (`restartPolicy: 'Always'`) is held attached.
 *
 * A job is one session on the Agent SDK, in a process of its own (`bin/ae-claude-job.ts`), detached by the engine's worker
 * (`harness/detached/detached.ts`), whether or not a process holds this runtime's sessions: it runs its brief to completion and exits,
 * so its end is its exit and its result — no registry to read, no quiet rule, a spend cap it keeps — and it lives through a restart of
 * the engine, on the release it started on. Only a long-lived session runs attached (`attachedLongLived`). Nobody is there to ask
 * (`permissionPrompts: 'none'`); a call it may not make is denied and the session carries on, and the result says what was denied. It
 * reads its brief on its stdin, and words a person says while it works after it, until its result.
 *
 * A long-lived session runs attached, in the process that holds the sessions (a daemon), and nowhere else: with no holder its spawn
 * is refused, `unstartable`, in words naming the holder to start (`LONG_LIVED_UNHELD`).
 *
 * Either is bridged to claude.ai where its task asks (`claude.remoteControl`), on its first message (`session-bridge.ts`): a held
 * session's bridge is on its run file, a job's on the bridge file its own process writes in its run's own folder (`HarnessIO.bridgeFile`),
 * which this runner reads into the job's sighting on every look.
 *
 * A job is held by the store's sessions' drain (`job-hold.ts`): its own process holds its next main-thread call at its hook while the drain
 * stands, and parks past the drain's grace or its bound, saying so on the hold file it writes in its run's own folder
 * (`HarnessIO.holdFile`), which this runner reads into the job's sighting on every look (`withHoldFiles`): the call it is in, the call it
 * holds back, and its end under the drain (`parked`), which the engine continues as a new attempt once the drain is lifted.
 *
 * A job's own options are the attached road's, fact for fact (`attachedOptions`), built in its process from the spawn request the
 * runner wrote for it: one translation of a task into a Claude Code session, whether a daemon holds it or nothing does. It runs with
 * background tasks off (`CLAUDE_JOB_ENV`, laid on its session's own environment by `attachedOptions`).
 */
import { Effect, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { claudeFolderOf, claudeReads, claudeTempEnv } from './folder.ts';
import { claudeHandedOn, claudeRuntimeFolder } from './handed.ts';
import { setsFolderVariable } from '../args.ts';
import { resumeGoneWords } from '../records.ts';
import { claudeFolderReady, claudeTakenBack, leftRecordOf, recordsTaken } from './taken.ts';
import { attachedRecordOf, everyRun, filesOf, foldersOfRun, isOpen, readRun } from './attached-file.ts';
import { fileURLToPath } from 'node:url';
import type { Sighting } from '../../core/index.ts';
import { claudeModels } from './models.ts';
import { claudeQuota } from './quota.ts';
import { claudeHeardFile, heardCopied } from './heard.ts';
import type { Observation, RunnerOps, SpawnRequest } from '../seam.ts';
import {
  detachedFind,
  detachedOps,
  endedRun,
  endedRunsOf,
  leaseGone,
  writtenBy,
  type HarnessIO,
  type HarnessSpec,
  type StartEvent,
} from '../detached/detached.ts';
import { readJobHold, type JobHold } from './job-hold.ts';
import { sessionDrainFile, sessionDrainFolder, sessionDrainOf } from '../../core/engine/drain.ts';
import { claudeTranscriptEvents, claudeTranscriptFile, claudeRecords, claudeTranscriptSpent } from './transcript.ts';
import { CLAUDE_CONTEXT_TOKENS, CLAUDE_DECLARATION, bridgeAsked, claudeRefuses } from './vocabulary.ts';
import { claudePartials, claudeStreamKept, claudeStreamOutput } from '../detached/output.ts';
import { ownBytesOf } from '../../core/own-bytes.ts';
import { programIn } from '../harness-bin.ts';
import { refusedOsError, RunnerError } from '../error.ts';
import { forgetFiles } from '../forget.ts';
import { BridgeFactsSchema, bridgeOf } from './session-bridge.ts';
import type { Attached } from './attached.ts';
import type { Backend } from '../backend.ts';
import { claudeSignedOutRefusal } from './sign-in.ts';

/** What Claude Code's runner is built from (`claudeCodeOps`). */
export type ClaudeOptions = {
  /**
   * Where the runner keeps its jobs' run files and the folders their processes write. Required, and with no default: a runner
   * made with no root writes into the person's own `~/.agent-engine`.
   */
  root: string;
  /**
   * The Claude Code a job's session runs (`EngineOptions.claudeExecutable`, `pathToClaudeCodeExecutable`), handed to the job's
   * process as `AE_CLAUDE_EXECUTABLE` (`claudeJobSpec`). Absent: the SDK's own.
   */
  claudeExecutable?: string;
  /**
   * The folder a Claude Code is looked for in at each spawn where none is named here or by the engine's `AE_CLAUDE_EXECUTABLE`
   * (`EngineOptions.harnessBin`): `<harnessBin>/claude`, handed to the job's process as `AE_CLAUDE_EXECUTABLE` where it exists.
   */
  harnessBin?: string;
  /** How long a job is held under the sessions' drain before it parks, in milliseconds: a test's shortening. Absent: `JOB_HOLD_MS`. */
  holdMs?: number;
  /** How often a job's own process reads the sessions' drain, in milliseconds: a test's shortening. Absent: `JOB_HOLD_POLL_MS`. */
  holdPollMs?: number;
  /** How long `claude auth status` is given before a job's spawn, in milliseconds: a test's shortening. Absent: `CLAUDE_SIGN_IN_MS`. */
  signInMs?: number;
  /** Where a job runs (`hostBackend`), chosen by the engine. Absent: the host's. */
  backend?: Backend;
};

/** What a job's process is handed to be held by the sessions' drain: the store whose drain it reads, and the bounds a test shortens. */
type JobHoldOptions = { root: string; holdMs?: number; holdPollMs?: number };

export { CLAUDE_JOB_ENV } from './job-env.ts';

/**
 * How a job's stream starts: its first line, `system`/`init`, and its `session_id`.
 * Exported only for the tests that import it.
 */
export const CLAUDE_INIT_START: StartEvent = { event: { type: 'system', subtype: 'init' }, id: 'session_id' };

/** The file a job's process writes its bridge on, in its run's own folder (`HarnessSpec.prepare`). */
const BRIDGE_FILE = 'bridge';

/** The file a job's process writes its hold on, in its run's own folder. */
const HOLD_FILE = 'hold';

/** The file a job's process keeps what it hears of the plan on, in its run's own folder. */
const HEARD_FILE = 'heard';

/**
 * What a job is given of the machine before it runs, so that `command` stays a function of what it is given: where the task asks for a
 * bridge (`bridgeAsked`), the file its process writes the bridge's facts on (`bridgeFile`), in its
 * run's own folder, which the runner makes anew at each spawn. Where it is handed the store a
 * job is held by (`hold`), the job's hold file there (`holdFile`), the store's sessions' drain
 * (`drainFile`), whose folder is made here, and the bounds a test shortened (`holdMs`, `holdPollMs`), each only where given.
 *
 * First, the config folder the session runs under is made ready (`claudeFolderReady`), on the host, where the folder it is made from is
 * there to read. Then, before the rest, the Claude Code the session would run (`executable`) is asked whether this machine is signed in,
 * within `signInMs` (`claudeSignedOutRefusal`): signed out, or with no answer, the spawn is refused, before anything runs. Where neither
 * `executable` nor the engine's `AE_CLAUDE_EXECUTABLE` names one, `<harnessBin>/claude`, where it exists at this spawn, is the job's
 * (`io.program`).
 */
const claudePrepare = (
  r: SpawnRequest,
  own?: (file: string) => string,
  hold?: JobHoldOptions,
  executable?: string,
  signInMs?: number,
  harnessBin?: string,
) => {
  claudeFolderReady(r);
  const signedOut = claudeSignedOutRefusal(r, executable, signInMs, harnessBin);
  if (signedOut) throw new Error(signedOut);
  const program = executable || process.env.AE_CLAUDE_EXECUTABLE ? undefined : programIn(harnessBin, 'claude');
  const io: Partial<HarnessIO> = {
    ...(program ? { program } : {}),
    ...(own ? holdIo(own, hold) : {}),
  };
  return bridgeAsked(r) && own !== undefined ? { ...io, bridgeFile: own(BRIDGE_FILE) } : io;
};

/**
 * The hold a job's process is handed (`claudePrepare`): none without a store; with one, its hold file and the file it keeps
 * the newest event it hears of the plan on, both in its run's own folder, and the sessions' drain. The drain's folder is made, so it is
 * there for a wall to give where no pause was ever put, and a pause put later is seen in it.
 */
const holdIo = (own: (file: string) => string, hold?: JobHoldOptions) => {
  if (hold === undefined) return {};
  fs.mkdirSync(sessionDrainFolder(hold.root), { recursive: true });
  return {
    holdFile: own(HOLD_FILE),
    heardFile: own(HEARD_FILE),
    drainFile: sessionDrainFile(hold.root),
    ...(hold.holdMs !== undefined ? { holdMs: hold.holdMs } : {}),
    ...(hold.holdPollMs !== undefined ? { holdPollMs: hold.holdPollMs } : {}),
  };
};

/**
 * The process one Claude Code job's session runs in, `bin/ae-claude-job.ts`, found from this file's own folder as `WORKER` is.
 * Exported only for the tests that import it.
 */
export const CLAUDE_JOB_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'bin', 'ae-claude-job.ts');

/**
 * A task run as a job: one session on the Agent SDK, run by a process of ours (`CLAUDE_JOB_BIN`) that the worker detaches as it
 * detaches any harness. The bin reads the spawn request the runner wrote for it (`needsRequest`), builds the session's options
 * with `attachedOptions` — the same translation a held session is given, fact for fact — and prints each of the SDK's messages as
 * one JSON line, the stream every reader of a job reads, and every run already stored. Nothing on this road builds a Claude Code
 * command line.
 *
 * The stream's first line names the session, so its id is known while it runs and its transcript can be read then; each call it
 * was denied is a line as it happens, so a job killed before its result still says what it was denied (`claudeStreamOutput`).
 * Nobody is there to ask, so the bin runs the session `permissionPrompts: 'none'` (`sdk.d.ts:2395`): a call that would ask is
 * denied at once, never waited on, and no decision of the bin's can be left in flight when it dies.
 *
 * Its input is a stream too: the brief is the first user message on its stdin, and each word said to it while it works is
 * another, which it takes into the turn it is working. The bin reads its stdin until it ends, so the worker ends it at the job's
 * first result, and the session ends with it.
 *
 * - `command`: this runtime's node running the bin, the request file its one argument. `AE_CLAUDE_EXECUTABLE` where the engine
 *   names a Claude Code (`claudeJobSpec`'s `executable`) or its `prepare` found one in `harnessBin` (`io.program`), and nothing
 *   else: the session's own environment — the task's `env`, `CLAUDE_JOB_ENV` and its telemetry — is laid by `attachedOptions` on
 *   `Options.env` inside the bin, and leaving it here would stamp the engine's own child with the session's telemetry.
 * - `tempEnv`: the wall's temp folder named to Claude Code for its own temp files (`claudeTempEnv`), on the bin's environment, which
 *   `attachedOptions` lays the session's from.
 * - `needsRequest`: the bin is handed the spawn request whole, which no argv could carry.
 * - `input.line`: a user message; the session is the job's own, so it names none.
 * - `input.closesOn`: its result, the line after which the bin reads nothing more; a producer prints its `type` far
 *   down the line, so it is parsed, never matched at the line's start.
 * - `resumeCostCarried`: a resumed Claude Code prints its parent's cost and API time on in its own.
 * - `streams` and `partials`: the bin prints the SDK's `stream_event` messages — each text block in pieces as it is written
 *   (`includePartialMessages`) — read from the stdout the worker keeps whole, so the job is followed live (`follow`,
 *   `claudePartials`).
 * - `keepOutput`: once the job has ended, its capture keeps only what the readers read (`claudeStreamKept`); the conversation is
 *   Claude Code's own transcript's (`transcript`).
 * - `prepare`: first, whether this machine's Claude Code is signed in (`claude auth status`, bounded by `signInMs`, `CLAUDE_SIGN_IN_MS`
 *   unless a test shortens it): signed out, or with no answer in time, the spawn is refused and the attempt ends `unstartable`, in words
 *   naming how to sign in. It sees a credential's presence, never its validity: an expired or revoked token passes, and fails at the
 *   session's first request. Then, for the bridge file it names where the task asks for one, and the hold file and the sessions'
 *   drain where it is handed a store to be held by (`hold`, `claudePrepare`). The task's servers ride `Options.mcpServers` inside the
 *   bin, and a job writes no MCP config file.
 * - `refuses`: what Claude Code cannot be asked for (`claudeRefuses`); a bridge it opens itself.
 * Exported only for the tests that import it.
 * @param executable The Claude Code the job's session runs, handed to its process as `AE_CLAUDE_EXECUTABLE`; absent, the one `prepare`
 *   finds in `harnessBin`, else the SDK's own.
 * @param hold The store whose sessions' drain holds the job, and the bounds a test shortens; absent, the job is held by none.
 * @param signInMs How long the sign-in check is given before the spawn, in ms; absent, `CLAUDE_SIGN_IN_MS`.
 * @param harnessBin The folder a Claude Code is looked for in at each spawn where `executable` names none.
 */
export const claudeJobSpec = (executable?: string, hold?: JobHoldOptions, signInMs?: number, harnessBin?: string) =>
  ({
    name: 'claude',
    reads: claudeReads,
    tempEnv: claudeTempEnv,
    command: (_r, io) => {
      const requestFile = io?.requestFile;
      if (requestFile === undefined)
        throw new Error('a Claude Code job starts on its spawn request file, and none was given: its runner writes one for `needsRequest`');
      const named = executable || io?.program;
      return {
        cmd: process.execPath,
        args: [CLAUDE_JOB_BIN, requestFile],
        ...(named ? { env: { AE_CLAUDE_EXECUTABLE: named } } : {}),
      };
    },
    needsRequest: true,
    input: {
      line: (text) => JSON.stringify({ type: 'user', message: { role: 'user', content: text } }),
      closesOn: { key: 'type', value: 'result' },
    },
    readOutput: claudeStreamOutput,
    keepOutput: claudeStreamKept,
    start: CLAUDE_INIT_START,
    transcript: {
      file: claudeTranscriptFile,
      events: claudeTranscriptEvents,
      records: {
        ...claudeRecords,
        ours: claudeRuntimeFolder,
        ...(hold ? { heldFolder: (name: string) => foldersOfRun(readRun(filesOf(hold.root, name).run)).sessionFolder } : {}),
      },
      spent: claudeTranscriptSpent,
    },
    streams: true,
    partials: claudePartials,
    prepare: (r, own) => claudePrepare(r, own, hold, executable, signInMs, harnessBin),
    refuses: claudeRefuses,
    bridgeAsked,
    can: CLAUDE_DECLARATION.can,
    contextTokens: CLAUDE_CONTEXT_TOKENS,
    resumeCostCarried: true,
  }) satisfies HarnessSpec as HarnessSpec;

/**
 * A job's spec as the engine runs it with the Claude Code on the PATH: `claudeJobSpec()`, named for the readers that take a spec.
 * Exported only for the tests that import it.
 */
export const claudeJob: HarnessSpec = claudeJobSpec();

/**
 * Why a long-lived Claude Code spawn is refused where no process holds this runtime's sessions: such a session runs attached, in the
 * holder, and nowhere else. A `RunnerError` with `refused`, so the attempt ends `unstartable` in these words and is not restarted.
 */
const LONG_LIVED_UNHELD = (name: string) =>
  `\`${name}\` is a long-lived Claude Code session (\`restartPolicy: 'Always'\`), which runs attached in the process that holds this runtime's sessions, and no process holds them now: start the daemon that holds them, then file the task again — or leave \`restartPolicy\` off to run it as a job.`;

/**
 * The bridge the process of the job under `name` wrote (`HarnessIO.bridgeFile`, `writtenBy`), decoded (`BridgeFactsSchema`): nothing where
 * there is no file, and why where one is there that does not read — never read as no bridge.
 */
const bridgeFileOf = (root: string, name: string) => {
  const file = writtenBy(claudeJob, root, name, BRIDGE_FILE);
  let text: string | undefined;
  try {
    text = file === undefined ? undefined : ownBytesOf(file)?.toString('utf8');
  } catch {
    return undefined;
  }
  if (text === undefined) return undefined;
  try {
    return Schema.decodeUnknownSync(Schema.fromJsonString(BridgeFactsSchema))(text);
  } catch (e) {
    return {
      why: `the bridge file ${file} is not one this runtime reads (${e instanceof Error ? e.message : String(e)}): run the job under a runtime that wrote it, or file it again.`,
    };
  }
};

/** A job's sightings, each with the bridge its process wrote, where it wrote one (`bridgeFileOf`). */
const bridgedJobs = (root: string, seen: ReadonlyMap<string, Sighting>) =>
  new Map([...seen].map(([name, s]) => [name, { ...s, ...bridgeOf(bridgeFileOf(root, name)) }]));

/** The jobs' runner `job`, its looks reading each job's bridge file into its sighting (`bridgedJobs`). */
const withBridgeFiles = (job: RunnerOps, root: string) =>
  ({
    ...job,
    observe: job.observe.pipe(Effect.map((seen) => bridgedJobs(root, seen))),
    observeFor: (expected) => verbOf(job, 'observeFor')(expected).pipe(Effect.map((o) => ({ ...o, seen: bridgedJobs(root, o.seen) }))),
  }) satisfies RunnerOps as RunnerOps;

/**
 * A job's sighting `s` with what its process wrote on its hold file (`hold`), as the job's own word on what it was doing:
 *
 * - while it works, the call it is in (`calling`) and the call it holds back at its hook (`heldBack`);
 * - once it ended parked, `parked` with the call it cut, read `failed`, so a parked end the engine does not continue settles failed;
 * - once its worker is gone with no end written (`lost`, a stale lease) and its session is known (`nativeId`), `parked` with the call
 *   it was last in, only where it was held or draining — its hold file says `heldBack`, `draining` or `parked`, or a sessions' drain stands
 *   at this look (`drained`) — and read failed as before otherwise, for the layer above to judge: an ordinary crash is not continued.
 *
 * A job stopped by a person (`canceled`) is read as its worker wrote it.
 */
const heldSighting = (s: Sighting, hold: JobHold | null, lost: () => boolean, drained: () => boolean) => {
  if (s.state === 'working') return workingWith(s, hold) satisfies Sighting;
  if (hold?.parked && s.state !== 'canceled') return { ...s, state: 'failed', parked: callOf(hold.parked.calling) } satisfies Sighting;
  const held = () => hold?.heldBack !== undefined || hold?.draining !== undefined || drained();
  return (s.state === 'failed' && s.nativeId && lost() && held() ? { ...s, parked: callOf(hold?.calling) } : s) satisfies Sighting;
};

/** A working job's sighting `s` with the call its hold file says it is in, and the call it holds back. */
const workingWith = (s: Sighting, hold: JobHold | null) => ({
  ...s,
  ...(hold?.calling && !s.calling ? { calling: hold.calling } : {}),
  ...(hold?.heldBack ? { heldBack: hold.heldBack } : {}),
});

/** What the job of `spec` under `name` wrote on its hold file (`HarnessIO.holdFile`, `writtenBy`); null where it wrote none that reads. */
const holdOf = (spec: HarnessSpec, root: string, name: string) => {
  const file = writtenBy(spec, root, name, HOLD_FILE);
  return file === undefined ? null : readJobHold(file);
};

/** A park's facts with the call it cut, where there was one. */
const callOf = (calling: JobHold['calling']) => (calling ? { calling: { tool: calling.tool, since: calling.since } } : {});

/**
 * A job's sightings, each with what its process wrote on its hold file (`heldSighting`): the sessions' drain read once per
 * look, and only where a job's lease is gone.
 */
const heldJobs = (spec: HarnessSpec, root: string, seen: ReadonlyMap<string, Sighting>) => {
  let drain: boolean | undefined;
  const drained = () => (drain ??= sessionDrainOf(sessionDrainFile(root)) !== null);
  return new Map(
    [...seen].map(([name, s]) => [name, heldSighting(s, holdOf(spec, root, name), () => leaseGone(spec, root, name), drained)]),
  ) satisfies Map<string, Sighting>;
};

/** The jobs' runner `job`, its looks reading each job's hold file into its sighting (`heldJobs`). */
const withHoldFiles = (job: RunnerOps, spec: HarnessSpec, root: string) =>
  ({
    ...job,
    observe: job.observe.pipe(Effect.map((seen) => heldJobs(spec, root, seen))),
    observeFor: (expected) =>
      verbOf(job, 'observeFor')(expected).pipe(Effect.map((o) => ({ ...o, seen: heldJobs(spec, root, o.seen) }) satisfies Observation)),
  }) satisfies RunnerOps as RunnerOps;

/**
 * The jobs' runner `job`, each look of the engine's pass (`observeFor`) copying what the jobs it saw heard of the plan to the store's
 * file, the newest alone (`heardCopied`): a job writes its run's own folder and no other place of the store.
 */
const withHeardFiles = (job: RunnerOps, spec: HarnessSpec, root: string) =>
  ({
    ...job,
    observeFor: (expected) =>
      verbOf(
        job,
        'observeFor',
      )(expected).pipe(
        Effect.tap(({ seen }) =>
          Effect.sync(() =>
            heardCopied(
              claudeHeardFile(root),
              [...seen.keys()].flatMap((name) => writtenBy(spec, root, name, HEARD_FILE) ?? []),
            ),
          ),
        ),
      ),
  }) satisfies RunnerOps as RunnerOps;

/** What the ended job whose run file is `run` left for the host to take back (`leftRecordOf`). */
const jobRecordOf = (run: ReturnType<typeof endedRun>) => run && leftRecordOf(run, run.nativeId, run.resumeFrom);

/**
 * The jobs' runner `job`, its release taking the job's conversation back into the host's folder and removing the job's own
 * (`claudeTakenBack`), once the inner release has: nothing of the job runs any more then. A job still at work, which a release leaves
 * alone, is left whole.
 */
const withRecordsTaken = (job: RunnerOps, spec: HarnessSpec, root: string) =>
  ({
    ...job,
    release: (session, task) =>
      verbOf(job, 'release')(session, task).pipe(
        Effect.tap(() =>
          Effect.suspend(() => claudeTakenBack('release', session.sessionId, jobRecordOf(endedRun(spec, root, session.sessionId)))),
        ),
      ),
  }) satisfies RunnerOps as RunnerOps;

/**
 * The conversation `resumeFrom` copied into the host's folder from each run that ended under it and was not released yet, so a session
 * that resumes it now finds all of it. The run's own folder stays for its release.
 */
const copiedBefore = (spec: HarnessSpec, root: string, resumeFrom: string) => {
  const held = [...everyRun(root).values()].filter((run) => run.sessionId === resumeFrom && !isOpen(run.state));
  const left = [...endedRunsOf(spec, root, resumeFrom).map(jobRecordOf), ...held.map(attachedRecordOf)];
  for (const record of left) if (record !== undefined) recordsTaken(record, true);
};

/**
 * Refuses the spawn `r` where it continues a session no folder of its keeps a transcript of: removed, or never written here. Not asked of
 * a task whose own `env` names its config folder, which this runtime does not look in.
 */
const refuseGone = (r: SpawnRequest) => {
  if (r.resumeFrom === undefined || setsFolderVariable(r.config, 'CLAUDE_CONFIG_DIR')) return;
  const harnessFolder = r.config?.harnessFolder;
  if (claudeTranscriptFile(r.resumeFrom, { sessionFolder: r.sessionFolder, harnessFolder })) return;
  throw new RunnerError({
    verb: 'spawn',
    message: resumeGoneWords('Claude Code', r.resumeFrom, claudeFolderOf(harnessFolder)),
    refused: true,
  });
};

/**
 * Forgetting a session of the runner `ops`: its conversation taken back first, unless `dry`, where no release had; and beside what the
 * jobs' runner removes, the session's temp folder among it, a held session's own folder, once it has ended.
 */
const forgetOf = (ops: RunnerOps, spec: HarnessSpec, root: string) =>
  ((session, { dry }) =>
    Effect.gen(function* () {
      const { run, own } = filesOf(root, session.name);
      const held = readRun(run);
      const ended = held !== undefined && isOpen(held.state) ? undefined : held;
      const left = ended === undefined ? jobRecordOf(endedRun(spec, root, session.name)) : attachedRecordOf(ended);
      if (!dry) yield* claudeTakenBack('forget', session.name, left);
      const gone = yield* verbOf(ops, 'forget')(session, { dry });
      const beside = yield* forgetFiles(spec.name, ended === undefined ? [] : [own], () => [], dry);
      return { ...gone, files: [...gone.files, ...beside.files] };
    })) satisfies NonNullable<RunnerOps['forget']>;

/**
 * The verb `verb` of `ops`, one of the runners this module composes, each of which gives it: a runner without it was composed
 * wrong, and is thrown naming the verb rather than called as absent.
 */
const verbOf = <K extends keyof RunnerOps>(ops: RunnerOps, verb: K) => {
  const given = ops[verb];
  if (given === undefined || given === null)
    throw new Error(`Claude Code's runner was composed of one with no \`${String(verb)}\`: compose it of runners that give it`);
  return given;
};

/**
 * The refusal of a spawn whose copies of Claude Code's sign-ins could not be written under `root`, or the refusal it was given: nothing
 * was started.
 */
const unhanded = (root: string) => (cause: unknown) =>
  cause instanceof RunnerError && cause.refused
    ? cause
    : new RunnerError({
        verb: 'spawn',
        message: `what a walled Claude Code session is started with, the copies of its sign-ins and the conversation it resumes, could not be written under ${root}: ${cause instanceof Error ? cause.message : String(cause)}. Make that path a folder the engine can write, then start it again.`,
        ...(refusedOsError(cause) ? { refused: true } : {}),
      });

/**
 * Claude Code's runner: each task a job (`claudeJobSpec`), on its own process, held by the store's sessions' drain, whether or not this
 * process holds the attached sessions; a long-lived task attached beside them (`withAttached`), refused `unstartable` with no holder
 * (`LONG_LIVED_UNHELD`). Every verb is the jobs' runner's, each look reading a job's bridge file and hold file into its sighting
 * (`withBridgeFiles`, `withHoldFiles`) and the engine's pass copying what it heard to the store (`withHeardFiles`). A spawn the backend
 * walls is first handed copies of the sign-ins it may read (`claudeHandedOn`), a refresh once sent not cut by an interruption, and is
 * refused where they cannot be written. A session that has ended has its conversation taken back at its release (`withRecordsTaken`), or
 * before that at the start of one that resumes it (`copiedBefore`). `quota` asks Claude Code for the plan's usage through the Agent SDK
 * (`claudeQuota`), of the Claude Code its jobs run, a token's answer carrying what the store's sessions last heard (`claudeHeardFile`), and
 * `answer` is the holder's, where this engine holds the sessions.
 * @param options The runner's store root, the Claude Code it runs, and the bounds and scope parent its jobs are given.
 * @param attached The attached sessions this process holds; absent where it holds none, so a long-lived task is refused.
 */
export const claudeCodeOps = (options: ClaudeOptions, attached?: Attached) => {
  const root = options.root;
  const { holdMs, holdPollMs } = options;
  const spec = claudeJobSpec(
    options.claudeExecutable,
    {
      root,
      ...(holdMs !== undefined ? { holdMs } : {}),
      ...(holdPollMs !== undefined ? { holdPollMs } : {}),
    },
    options.signInMs,
    options.harnessBin,
  );
  const scoped = options.backend ? { backend: options.backend } : {};
  const jobs = withRecordsTaken(detachedOps(spec, root, scoped), spec, root);
  const plain = withHeardFiles(withHoldFiles(withBridgeFiles(jobs, root), spec, root), spec, root);
  const job = attached ? withAttached(plain, attached) : plain;
  const plainFind = detachedFind(spec, root);
  const handedOn = claudeHandedOn(options.backend, { root, executable: options.claudeExecutable, harnessBin: options.harnessBin });
  const handed = async (r: SpawnRequest) => {
    if (r.resumeFrom !== undefined) copiedBefore(spec, root, r.resumeFrom);
    const given = await handedOn(r);
    refuseGone(given);
    return given;
  };
  return {
    ...job,
    forget: forgetOf(job, spec, root),
    find: (name) => (attached?.has(name) ? Effect.succeed({ sessionId: name }) : plainFind(name)),
    spawn: (r) =>
      r.restartPolicy === 'Always' && !attachedLongLived(r, attached)
        ? Effect.fail(new RunnerError({ verb: 'spawn', message: LONG_LIVED_UNHELD(r.name), refused: true }))
        : Effect.flatMap(Effect.uninterruptible(Effect.tryPromise({ try: () => handed(r), catch: unhanded(root) })), (given) =>
            job.spawn(given),
          ),
    refuses: claudeRefuses,
    bridgeAsked,
    interrupt: (session) => interruptThrough(job, session),
    ...answerOf(attached),
    quota: claudeQuota({
      heardFile: claudeHeardFile(root),
      ...(options.claudeExecutable === undefined ? {} : { command: options.claudeExecutable }),
      ...(options.harnessBin === undefined ? {} : { harnessBin: options.harnessBin }),
    }),
    models: claudeModels({
      ...(options.claudeExecutable === undefined ? {} : { command: options.claudeExecutable }),
      ...(options.harnessBin === undefined ? {} : { harnessBin: options.harnessBin }),
    }),
  } satisfies RunnerOps;
};

/**
 * The turn of `session` ended through `ops`, or refused in words where that runner cannot end one: a job on its own process, which runs
 * its brief to its end.
 */
const interruptThrough = (ops: RunnerOps, session: { name: string; sessionId: string }) =>
  ops.interrupt
    ? ops.interrupt(session)
    : Effect.fail(
        new RunnerError({
          verb: 'interrupt',
          message: `\`${session.name}\` does not run attached on the Agent SDK, and its turn cannot be ended without ending its session: stop the task to end it.`,
          refused: true,
        }),
      );

/**
 * The verb that answers a call one of the attached sessions holds open, where this engine holds them: a call is caught at a hook only
 * in a session this process drives on the Agent SDK, so an engine with no holder offers no verb at all, and a question of a job's on
 * its own process is refused where it is read rather than routed to a runner with no call waiting.
 */
const answerOf = (attached?: Attached) => (attached ? { answer: attached.ops.answer } : {});

/**
 * Whether a request runs attached: one filed `restartPolicy: 'Always'` while this process holds the attached sessions, and no other.
 * A session that stays open until it is stopped runs attached whenever a holder is there — durable by resume, its turns' ends seen,
 * its calls caught and its turn stoppable — and is refused `unstartable` when nothing holds it (`LONG_LIVED_UNHELD`). A job runs on
 * its own process holder or not, so a restart of the holder neither ends it nor moves it to the new release. Read off the world,
 * never off a word invented for one kind of task: every long-lived Claude Code task goes attached without knowing it.
 * Exported only for the tests that import it.
 * @param r The spawn request, read for its restart policy.
 * @param attached The attached sessions, asked whether this process holds them; absent where the engine has none.
 */
export const attachedLongLived = (r: Pick<SpawnRequest, 'restartPolicy'>, attached?: Pick<Attached, 'holding'>) =>
  r.restartPolicy === 'Always' && attached?.holding() === true;

/**
 * The jobs' runner `job`, with the sessions `attached` runs beside them, both named by the engine (`ae/<task>/<n>`): a long-lived
 * spawn runs attached while this process holds them (`attachedLongLived`), a job on its own process always; each verb given a name
 * goes to the one whose run file it has, so a job spawned before goes on being read; a look lists both. `release` goes to the holder for
 * a session it has, which ends what is left in the session's scope once it has ended, and to the jobs' otherwise; the holder kills its
 * session's child group itself, before a resume.
 */
const withAttached = (job: RunnerOps, attached: Attached) => {
  const a = attached.ops;
  const to = (name: string) => (attached.has(name) ? a : job);
  return {
    ...job,
    spawn: (r) => (attachedLongLived(r, attached) ? a.spawn(r) : job.spawn(r)),
    observe: Effect.all([job.observe, a.observe]).pipe(Effect.map(([jobs, ours]) => new Map([...jobs, ...ours]))),
    observeFor: (expected) => {
      const ours = expected.filter((e) => attached.has(e.name));
      const theirs = expected.filter((e) => !attached.has(e.name));
      return Effect.all([
        theirs.length ? verbOf(job, 'observeFor')(theirs) : Effect.succeed(undefined),
        verbOf(a, 'observeFor')(ours),
      ]).pipe(
        Effect.map(([jobs, mine]) => ({
          ...jobs,
          seen: new Map([...(jobs?.seen ?? []), ...mine.seen]),
          unread: jobs?.unread ?? new Set(),
        })),
      );
    },
    stop: (name) => to(name).stop(name),
    logs: (name) => to(name).logs(name),
    inUse: (name) => verbOf(to(name), 'inUse')(name),
    release: (session, task) => {
      const by = attached.has(session.sessionId) ? a : job;
      return by.release ? by.release(session, task) : Effect.succeed(undefined);
    },
    interrupt: (session) => interruptThrough(to(session.name), session),
    transcript: (sessionId, after, name) => verbOf(to(name ?? sessionId), 'transcript')(sessionId, after, name),
    say: (session, text) => verbOf(to(session.name), 'say')(session, text),
    follow: (name) => verbOf(to(name), 'follow')(name),
  } satisfies RunnerOps;
};
