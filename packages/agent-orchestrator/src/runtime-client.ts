/**
 * The runtime client: the one file of the package that imports `agent-runtime`, a type included (`test/boundary.test.ts`), as a Go agent
 * SDK reaches its sandbox runtime through one file of its own. It creates the runtime — the harnesses and `engine()` — and names the
 * runtime's types the verbs use (`Engine`, `TaskView`, `TranscriptEvent`, `Usage`, `Denial`, `RefusedMove`, `HarnessQuota`,
 * `HeardQuota`, `QuotaLimit`, `nameFor`, `denialText`, `refusedText` and `lifecycleGraph`) and its bounded read of a file
 * that grows (`filePage`), which they import from here and never from the runtime.
 *
 * It builds the runtime's `Engine` service (`agent-runtime`) once, changed in one verb: `file`, so that every task the orchestrator
 * files is `queued` and starts only once the runtime admits it under the ceiling `engine()` gives it. What the verbs do with the
 * runtime — file a task, view one, tick, admit, stop one, read its logs, say something to it, read the feed, hear a session's end
 * (`ended`), look at the live sessions (`look`) — are the verbs of that
 * service, each an Effect, which every verb takes as it is and every test hands one of (`engineOf` over a layer of its own). A
 * wrapper would be a second surface to keep in step with the first, and a place for behaviour to grow; this file holds none but that one.
 * A verb is an Effect program that requires the engine as a service (`EngineService`), run by its caller with `runWith`; it reads
 * the engine with `asked`, which dies of every failure, a runtime refusal among them, as the orchestrator's `Refusal` its reason maps to;
 * every other read it lifts with `tried` or `awaited`: a refusal is the program's failure, anything else a defect it dies of.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Cause, Context, Effect, Exit, Layer, References, Scope } from 'effect';
import type { RuntimeRefusal, SignInStateWord, UncheckedReason } from 'objects';
import {
  type AdmissionWait,
  BEARER,
  commandHarness,
  DEFAULT_HARNESSES,
  heldHarnessesOf,
  holderTokenOf,
  remoteConfigRefusal,
  type Credentials,
  type HarnessConfig,
  type MissingCredential,
  type RemoteAgent,
  type EndReason,
  type SessionState,
  type TaskPhase,
  type McpSignInState,
  type TaskView,
  type TranscriptEvent,
  Engine as RuntimeEngine,
  filesBodies,
  JournalError,
  type BodiedJournalOps,
  refusalWords,
  WordedRefusal,
  type RefusalReason,
  type UncheckedReason as RuntimeUncheckedReason,
  memoryBytesOf,
  type EngineShape,
} from 'agent-runtime';
import { envNameOf, readRemoteAgents, remoteAgentsFile } from './harness/a2a.store.ts';
import { type Env, type Settings, settingsOf, wfRoot } from './config/config.store.ts';
import { toolsBinDir } from './config/root.store.ts';
import { namesPassed } from './pass-env/pass-env.ts';
import { pauseStands } from './pause/pause.store.ts';
import { readBare } from './wall/bare.store.ts';
import { ALLOW_LINE } from './wall/wall.ts';
import { ASKED_PRIORITY, CHECK_PRIORITY, RAISED_AFTER_MS } from './status/status.ts';
import { servesOnStore } from './daemon/daemon.store.ts';
import { reservedFor } from './service/index.ts';
import { PROGRAM_HARNESS } from './program/index.ts';
import { declarationOf, HARNESSES as STEP_HARNESSES, REMOTE_PREFIX, remoteNameOf } from './harness/harness.ts';
import { Invalid, isRefusal, type Refusal } from './refusal/refusal.ts';
import { runtimeRefused } from './runtime-refusal/runtime-refusal.ts';
import { keyspaceAt, keyspaceFile } from './keyspace/keyspace.store.ts';
import { taskEventRows, type TaskRefusal } from './task-events/task-events.store.ts';
import { exportIntervalRefusalOf, sessionTelemetryOf, toolDetailsRefusalOf } from './telemetry/telemetry.ts';
import type { AttemptMemory, EnginePhase } from './views/views-words.ts';
import { fromThrow } from './door/door.store.ts';
import { sessionSecrets } from './token/token.store.ts';
import type { SaidAfterKind } from './say/say.ts';
import type { StepSessionState } from './following/following.ts';
import type { AttemptReason } from './timeline/index.ts';
import type { HeldBack } from './list/list.ts';

/**
 * Whether two unions hold the same words: `true` only when each is assignable to the other, `false` otherwise, so a `true` annotation
 * fails the typecheck the moment they part.
 */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/**
 * The orchestrator's copy of the runtime's phases (`EnginePhase`, written out in a pure file that imports no runtime) held equal to the
 * runtime's `TaskPhase`: a word added to or dropped from either fails the typecheck here, never a reader at run time.
 * @public
 */
export const enginePhaseHeld: Same<EnginePhase, TaskPhase> = true;

/**
 * The words objects serves for a sign-in (`SignInStateWord`) held equal to the runtime's own (`McpSignInState['state']`, declared in its
 * contract, which may not import objects): a word added to or dropped from either fails the typecheck here.
 * @public
 */
export const signInWordsHeld: Same<SignInStateWord, McpSignInState['state']> = true;

