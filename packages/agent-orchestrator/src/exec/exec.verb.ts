/**
 * `nemia exec`: one shell line run in a folder of a run, as a task of the engine on the `check` harness, walled as the run's checks are:
 * the folder written, what the run's place says it needs besides itself, the run's own cache, the network, and no sign-in. A person asks
 * it, and a program of the run's factory, which runs on the host with one and so must not run a branch's code itself. Its output is
 * followed as it grows, then its end; a caller that goes has it stopped, and one that bounds how long it may wait to start is told what it
 * waited for once that is out. It is admitted ahead of every session that has not started (`EXEC_PRIORITY`), by what a check asks unless it
 * names its own amount, and may start in the memory lent to the checks. A person may give it a key of a Secret of the run's factory as a
 * variable (`env`), and a program one its own definition names now, which a person approved it to hold: the task names the key alone, and
 * the value is asked at its start. A verb: it asks the run's place, and files and reads through the engine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { memoryBytesOf, memoryQuantityRefusal } from 'agent-runtime/vocabulary';
import { Clock, Effect, Option, Schema, Semaphore, Stream } from 'effect';
import { SecretValueFrom, type ExecEnded, type ExecStreamName } from 'objects';
import type { ExecNames, ExecRefusal } from '../../contracts/exec-refusal.contract.ts';
import { CHECK_DEADLINE_SECONDS, CHECK_NICENESS } from '../check/index.ts';
import { checkMounts, commandMount } from '../check/check-mounts/check-mounts.ts';
import { CallerGiven } from '../caller/caller.model.ts';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { besideMounts } from '../filed/beside/beside.ts';
import { admissionWords, type HeldBack } from '../list/list.ts';
import { ENGINE_MOVED, writesPublished } from '../pace/pace.store.ts';
import { pauseStands } from '../pause/pause.store.ts';
import { PlaceService } from '../place/place.store.ts';
import { frozenDir } from '../store-files/paths.store.ts';
import { runCacheMade } from '../store-files/run-files.store.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { runNamespace } from '../run-list/index.ts';
import { asked, EngineService, type Engine } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { EXEC_PRIORITY } from '../status/status.ts';
import { stopAsked } from '../tick/held.verb.ts';
import { besideHeard } from '../workspace/beside.store.ts';
import { isInstallTask } from '../workspace/index.ts';
import type { SecretKey, SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { awaitedUses, secretEnvOf, secretsNamed, type SecretVariable } from '../secret/index.ts';
import { SecretDoor } from '../secret/secret.store.ts';
import { cacheEnv, COMMAND_BESIDE, variableWhy } from '../variables/variable.ts';
import { execEnd, execNext, execReaches, execRefusal, execTaskId, isExecTask, sameTree } from './exec.ts';
import { awaitedKeyFixes } from '../fixes/index.ts';

/**
 * What a command takes: the run, its line, the folder it runs in, how long it may run and wait to start, what it asks of the machine, the
 * keys of Secrets it is given, by variable, and who asks.
 */
export const ExecInput = Schema.Struct({
  runId: Schema.String,
  command: Schema.String,
  workdir: Schema.optionalKey(Schema.String),
  timeoutSeconds: Schema.optionalKey(Schema.Finite),
  startTimeoutSeconds: Schema.optionalKey(Schema.Finite),
  memoryRequest: Schema.optionalKey(Schema.String),
  env: Schema.optionalKey(Schema.Record(Schema.String, SecretValueFrom)),
  caller: CallerGiven,
});
export type ExecInput = typeof ExecInput.Type;

/** One moment of a command followed: a piece of what it printed, by its stream, or its end, after which nothing comes. */
export type ExecFollowed =
  | { readonly kind: 'output'; readonly stream: ExecStreamName; readonly text: string }
  | { readonly kind: 'ended'; readonly end: ExecEnded };

/** How often a command's output is read again while it runs, in ms. */
const FOLLOW_MS = 500;

/** The longest a follow says nothing, in ms: past it an empty piece is sent, so no proxy between takes the stream for dead. */
const QUIET_MS = 10_000;