/**
 * The words objects serves as a cause's code for a runtime refusal (`RuntimeRefusal`) held equal to the runtime's own (`RefusalReason`,
 * which may not import objects): a word added to or dropped from either fails the typecheck here.
 * @public
 */
export const runtimeRefusalHeld: Same<RuntimeRefusal, RefusalReason> = true;

/**
 * The words objects serves for why nobody judged a refused call (`UncheckedReason`) held equal to the runtime's own
 * (`Denial.unchecked`, which may not import objects): a word added to or dropped from either fails the typecheck here.
 * @public
 */
export const uncheckedReasonHeld: Same<UncheckedReason, RuntimeUncheckedReason> = true;

/**
 * The orchestrator's copy of the kinds a said message may follow (`SaidAfterKind`), held equal to the runtime's `TranscriptEvent['kind']`.
 * @public
 */
export const saidAfterKindHeld: Same<SaidAfterKind, TranscriptEvent['kind']> = true;

/**
 * The orchestrator's copy of A2A's session states (`StepSessionState`), held equal to the runtime's `SessionState`.
 * @public
 */
export const stepSessionStateHeld: Same<StepSessionState, SessionState> = true;

/**
 * The orchestrator's copy of why an attempt ended (`AttemptReason`), held equal to the runtime's `EndReason`.
 * @public
 */
export const attemptReasonHeld: Same<AttemptReason, EndReason> = true;

/**
 * The orchestrator's copy of an attempt's memory record (`AttemptMemory`), held equal to the runtime's `MemoryUse`.
 * @public
 */
export const attemptMemoryHeld: Same<AttemptMemory, NonNullable<TaskView['state']['attempts'][number]['memory']>> = true;

/**
 * The orchestrator's copy of why a queued task waits (`HeldBack`, which `nemia get runs` words), held equal to the runtime's
 * `AdmissionWait`.
 * @public
 */
export const heldBackHeld: Same<HeldBack, AdmissionWait> = true;

/** The runtime's engine, built: each verb an Effect whose refusal is a tagged error, which a verb reads with `asked`. */
export type Engine = EngineShape;
export type {
  ClaudeFlags,
  CodexArgs,
  HarnessQuota,
  HeardQuota,
  QuotaLimit,
  RefusedMove,
  TaskView,
  TranscriptEvent,
  Usage,
} from 'agent-runtime';
/** What the engine's `forget` removed, or would, and its refusal by task (`engineForgetting`). */
export { ForgetRefused, type ForgetReport, type KeptReport, type StrayReport } from 'agent-runtime';
/** How long after an attempt's start the engine's `say` waits for its session: what a pass that must not wait lets go by (`tellRules`). */
export { SAY_LOOKS_MS } from 'agent-runtime';
/** The name the engine gives a task's session, which is the name `claude agents` lists it under (`harnessWaitLine`). */
export { nameFor } from 'agent-runtime';

/** Why this host cannot hold a task's memory limit, a scope of systemd's user manager in a slice where given, or `undefined`. */
export { scopeRefusal } from 'agent-runtime';
/**
 * The machine's wall for what has no engine: whether there is one (`wallNow`; `wallHeld` where the caller cannot wait), the bubblewrap the
 * install carries, and one command walled to the paths it writes.
 */
export { wallCarried, wallHeld, wallNow, writesOnly } from 'agent-runtime';
/**
 * This user's processes with the variables asked for, and their end by pid and start: what the teardown sweep reads a finished run's left
 * by.
 */
export { endProcesses, processesNow, type ProcessNow } from 'agent-runtime';
/** The task's lifecycle as plain data, which the board draws: what the api carries on a step's path (`StepPath`'s `lifecycle`). */
export { lifecycleGraph, type LifecycleGraph } from 'agent-runtime';
/** A denied call as the runtime words it, and as a permission rule is written: `Skill(look)`, `Bash(pytest)` (`deniedOf`). */
export { denialText } from 'agent-runtime';
/** A move the runtime's lifecycle had no edge for, as a person reads it in `nemia up`'s log (`refusalLines`). */
export { refusedText } from 'agent-runtime';
/**
 * Why the runtime would refuse a task's configuration on one of its default harnesses, in its words, or undefined: what `nemia start` and
 * `nemia retry` ask of a step's filed config before anything is written, and word in the step's keys (`filedRefusal`).
 */
export { configRefusal } from 'agent-runtime';
/** Whether a harness trusts a folder to run a long-lived session in: what the keeper asks before it files one there. */
export { trustedFolder } from 'agent-runtime';
/**
 * A harness's trust of a folder a factory names, in the runtime's words: read as it is now (`folderTrust`), and given (`trustFolder`),
 * under the repository the place answered for the folder; and taken back from a run's home and every folder inside it as the run is
 * removed (`untrustFolder`); each `undefined` for a harness that keeps no trust.
 */
export { folderTrust, trustFolder, untrustFolder } from 'agent-runtime';
/** Where each harness keeps its user's own agent files, listed as the sources' `harness` place. */
export { userAgentFolders } from 'agent-runtime';
/** Where each harness keeps its user's own folder, which a scan of the disk leaves out. */
export { harnessHomes } from 'agent-runtime';
/**
 * One MCP server a factory records and a harness is handed (`RemoteMcpServer`), and the one producer of its bytes (`mcpServerOf`): the
 * record carries the server's wire facts, and the runtime spells them in the one key order a sign-in is filed under.
 */