/** What a character only half printed yet reads as, at the end of a text: it is sent once whole. */
const CUT_CHARACTER = /\u{FFFD}+$/u;

/** One judgement and filing at a time, so two callers never both find a folder free. */
const FILING = Semaphore.makeUnsafe(1);

/** `p` with its links resolved, or as it is where it is not there to resolve. */
const resolved = (p: string) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

/** What a system says of a write to a folder mounted to read. */
const READ_ONLY = /read-only file system/i;

/** Whether `dir` is the checkout of the run's repository, or a folder of it. */
const inCheckout = (run: Run, dir: string) => {
  if (!isRepositoryRun(run)) return false;
  const repo = resolved(run.repo);
  return dir === repo || dir.startsWith(`${repo}${path.sep}`);
};

/** What a line in the checkout is told after its own words, where a write was refused it: its repository's history is only read there. */
const HISTORY_IS_READ =
  "\nnemia exec: in the repository's own checkout a command writes the files and only reads the repository's history. One that commits runs in a worktree: name it with --workdir <folder>.\n";

/** Whether the run reaches `dir` (`execReaches`), its repository asked of the run's place. */
const reaches = Effect.fnUntraced(function* (home: string, run: Run, dir: string) {
  if (!isRepositoryRun(run) || !fs.existsSync(dir)) return false;
  const rooted = yield* (yield* PlaceService).ask('root', { dir });
  if (!('answer' in rooted)) return false;
  const worktrees = resolved(path.join(home, 'worktrees'));
  const root = rooted.answer.root;
  return execReaches({
    dir,
    repo: resolved(run.repo),
    root: root === null ? null : resolved(root),
    worktrees,
    own: path.join(worktrees, run.id),
  });
});

/** The refusal `refused` of a command asked in `dir` of the run, `awaited` the keys it names with no value, with what to do next. */
const refusalOf = (refused: ExecRefusal, run: Run, dir: string, names: ExecNames, awaited: readonly SecretKey[]) => {
  const at = { kind: 'Run', name: run.id } as const;
  if (refused === 'NotAllowed')
    return new Forbidden({
      details: { ...at, causes: [{ reason: 'NotAllowed' }] },
      message:
        names === 'others'
          ? `A command is given a Secret by a person, or by a program of the factory ${runNamespace(run.factory)} whose own definition names that key: name the key in the program's env:, in programs/<name>/program.yaml, ask in ${run.id} without --secret, or have a person ask it.`
          : `Only a person, or a program of the factory ${runNamespace(run.factory)} whose role allows it, runs a command in ${run.id}: a session runs its own in its workspace.`,
    });
  if (refused === 'OutsideRun')
    return new Invalid({
      details: { ...at, causes: [{ reason: 'OutsideRun', field: 'workdir' }] },
      message: `${dir} is no folder of ${run.id}: name its repository's checkout, one of its own worktrees (nemia get runs/${run.id} lists them), or one cut elsewhere of its repository, with --workdir <folder>.`,
    });
  if (refused === 'SecretAwaited')
    return new Conflict({
      details: {
        ...at,
        causes: [{ reason: 'SecretAwaited', field: 'env' }],
        remedies: awaitedKeyFixes(runNamespace(run.factory), awaited),
      },
      message: `No value is set for what the command names: ${awaited.map(({ name, key }) => `${name}/${key}`).join(', ')}. Set it, then ask again.`,
    });
  if (refused === 'Busy')
    return new Conflict({
      details: { ...at, causes: [{ reason: 'Busy' }] },
      message: `A command asked before, or an install, is still at work in ${dir}, a folder of it or one that holds it: ask again once it has ended.`,
    });
  return new Conflict({
    details: { ...at, causes: [{ reason: 'Paused' }] },
    message: 'The store is paused, so the command would not start: nemia resume, then ask again.',
  });
};

/** The tasks of the commands asked in the run `id`, in order: the engine is asked for each number from 1 until it holds none. */
export const execTasks = Effect.fnUntraced(function* (e: Engine, id: string) {
  const ids: string[] = [];
  for (let n = 1; ; n++) {
    const task = execTaskId(id, n);
    if (!(yield* asked('view', e.view(task))).state.brief) return ids;
    ids.push(task);
  }
});