export { mcpServerOf } from 'agent-runtime';
/**
 * An MCP server's transport in the Agent SDK's words (`MCP_TRANSPORTS`, `McpTransport`), and a written `type` read as one, or as
 * `unknown` for any other word (`transportOf`).
 */
export { MCP_TRANSPORTS, transportOf, type McpTransport } from 'agent-runtime';
/**
 * What a harness says of the servers it was handed, carried here whole and never worded again: one server's state as it says it, and
 * what a whole read answers — the states, or that the look failed and why, never an empty list. Asked of the engine's `mcpState`, and
 * refused by `McpStateRefused`.
 */
export { type McpServerState, type McpServersRead } from 'agent-runtime';
/** The engine's state of a harness's account sign-in, which the sign-in verbs serve under the harness's name. */
export type { HarnessSignInState } from 'agent-runtime';
/**
 * Whether a harness files a sign-in for a remote MCP server, read off its name: the runtime's judgement, carried, for the pass that
 * will not start a step whose server needs one. A harness it answers false for is shown its servers and never refused them.
 */
export { signsInMcp } from 'agent-runtime';
/** What a journal's entries say to the runtime's disk measure, kept beside each journal that is packed (`journalsPackedOnce`). */
export { journalSummaryOf } from 'agent-runtime';
/** A bounded page of a file that keeps growing, by the lines and bytes asked: what the daemon's own log is read by (`daemonLog`). */
export { filePage } from 'agent-runtime';

/**
 * The allow rules the repository's own harness configuration grants a session started in it, as the harness reads them
 * (`projectAllows`): what a step's session gets beyond its own rules, for the judgement that a tool it is given can be called
 * (`unallowedRefusal`). `undefined` for a harness that reads no such configuration.
 */
export { projectAllows } from 'agent-runtime';

/**
 * Why one task's journal does not read, in the runtime's words, when `err` is what a read of it rejected with — the runtime's
 * `JournalError`, which names the task — or undefined for any other failure, and for one of the whole store (named `*`), which the caller
 * rethrows.
 * @param err What a read of the journal rejected with, of any kind.
 */
export const unreadableJournal = (err: unknown) => {
  if (!(err instanceof Error)) return undefined;
  const { _tag, taskId } = err as Error & { _tag?: unknown; taskId?: unknown };
  return _tag === 'JournalError' && typeof taskId === 'string' && taskId !== '*' ? err.message : undefined;
};

/**
 * The harness the server's own jobs are filed on, a need's fix and an upgrade, and the pool they count in: work on the machine a person
 * asked for, which is no run's, so a pause of the store does not hold it (`storeAdmission`).
 */
export const MACHINE_HARNESS = 'machine';

/**
 * The harness a step's checks, the install of a run's packages (`treeFor`) and a command asked in a run's folder (`execIn`) are filed on,
 * and the pool they count in, which the memory kept for a person's turn is lent to (`keptOf`).
 */
const CHECK_HARNESS = 'check';

/**
 * The engine's harnesses: each a step runs on (`STEP_HARNESSES`, the runtime's that run a brief), as the runtime configures it by default
 * (`DEFAULT_HARNESSES`), then the run's `check` (`CHECK_HARNESS`): the runtime's command harness, under the name checks have always run
 * under, so the runtime keeps their streams in `runs/check/` and a check filed before it reads the same. It runs a step's `check:` command
 * as the task's `config` gives it (`checkArgv`, `src/check/check.ts`), the install of a run's packages, and a line asked in a run's folder
 * (`execIn`). Then the runtime's command harness under its own name, `command`, on which a command node (`fileCommand`) and a script
 * condition (`fileScripts`) are filed; the same harness as `program`, on which a factory's programs are filed, in a pool the engine gives
 * no ceiling (`ceilingOf`), so programs never wait behind each other or behind scripts and checks; and as `machine` (`MACHINE_HARNESS`), on
 * which a need's fix (`startFix`) and a server's upgrade (`startUpgrade`) are filed.
 *
 * `program` and `machine` are `privileged`: they run on the host where the engine walls the rest. A program is the factory's own and may
 * hold a sign-in no session is given, and a fix or an upgrade changes the machine from the store's folder, which a wall refuses. No step,
 * agent or workflow names either: the names a step's `harness:` takes are `STEP_HARNESSES`.
 *
 * Passing `harnesses` REPLACES the engine's default
 * map rather than adding to it, so the step harnesses and `command` are named again here — leaving a step's out would quietly send
 * every step to whichever harness came first, and leaving `command` out refuses every command node and script condition at its filing.
 *
 * A step runs on the engine's harness of its name as a job, which ends on its own, asks nobody in any mode, and keeps a spend cap. Each
 * harness is a pool of its own, so a fix or a script condition never waits behind a run's checks, nor a check behind them.
 */
export const HARNESSES: Readonly<Record<string, HarnessConfig>> & {
  readonly [CHECK_HARNESS]: typeof commandHarness & { readonly name: string };
  readonly command: typeof commandHarness;
  readonly program: typeof commandHarness & { readonly name: string; readonly privileged: true };
  readonly [MACHINE_HARNESS]: typeof commandHarness & { readonly name: string; readonly privileged: true };
} = {
  ...Object.fromEntries(
    STEP_HARNESSES.flatMap((name) => {
      const config = Object.hasOwn(DEFAULT_HARNESSES, name) ? DEFAULT_HARNESSES[name] : undefined;
      return config === undefined ? [] : [[name, config]];
    }),
  ),
  [CHECK_HARNESS]: { ...commandHarness, name: CHECK_HARNESS },
  command: commandHarness,
  [PROGRAM_HARNESS]: { ...commandHarness, name: PROGRAM_HARNESS, privileged: true },
  [MACHINE_HARNESS]: { ...commandHarness, name: MACHINE_HARNESS, privileged: true },
};

/**
 * The harnesses the daemon asks for their quota (`up`): each of the engine's that declares it reports one (`quota`), every one a
 * subscription of its own.
 */
export const quotaHarnesses = () => Object.keys(HARNESSES).filter((name) => declarationOf(name)?.can.includes('quota') === true);

/**
 * The harnesses the daemon asks for their models (`up`): each of the engine's that declares it lists some (`models`).
 */
export const modelsHarnesses = () => Object.keys(HARNESSES).filter((name) => declarationOf(name)?.can.includes('models') === true);

/**
 * The engine the verbs use. Every filing goes out `queued`, and the runtime admits it per pool under the ceiling handed to it here,
 * `maxConcurrent` from `WF_MAX_CONCURRENT` (`maxConcurrent` in `config.store.ts`), the filed `priority` first. A value the variable
 * refuses gives the engine no ceiling, so nothing is admitted: the tick refuses its pass on the same read (`ceilings`), so the daemon
 * says why, and every other command works on. While the store is paused the engine is `unschedulable`, asked on every pass, so no queued
 * task but the server's own is admitted, whichever process ticks the store.
 *
 * Its `a2a:<name>` harnesses are what the store's `a2a-agents.json` declares and the runtime takes (`readRemote`). A file refused as it
 * stands gives none, and an entry refused gives no harness of its name: each is said on stderr and left out, so every other command —
 * `nemia get runs`, `nemia up`, `nemia delete runs`, the api — works on. It is `nemia start` that refuses a step naming what was
 * left out, in the file's
 * words. A step already filed on it runs on no other harness: the runtime routes a task whose harness it does not have to none, so one at
 * work on the agent is held, neither there nor gone, and one not yet started is refused its start (`composite` in the runtime).
 *
 * A session's token is given at each spawn (`sessionSecrets`), derived from the store's session key and the task's id, and never filed
 * on the task.
 *
 * Each task it files without resources of its own starts under `WF_MEMORY_LIMIT`'s (`defaultLimits`) as the daemon holds it then,
 * its scope made in `WF_CGROUP_PARENT`'s slice where one is set (`cgroupParent`): a value either variable refuses gives the engine
 * neither, and the tick refuses its pass on the same read (`ceilings`), so nothing starts without the limit it was set to hold. Each
 * is counted at `WF_MEMORY_REQUEST`'s memory where set (`defaultRequests`), else its limit, as the daemon holds them when it admits,
 * and admitted only while what it asks fits the machine's memory above the floor kept for the daemon and the machine (`reserved`:
 * `WF_MEMORY_RESERVED`, else an eighth of the machine, 1 GiB at least); a queued task the floor holds says so on its view
 * (`TaskView.waits`), which `nemia get runs` words.
 *
 * Each harness's program is looked for first in the store's tools folder's `bin/` (`harnessBin`, `toolsBinDir`), where `nemia doctor
 * fix` activates one, read by the runtime at every spawn.
 *
 * A process it starts inherits of `env` what the runtime gives any, and the names let through here (`namesPassed`): Nemia's own and
 * those of `NEMIA_PASS_ENV`. A name of that list which may not pass is said on stderr and left out.
 *
 * When the process exports its own telemetry (`otlpOf`), the engine is handed the same collector, and each session it starts exports
 * there too, tagged with the labels its task was filed with (`stepLabels`); with its tools' inputs only when `NEMIA_TOOL_DETAILS` is
 * `1` (`sessionTelemetryOf`). Any other value is said on stderr and leaves them off (`toolDetailsRefusalOf`), as an export interval that
 * is no number is (`exportIntervalRefusalOf`).
 * @param env The environment the store's settings and the telemetry's are read from: `WF_ROOT`, the `WF_MEMORY_*` variables,
 * `WF_MAX_CONCURRENT`, `WF_CGROUP_PARENT`, `NEMIA_TOOL_DETAILS`, `NEMIA_PASS_ENV` and the export intervals (`EXPORT_INTERVALS`), as the
 * sentences above say.
 */
export const engine = (env: Env) => {
  const root = wfRoot(env);
  const config = settingsOf(env);
  const read = readRemote(root);
  const remote = Object.fromEntries([...read.agents].map(([name, agent]) => [`${REMOTE_PREFIX}${name}`, agent]));
  for (const why of refusalsOf(read)) console.error(`nemia: ${why} ${LEFT_OUT}`);
  const harnesses = { ...HARNESSES, ...remote };
  const { passed, refused } = namesPassed(config.passEnv);
  for (const why of [toolDetailsRefusalOf(env), exportIntervalRefusalOf(env), ...refused]) if (why) console.error(`nemia: ${why}`);
  const telemetry = sessionTelemetryOf(env);
  return engineOf(
    RuntimeEngine.layer({
      root: engineRoot(root),
      journal: taskStoreOps(root),
      harnesses,
      harnessBin: toolsBinDir(root),
      inherits: passed,
      holder: holderOption(root),
      credentials: credentialsAt(root),
      secrets: sessionSecrets(root),
      missingCredential,
      ...storeAdmission(root, config),
      ...storeLimits(config),
      wall: storeWall(root, env),
      ...(telemetry ? { telemetry } : {}),
    }),
  ) satisfies Engine as Engine;
};