/** Those of the keys `named` of the factory's Secrets that have no value; nothing is read where none is named. */
const keysAwaited = Effect.fnUntraced(function* (factory: string, named: readonly SecretVariable[]) {
  if (named.length === 0) return [];
  const uses = named.map(({ name, key, as }) => ({ name, key, by: { kind: 'Step', name: 'exec', as } }) satisfies SecretUse);
  return awaitedUses(yield* (yield* SecretDoor).secrets.keys(factory), uses) satisfies readonly SecretKey[];
});

/**
 * Whose the keys `named` are: none is named, the program that asks names each in its definition as its factory holds it now, or some
 * other. A program that acts for no factory of its own, or that its factory no longer declares, names none.
 */
const namesOf = Effect.fnUntraced(function* (caller: ExecInput['caller'], named: readonly SecretVariable[]) {
  if (named.length === 0) return 'nothing' satisfies ExecNames;
  if (caller.kind === 'user' || caller.holds !== 'program' || caller.factory === null) return 'others' satisfies ExecNames;
  const programs = (yield* factoryOrNone(caller.factory))?.programs ?? {};
  const own = Object.hasOwn(programs, caller.agent) ? secretsNamed(programs[caller.agent]?.env) : [];
  const all = named.every((one) => own.some((held) => held.name === one.name && held.key === one.key));
  return (all ? 'itsOwn' : 'others') satisfies ExecNames;
});

/** The command filed as the run's next one, once nothing refuses it, the engine woken: its task's id, asking `memory` of the machine. */
const execFiled = Effect.fnUntraced(function* (given: ExecInput, run: Run, memory: string) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const { caller } = given;
  const dir = resolved(given.workdir ?? run.workspace);
  const { views } = yield* asked('unfinished', e.unfinished());
  const named = secretsNamed(given.env);
  const names = yield* namesOf(caller, named);
  const awaited = caller.kind === 'user' || names === 'itsOwn' ? yield* keysAwaited(runNamespace(run.factory), named) : [];
  const refused = execRefusal({
    asker: caller.kind === 'user' ? 'person' : caller.holds === 'program' ? 'program' : 'other',
    ownFactory: caller.kind === 'agent' && caller.factory === runNamespace(run.factory),
    reached: yield* reaches(home, run, dir),
    busy: views.some((v) => (isExecTask(v.id) || isInstallTask(v.id)) && !v.state.settled && sameTree(resolved(v.state.cwd ?? ''), dir)),
    paused: pauseStands(home),
    names,
    awaited: awaited.length > 0,
  });
  if (refused !== null) return yield* Effect.fail(refusalOf(refused, run, dir, names, awaited));
  const notes: string[] = [];
  const beside = yield* besideHeard({ run, notes }, { name: 'exec' }, dir);
  if (!beside)
    return yield* Effect.fail(
      new Conflict({
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'Busy' }] },
        message: `${notes.join('; ')}. Ask for the command again.`,
      }),
    );
  const id = execTaskId(run.id, (yield* execTasks(e, run.id)).length + 1);
  const cache = runCacheMade(home, run.id);
  const workflowFiles = run.workflowFiles === undefined ? undefined : frozenDir(home, run.workflowFiles);
  const carriedFiles = run.carriedFiles === undefined ? undefined : frozenDir(home, run.carriedFiles);
  const mounts = checkMounts({
    workspace: dir,
    files: cache,
    reads: [workflowFiles, carriedFiles].filter((p) => p !== undefined),
    granted: besideMounts({ beside, mounted: [], writes: true }),
  }).map(commandMount);
  yield* asked(
    'file',
    e.file({
      id,
      harness: 'check',
      priority: EXEC_PRIORITY,
      brief: given.command,
      cwd: dir,
      deadlineSeconds: given.timeoutSeconds ?? CHECK_DEADLINE_SECONDS,
      resources: { requests: { memory } },
      config: {
        command: ['sh', '-c', given.command],
        env: {
          WF_RUN: run.id,
          ...(isRepositoryRun(run) ? { WF_BASE_REF: run.baseRef } : {}),
          WF_WORKSPACE: dir,
          ...(workflowFiles === undefined ? {} : { WF_WORKFLOW_FILES: workflowFiles }),
          ...(carriedFiles === undefined ? {} : { WF_CARRIED_FILES: carriedFiles }),
          WF_LABELS: JSON.stringify(run.labels ?? {}),
          ...cacheEnv(cache),
        },
        ...(named.length > 0 && { secretEnv: secretEnvOf(runNamespace(run.factory), given.env).secretEnv }),
        niceness: CHECK_NICENESS,
        mounts,
      },
    }),
  );
  yield* writesPublished([ENGINE_MOVED]);
  return id;
});