/** Where the runtime keeps its own store, under this store's `WF_ROOT`: the one root every process on this store shares. */
const engineRoot = (root: string) => path.join(root, 'engine');

/** A store's failure as the runtime's journal says it: no reason, the words of what failed. */
const journalFailure = (cause: { readonly message: string }) => new JournalError({ taskId: '*', message: cause.message });

/** An append the store's rows refused, in words that say what to do next. */
const REFUSED_WORDS = {
  NotFiled: (taskId) =>
    `${taskId} has no journal in the store's tasks: it was forgotten, or never filed, and is not written to again. File a new task.`,
  FiledTwice: (taskId) => `${taskId} is filed already, and a task is filed once. File the new task under another id, or leave \`id\` out.`,
  AttemptOutOfOrder: (taskId) => `${taskId} started that attempt already, or has not come to it. Read the task again, and ask once more.`,
} as const satisfies Record<TaskRefusal, (taskId: string) => string>;

/**
 * The runtime's journal over the store `root`: its tasks as rows of the store's database (`src/task-events`), each body a file under
 * `<root>/engine/bodies/` (the runtime's own `filesBodies`). Every process that builds the engine reads and writes this one store. It
 * offers no `subscribe`: nothing here watches the journal, and a store that cannot signal is allowed.
 * @param root The store's root folder.
 * @public
 */
export const taskStoreOps = (root: string) => {
  const rows = taskEventRows(keyspaceAt(keyspaceFile(root)));
  const asJournal = <A>(effect: Effect.Effect<A, Invalid>) => Effect.mapError(effect, journalFailure);
  return {
    bodies: filesBodies(engineRoot(root)),
    list: asJournal(rows.list),
    stamps: asJournal(rows.stamps),
    read: (taskId) => Effect.mapError(rows.read(taskId), (cause) => new JournalError({ taskId, message: cause.message })),
    summaries: asJournal(rows.summaries),
    readOnce: (taskId) => Effect.mapError(rows.readOnce(taskId), (cause) => new JournalError({ taskId, message: cause.message })),
    append: (taskId, entry) =>
      rows.append(taskId, entry).pipe(
        Effect.catchTag('TaskRefused', (refused) =>
          Effect.fail(
            new JournalError({
              taskId,
              reason: refused.reason,
              message: REFUSED_WORDS[refused.reason](taskId),
            }),
          ),
        ),
        Effect.mapError((cause) => (cause instanceof JournalError ? cause : new JournalError({ taskId, message: cause.message }))),
      ),
    feed: (after) => asJournal(rows.feed(after)),
    feedLines: (taskIds) => asJournal(rows.feedLines(taskIds)),
    forget: (taskIds) => asJournal(rows.forget(taskIds)),
    warm: rows.warm,
    marked: asJournal(rows.marked),
    mark: (taken) => asJournal(rows.mark(taken)),
  } satisfies BodiedJournalOps as BodiedJournalOps;
};

/**
 * The engines holding the sessions this one only reads, as the runtime takes them: one entry per harness a holder can hold
 * (`heldHarnessesOf`), each a function the runtime asks at every follow of that harness's sessions, answering the card the process
 * that holds this store's lease serves for it (`servesOnStore`) or `undefined`.
 *
 * A function, and read afresh in it, because a holder's port is ephemeral while this process builds its engine once: the api serves
 * for days across any number of restarts of the daemon, so the holder is read at the follow and never captured here. A viewer whose
 * store nobody holds, or whose holder is this process, is handed `undefined` and reads the session off the files, as it always did.
 *
 * The names are the runtime's rule and not a literal of ours: filtering `HARNESSES` here would teach this file an eighth harness
 * word, where the count only shrinks (`test/words.test.ts`).
 */
const holderOption = (root: string) => Object.fromEntries(heldHarnessesOf(HARNESSES).map((name) => [name, () => cardOnStore(root, name)]));

/** The card the holder of this store serves for `harness`, as the runtime configures an agent with it, or `undefined`. */
const cardOnStore = (root: string, harness: string) => {
  const card = servesOnStore(root)?.[harness];
  return card === undefined ? undefined : { card };
};

/**
 * The engine the verbs use over `layer`'s `Engine` service, built once at the call and kept for the process, with every filing
 * `queued`: `engine()` over the store's runtime, a test over the runtime's stand-in (`testEngine`, from `agent-runtime/testing`).
 * Refused — throws the refusal `EngineRefused` is as the orchestrator's (`runtimeRefused`), led by `engine` (`refusalWords`) — when
 * the layer fails with it; any other failure to build it is thrown as it is.
 * @param layer The layer that gives the runtime's `Engine` service: the store's runtime, or a test's stand-in.
 */
export const engineOf = <E>(layer: Layer.Layer<RuntimeEngine, E>) => {
  const built = Effect.runSyncExit(
    Layer.build(layer).pipe(
      Effect.map((context) => Context.get(context, RuntimeEngine)),
      Effect.provideService(Scope.Scope, Scope.makeUnsafe()),
    ),
  );
  if (Exit.isFailure(built)) throw inOrchestrator(refusalWords('engine')(Cause.squash(built.cause)));
  const e = built.value;
  return { ...e, file: (spec) => e.file({ ...spec, queued: true }) } satisfies Engine;
};

/**
 * The engine a verb's program requires: the `Engine` `engine()` builds, or a test's (`engineOf`), as a service. `layer(e)` provides
 * the one engine it is given.
 */
export class EngineService extends Context.Service<EngineService, Engine>()('agent-orchestrator/Engine') {
  static readonly layer = (e: Engine) => Layer.succeed(EngineService)(e) satisfies Layer.Layer<EngineService>;
}

/** What a read threw or rejected with, in a verb's program: a refusal (`isRefusal`) as its failure, anything else as a defect. */
const orRefusal = (err: unknown) => (isRefusal(err) ? Effect.fail(err) : Effect.die(err));

/**
 * A synchronous read of the store or of git, in a verb's program: what `read` returns, or the refusal it threw as the program's
 * failure (`orRefusal`); anything else it threw, the program dies of.
 */
export const tried: <A>(read: () => A) => Effect.Effect<A, Refusal> = fromThrow;

/** What `refusalWords` made of a failure: a runtime refusal as the orchestrator's (`runtimeRefused`), anything else as it is. */
const inOrchestrator = (words: unknown) =>
  words instanceof WordedRefusal ? runtimeRefused({ message: words.message, reason: words.reason }) : words;

/**
 * The engine's verb `verb`, `effect`, in a verb's program: what it succeeds with; a refusal of the runtime it dies of as the
 * orchestrator's refusal of its kind, coded with the runtime's reason (`runtimeRefused`), in the runtime's words (`refusalWords`: led by
 * the verb), as anything else it failed with. It dies, never fails, so no `catch` of a program sees a refusal it did not before.
 * @param verb The engine's verb, which leads a refusal's words.
 * @param effect What the verb returns, run in the program.
 */
export const asked = <A, E>(verb: string, effect: Effect.Effect<A, E>) =>
  effect.pipe(
    Effect.mapError((e) => inOrchestrator(refusalWords(verb)(e))),
    Effect.orDie,
  ) satisfies Effect.Effect<A>;

/**
 * `program` over the engine `e`, run to a Promise: what the CLI, the api and the tests run a verb with. Rejects with the refusal
 * the program failed with, or with whatever else it died of, as it was thrown. It logs at Warn and above unless the program sets its
 * own level: a command run once says what it did in its own lines, so the feed's Info lines a tick writes (`emitFeed`) are said by a
 * process that lives (`nemia up`, the api) alone, and a warning or an error is said wherever it comes from.
 * @param e The engine the program runs over.
 * @param program The verb's program, which asks the engine.
 */
export const runWith = <A, E>(e: Engine, program: Effect.Effect<A, E, EngineService>) =>
  Effect.runPromise(
    program.pipe(Effect.provide(EngineService.layer(e)), Effect.provideService(References.MinimumLogLevel, 'Warn')),
  ) satisfies Promise<A>;

/**
 * `program` over the engine `e` in place of the one in its context: what a pass hands a read the engine it reads through
 * (`reportedEngine`), and a command a read of its own (`viewedOnce`).
 * @param e The engine the program is given in place of the one in its context.
 */
export const over =
  (e: Engine) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    Effect.provideService(program, EngineService, e);

/**
 * A read that is not the engine's, in a verb's program: what `read` resolves, or the refusal it rejected with as the program's
 * failure (`orRefusal`); anything else it rejected with, the program dies of.
 * @param read The read, a function that returns its Promise.
 */
export const awaited = <A>(read: () => Promise<A>) => Effect.tryPromise({ try: read, catch: (err) => err }).pipe(Effect.catch(orRefusal));

/**
 * What the store's engine admits under, as `engine()` hands it to the runtime: its ceiling (`ceilingOf`), `unschedulable`, asked by the
 * runtime's pass before it admits, true of every pool but the server's own jobs' (`MACHINE_HARNESS`) while the store's pause's file is
 * there (`pauseStands`), whatever it holds, as `readPause` reads a file that is there as a pause, the floor of the machine's memory no
 * session is admitted into (`reserved`, `floorOf`), which turns the runtime's admission by memory on, the room kept for a person's
 * turn (`keptRoom`, `keptOf`), and the priority a step takes once it has waited long (`raiseWaiting`, `RAISED_AFTER_MS`).
 *
 * @param root The store's root folder, where its pause's file is.
 * @param config The store's settings: its ceiling, its memory floor, the turns kept and the default ask.
 * @param totalBytes The machine's memory, read for the default floor alone: `os.totalmem`, a test's planted total.
 */
export const storeAdmission = (root: string, config: Settings, totalBytes: () => number = os.totalmem) => ({
  unschedulable: (pool: string) => pool !== MACHINE_HARNESS && pauseStands(root),
  ...ceilingOf(config),
  ...floorOf(config, totalBytes),
  ...keptOf(config),
  raiseWaiting: { priority: CHECK_PRIORITY, afterMs: RAISED_AFTER_MS },
});