/**
 * What was sent of a command's output so far, by its stream, and when something was last sent; whether it was given up on; and what it was
 * last seen waiting for.
 */
type Sent = {
  readonly stdout: number;
  readonly stderr: number;
  readonly at: number;
  readonly first: boolean;
  readonly givenUp: boolean;
  readonly wait: HeldBack | undefined;
};

/** The end of a command taken back before it started, with what it was last seen waiting for. */
const notAdmitted = (wait: HeldBack | undefined) =>
  ({
    reason: 'NotAdmitted',
    exitCode: null,
    message: wait === undefined ? 'waits to be admitted: no pass had judged it yet' : admissionWords(wait),
  }) satisfies ExecEnded;

/** The command `id` asked to stop, and the engine woken, so one that has not started ends at once. */
const stopped = Effect.fnUntraced(function* (e: Engine, id: string) {
  yield* stopAsked(e, id);
  yield* writesPublished([ENGINE_MOVED]);
});

/**
 * The command `id`, filed at `filedAt`, followed from its first byte to its end (`execNext`): taken back where it has not started in
 * `startWithinMs`, null for no bound, and stopped where its reader goes before its end. One in the repository's own `checkout` that failed
 * on a write refused it is told where a command that commits runs (`HISTORY_IS_READ`).
 */
const followed = (id: string, everyMs: number, filedAt: number, startWithinMs: number | null, checkout: boolean) =>
  Stream.paginate({ stdout: 0, stderr: 0, at: 0, first: true, givenUp: false, wait: undefined }, (sent: Sent) =>
    Effect.gen(function* () {
      if (!sent.first) yield* Effect.sleep(everyMs);
      const e = yield* EngineService;
      const { state, waits } = yield* asked('view', e.view(id));
      const wait = waits ?? sent.wait;
      const now = yield* Clock.currentTimeMillis;
      const next = execNext({
        settled: state.settled !== null,
        started: state.attempts.length > 0,
        givenUp: sent.givenUp,
        waitedMs: Math.max(0, now - filedAt),
        startWithinMs,
      });
      if (next === 'giveUp') yield* stopped(e, id);
      const whole = (text = '') => (state.settled ? text : text.replace(CUT_CHARACTER, ''));
      const stdout = whole(yield* asked('output', e.output(id, 'stdout')));
      const stderr = whole(yield* asked('output', e.output(id, 'stderr')));
      const pieces: ExecFollowed[] = (
        [
          { kind: 'output', stream: 'stdout', text: stdout.slice(sent.stdout) },
          { kind: 'output', stream: 'stderr', text: stderr.slice(sent.stderr) },
        ] as const
      ).filter((piece) => piece.text !== '');
      if (next === 'ended' || next === 'notAdmitted') {
        const end = next === 'ended' ? execEnd(state.attempts.at(-1)) : notAdmitted(wait);
        const told: readonly ExecFollowed[] =
          checkout && end.exitCode !== 0 && READ_ONLY.test(stderr) ? [{ kind: 'output', stream: 'stderr', text: HISTORY_IS_READ }] : [];
        return [[...pieces, ...told, { kind: 'ended', end }], Option.none<Sent>()] as const;
      }
      const quiet = pieces.length === 0 && now - sent.at >= QUIET_MS;
      const said: readonly ExecFollowed[] = quiet ? [{ kind: 'output', stream: 'stdout', text: '' }] : pieces;
      const givenUp = sent.givenUp || next === 'giveUp';
      const kept: Sent = { stdout: stdout.length, stderr: stderr.length, at: said.length ? now : sent.at, first: false, givenUp, wait };
      return [said, Option.some(kept)] as const;
    }),
  ).pipe(
    Stream.ensuring(
      Effect.gen(function* () {
        const e = yield* EngineService;
        if ((yield* asked('view', e.view(id))).state.settled) return;
        yield* stopped(e, id);
      }),
    ),
  );