/**
 * The room the engine keeps for a person's turn, the turns at `ASKED_PRIORITY` or above: `WF_KEPT_TURNS` places in each pool beyond the
 * ceiling, and as many of a session's default ask of the machine's memory (`WF_MEMORY_REQUEST`, else `WF_MEMORY_LIMIT`), or places alone
 * where neither is set. That memory is lent to the checks, the installs and the commands asked (`CHECK_HARNESS`), which end and
 * give it back; never to a session, nor to a program, whose task never ends. None where `WF_KEPT_TURNS` is 0, or where a variable it reads
 * is refused, as `ceilingOf` gives no ceiling: the tick refuses its pass on the same read.
 */
const keptOf = (config: Settings) => {
  try {
    const sessions = config.keptTurns;
    if (sessions === 0) return {};
    const ask = config.memoryRequest ?? config.memoryLimit;
    const bytes = ask === undefined ? undefined : memoryBytesOf(ask);
    return {
      keptRoom: {
        priority: ASKED_PRIORITY,
        sessions,
        ...(bytes === undefined ? {} : { memory: String(sessions * bytes), memoryLentTo: [CHECK_HARNESS] }),
      },
    };
  } catch (err) {
    if (isRefusal(err)) return {};
    throw err;
  }
};

/**
 * The floor of the machine's memory the engine keeps for the daemon and the machine: `WF_MEMORY_RESERVED` as written, else an eighth of
 * the machine, 1 GiB at least (`reservedFor`), in Mi; none when the variable is refused (`memoryReserved`), as `ceilingOf` gives no
 * ceiling, so the engine admits by its ceiling alone.
 */
const floorOf = (config: Settings, totalBytes: () => number) => {
  try {
    return { reserved: { memory: config.memoryReserved ?? `${reservedFor(Math.floor(totalBytes() / 2 ** 20))}Mi` } };
  } catch (err) {
    if (isRefusal(err)) return {};
    throw err;
  }
};

/**
 * The engine's ceiling, `WF_MAX_CONCURRENT`'s sessions per pool, or none when the variable is refused (`maxConcurrent`), and the pools
 * with none of their own: programs' (`PROGRAM_HARNESS`), whose tasks never end and so would hold a slot for good, and fill the pool of
 * every script condition and fix, or wait behind one another. Their memory is still counted.
 */
const ceilingOf = (config: Settings) => {
  try {
    return { maxConcurrent: config.maxConcurrent, poolCeilings: { [PROGRAM_HARNESS]: null } };
  } catch (err) {
    if (isRefusal(err)) return {};
    throw err;
  }
};

/**
 * What the store's engine limits its tasks by, as `engine()` hands it to the runtime: `WF_MEMORY_LIMIT` as the default limit
 * (`defaultLimits`), `WF_MEMORY_REQUEST` as the default request, which the runtime admits a task by (`defaultRequests`), and
 * `WF_CGROUP_PARENT` as the slice each limited task's scope is made in (`cgroupParent`); each absent when unset, and none when any is
 * refused, as `ceilingOf` gives no ceiling.
 * @param config The store's settings: its memory limit, its memory request and its cgroup slice.
 */
export const storeLimits = (config: Settings) => {
  try {
    const memory = config.memoryLimit;
    const request = config.memoryRequest;
    const parent = config.cgroupParent;
    return {
      ...(memory === undefined ? {} : { defaultLimits: { memory } }),
      ...(request === undefined ? {} : { defaultRequests: { memory: request } }),
      ...(parent === undefined ? {} : { cgroupParent: parent }),
    };
  } catch (err) {
    if (isRefusal(err)) return {};
    throw err;
  }
};

/**
 * What a walled session may read of the store's own, and what it may not: the file a client finds the daemon by and the folder this code
 * is installed in (a session runs `nemia` and the store's programs), and nothing of the store itself or the client's config
 * (`$XDG_CONFIG_HOME/nemia`, else `~/.config/nemia`), which hold every token.
 * And whether a session may run bare where the machine cannot wall (`bare`): the person's word, read off the store at each start. A
 * privileged harness's task never asks (`HARNESSES`): a fix and an upgrade, which are how a person gets out of it, and the programs.
 * @param root The store's root folder (`WF_ROOT`).
 * @param env The environment read for the client's config folder.
 */
export const storeWall = (root: string, env: Env) => {
  let installed = import.meta.dirname;
  while (!fs.existsSync(path.join(installed, 'node_modules', 'effect')) && path.dirname(installed) !== installed)
    installed = path.dirname(installed);
  return {
    reads: [path.join(root, 'daemon.json'), installed],
    denied: [root, path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'nemia')],
    bare: {
      allowed: () => readBare(root) !== undefined,
      words: `Or run every session of this store with no wall, which only a person allows: \`${ALLOW_LINE}\`.`,
    },
  };
};

/** What `engine()` says after each refusal of the file or of an entry: that it was left out, and what that means. */
const LEFT_OUT =
  'It is left out until the file is fixed and this process restarts: a step that names it is refused by `nemia start`, one at work on it is held, and one not yet started is refused its start.';

/**
 * The store's `a2a-agents.json`, judged: the agents the runtime takes, by name; each entry it refuses (`remoteConfigRefusal`), by name, in
 * the file's words and naming the file; and, when the file as a whole is refused (`readRemoteAgents`) or cannot be read, why, with no
 * agent. Read afresh on each call; it throws nothing, so a bad file stops only a step that names one of its agents (`undeclaredRefusal` in
 * start.verb.ts).
 */