/** Whether a time given is one a command takes, or none: a whole number of seconds from 1. */
const isTime = (seconds: number | undefined) => seconds === undefined || (Number.isInteger(seconds) && seconds >= 1);

/** The field of `given` a command cannot be filed with, and what it takes there; undefined where every one reads. */
const misgiven = (given: ExecInput, limit: string | undefined) => {
  if (!given.command.trim()) return { field: 'command', takes: 'takes one shell line' };
  if (!isTime(given.timeoutSeconds)) return { field: 'timeoutSeconds', takes: 'takes a whole number of seconds from 1 with --timeout' };
  if (!isTime(given.startTimeoutSeconds))
    return { field: 'startTimeoutSeconds', takes: 'takes a whole number of seconds from 1 with --start-timeout' };
  for (const [name, value] of Object.entries(given.env ?? {})) {
    const refused = variableWhy(name, value, COMMAND_BESIDE);
    if (refused !== undefined) return { field: `env.${name}`, takes: `is given --secret ${name}, which ${refused.replace(/\.$/, '')}` };
  }
  if (given.memoryRequest === undefined) return undefined;
  const why = memoryQuantityRefusal(given.memoryRequest);
  if (why !== undefined)
    return { field: 'memoryRequest', takes: `takes a Kubernetes quantity, such as 1Gi, with --memory-request: ${why}` };
  if (limit === undefined || (memoryBytesOf(given.memoryRequest) ?? 0) <= (memoryBytesOf(limit) ?? Infinity)) return undefined;
  return {
    field: 'memoryRequest',
    takes: `asks at most what it may hold, and --memory-request ${given.memoryRequest} is above WF_MEMORY_LIMIT=${limit}: ask ${limit} or less, or raise WF_MEMORY_LIMIT`,
  };
};

/**
 * One command run in a folder of a run, walled, and followed: refused before anything is filed for a run that is not there (`NotFound`), a
 * line with no word, a variable no command is given, a time that is no whole number of seconds from 1 or a memory request that does not
 * read or is above the daemon's limit
 * (`Invalid`), and for what `execRefusal` says; else its output and then its end, as a stream whose reader's going stops the command.
 * @param given The run, the line, where, how long it may run and wait to start, what it asks of the machine, and who asks.
 * @param everyMs How long to wait between two reads of its output, in ms, `FOLLOW_MS` when absent.
 */
export const execIn = Effect.fn('execIn')(function* (given: ExecInput, everyMs: number = FOLLOW_MS) {
  const door = yield* RunDoor;
  const run = yield* door.runs.find(RunId.read(given.runId));
  if (run === undefined)
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: given.runId },
        message: `no such run: ${given.runId}. nemia exec takes a run by its id, as nemia get runs lists it.`,
      }),
    );
  const wrong = misgiven(given, yield* setting('memoryLimit'));
  if (wrong !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueInvalid', field: wrong.field }] },
        message: `nemia exec ${run.id} ${wrong.takes}.`,
      }),
    );
  const memory = given.memoryRequest ?? (yield* setting('checkMemoryRequest'));
  const id = yield* FILING.withPermits(1)(execFiled(given, run, memory));
  const within = given.startTimeoutSeconds;
  const checkout = inCheckout(run, resolved(given.workdir ?? run.workspace));
  return followed(id, everyMs, yield* Clock.currentTimeMillis, within === undefined ? null : within * 1000, checkout);
});