export type RemoteRead = { agents: ReadonlyMap<string, RemoteAgent>; refused: ReadonlyMap<string, string>; unread?: string };

/**
 * The store's `a2a-agents.json` under `root`, judged and read afresh (`RemoteRead`): it throws nothing.
 * @param root The store's root folder, whose `a2a-agents.json` is read.
 */
export function readRemote(root: string) {
  const file = remoteAgentsFile(root);
  let entries: ReturnType<typeof readRemoteAgents>;
  try {
    entries = readRemoteAgents(file);
  } catch (err) {
    return { agents: new Map(), refused: new Map(), unread: (err as Error).message } satisfies RemoteRead as RemoteRead;
  }
  const agents = new Map<string, RemoteAgent>();
  const refused = new Map<string, string>();
  for (const [name, agent] of entries) {
    const why = remoteConfigRefusal(`${REMOTE_PREFIX}${name}`, agent);
    if (why) refused.set(name, `${file}: \`${name}\`: ${why}`);
    else agents.set(name, agent as RemoteAgent);
  }
  return { agents, refused } satisfies RemoteRead as RemoteRead;
}

/**
 * Every refusal a read of the file came to: the file's own, or each entry's.
 * @param read The file's read (`readRemote`).
 */
const refusalsOf = (read: RemoteRead) => (read.unread ? [read.unread] : [...read.refused.values()]);

/**
 * The remote A2A agents the store's `a2a-agents.json` declares and the runtime takes, by name (`readRemote`): what the api offers a step
 * and reads a run's address off. An entry the runtime refuses is not among them; a file refused as it stands is refused, exit code 2, in
 * its words.
 * @param root The store's root folder, whose `a2a-agents.json` is read.
 */
export function remoteAgents(root: string) {
  const read = readRemote(root);
  if (read.unread)
    throw new Invalid({ message: read.unread, details: { causes: [{ reason: 'FieldValueInvalid', field: 'a2a-agents.json' }] } });
  return read.agents satisfies ReadonlyMap<string, RemoteAgent>;
}

/**
 * The secret a card asks for, by its scheme, asked on every request the runtime makes:
 *
 * - the holder's bearer token (`BEARER`), for a harness the process holding this store's lease serves (`servesOnStore`): read at
 *   each ask off the one 0600 file the holder's own engine minted it into (`holderTokenOf`), under the engine root both processes
 *   share. It is never on the lease, in a log line, in an answer of the api or on the board, and nothing but this branch reads it;
 * - a remote agent's: the environment's `WF_A2A_<NAME>_<SCHEME>` (`envNameOf`), read on every request, so a variable set for a
 *   running `nemia up` is not seen until it restarts, and none is ever on disk. An empty one is none.
 *
 * None for a local harness no one holds. It answers by harness and scheme and not by the url it is asked with, so it hands the token
 * to whatever agent the engine was configured with for that harness — which is the card off the lease, written by the process that
 * holds it. A later slice that lets a card come from elsewhere makes this branch read the url.
 * @param root The store's root folder: its lease, and the engine root where the holder's token is.
 */
export const credentialsAt = (root: string) =>
  ((scheme, _agentUrl, harness) => {
    if (scheme === BEARER && servesOnStore(root)?.[harness] !== undefined) return holderTokenOf(engineRoot(root));
    const name = remoteNameOf(harness);
    return name === undefined ? undefined : process.env[envNameOf(name, scheme)] || undefined;
  }) satisfies Credentials;

/**
 * What a spawn refused for a secret not given says to do: set the variable, where the run's processes read it.
 * @param scheme The scheme the agent's card declares.
 * @param _agentUrl The url of the agent the spawn asked: not read.
 * @param harness The harness the spawn was refused on: `a2a:<name>` for a remote agent, whose name the variable carries.
 */
export const missingCredential: MissingCredential = (scheme, _agentUrl, harness) => {
  const name = remoteNameOf(harness) ?? harness;
  return `set ${envNameOf(name, scheme)} to the secret for the scheme \`${scheme}\` ${name}'s card declares, in the environment of the daemon — the api, or \`nemia up\` — and of every api that reads a run through the same engine, and restart it; then \`nemia retry\` the step. The secret is read from there on every request, and never written to disk.`;
};

/**
 * Holds back the new tool calls of the attached sessions the daemon of pid `holder` holds, each at its hook, or with null lets them go:
 * the runtime's `drain`, through the engine the program is given. A call in flight runs on.
 * @param holder The pid of the daemon whose attached sessions are held, or null to let them go.
 */
export const drained = (holder: number | null) => Effect.flatMap(EngineService, (e) => asked('drain', e.drain(holder)));

/**
 * Holds every session, job or attached, at its tool call's end under the store's pause, and cuts a call still in flight once `graceMs`
 * has passed since the drain was put; with null lifts it, each session parked going on as the same try. The runtime's `drainSessions`,
 * through the engine the program is given: a put with the grace that stands keeps its start, and another grace starts it again.
 * @param given The grace a call in flight is given, in ms, or null to lift the drain.
 */
export const sessionsDrained = (given: { graceMs: number } | null) =>
  Effect.flatMap(EngineService, (e) => asked('drainSessions', e.drainSessions(given)));
