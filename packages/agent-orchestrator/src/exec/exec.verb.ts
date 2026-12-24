/**
 * `nemia exec`: one shell line run in a folder of a run, as a task of the engine on the `command` harness, walled as the run's checks are:
 * the folder written, what the run's place says it needs besides itself, the run's own cache, the network, and no sign-in. A person asks
 * it, and a program of the run's factory, which runs on the host with one and so must not run a branch's code itself. Its output is
 * followed as it grows, then its end; a caller that goes has it stopped. A verb: it asks the run's place, and files and reads through the
 * engine.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect, Option, Schema, Semaphore, Stream } from 'effect';
import type { ExecEnded, ExecStreamName } from 'objects';
import type { ExecRefusal } from '../../contracts/exec-refusal.contract.ts';
import { CHECK_DEADLINE_SECONDS, CHECK_NICENESS } from '../check/index.ts';
import { checkMounts } from '../check/check-mounts/check-mounts.ts';
import { ConditionCaller } from '../condition/condition.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { besideMounts } from '../filed/beside/beside.ts';
import { pauseStands } from '../pause/pause.store.ts';
import { PlaceService } from '../place/place.store.ts';
import { frozenDir, runCache } from '../record/places.store.ts';
import { RunId } from '../record/record.model.ts';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { runNamespace } from '../run-list/index.ts';
import { asked, EngineService, type Engine } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { MOMENTUM } from '../status/status.ts';
import { stopAsked } from '../tick/held.verb.ts';
import { besideHeard } from '../workspace/beside.store.ts';
import { isInstallTask } from '../workspace/index.ts';
import { cacheEnv } from '../workspace/install.verb.ts';
import { execEnd, execReaches, execRefusal, execTaskId, isExecTask, sameTree } from './exec.ts';

/** What a command takes: the run, its line, the folder it runs in and how long it may, and who asks. */
export const ExecInput = Schema.Struct({
  runId: Schema.String,
  command: Schema.String,
  workdir: Schema.optionalKey(Schema.String),
  timeoutSeconds: Schema.optionalKey(Schema.Finite),
  caller: ConditionCaller,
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

/** The refusal `refused` of a command asked in `dir` of the run, with what to do next. */
const refusalOf = (refused: ExecRefusal, run: Run, dir: string) => {
  const at = { kind: 'Run', name: run.id } as const;
  if (refused === 'NotAllowed')
    return new Forbidden({
      details: { ...at, causes: [{ reason: 'NotAllowed' }] },
      message: `Only a person, or a program of the factory ${runNamespace(run.factory)} whose role allows it, runs a command in ${run.id}: a session runs its own in its workspace.`,
    });
  if (refused === 'OutsideRun')
    return new Invalid({
      details: { ...at, causes: [{ reason: 'OutsideRun', field: 'workdir' }] },
      message: `${dir} is no folder of ${run.id}: name its repository's checkout, one of its own worktrees (nemia get runs/${run.id} lists them), or one cut elsewhere of its repository, with --workdir <folder>.`,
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

/** The command filed as the run's next one, once nothing refuses it: its task's id. */
const execFiled = Effect.fnUntraced(function* (given: ExecInput, run: Run) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const { caller } = given;
  const dir = resolved(given.workdir ?? run.workspace);
  const { views } = yield* asked('unfinished', e.unfinished());
  const refused = execRefusal({
    asker: caller.kind === 'user' ? 'person' : caller.holds === 'program' ? 'program' : 'other',
    ownFactory: caller.kind === 'agent' && caller.factory === runNamespace(run.factory),
    reached: yield* reaches(home, run, dir),
    busy: views.some((v) => (isExecTask(v.id) || isInstallTask(v.id)) && !v.state.settled && sameTree(resolved(v.state.cwd ?? ''), dir)),
    paused: pauseStands(home),
  });
  if (refused !== null) return yield* Effect.fail(refusalOf(refused, run, dir));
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
  const cache = runCache(home, run.id);
  fs.mkdirSync(cache, { recursive: true });
  const workflowFiles = run.workflowFiles === undefined ? undefined : frozenDir(home, run.workflowFiles);
  const carriedFiles = run.carriedFiles === undefined ? undefined : frozenDir(home, run.carriedFiles);
  const mounts = checkMounts({
    workspace: dir,
    files: cache,
    reads: [workflowFiles, carriedFiles].filter((p) => p !== undefined),
    granted: besideMounts({ beside, mounted: [], writes: true }),
  }).map((m) => ({ path: m.path, readOnly: m.readOnly, backendOnly: true as const }));
  yield* asked(
    'file',
    e.file({
      id,
      harness: 'command',
      priority: MOMENTUM,
      brief: given.command,
      cwd: dir,
      deadlineSeconds: given.timeoutSeconds ?? CHECK_DEADLINE_SECONDS,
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
        niceness: CHECK_NICENESS,
        mounts,
      },
    }),
  );
  return id;
});

/** What was sent of a command's output so far, by its stream, and when something was last sent. */
type Sent = { readonly stdout: number; readonly stderr: number; readonly at: number; readonly first: boolean };

/** The command `id` followed from its first byte to its end, and stopped where its reader goes before that. */
const followed = (id: string, everyMs: number) =>
  Stream.paginate({ stdout: 0, stderr: 0, at: 0, first: true }, (sent: Sent) =>
    Effect.gen(function* () {
      if (!sent.first) yield* Effect.sleep(everyMs);
      const e = yield* EngineService;
      const { state } = yield* asked('view', e.view(id));
      const whole = (text = '') => (state.settled ? text : text.replace(CUT_CHARACTER, ''));
      const stdout = whole(yield* asked('output', e.output(id, 'stdout')));
      const stderr = whole(yield* asked('output', e.output(id, 'stderr')));
      const pieces: ExecFollowed[] = (
        [
          { kind: 'output', stream: 'stdout', text: stdout.slice(sent.stdout) },
          { kind: 'output', stream: 'stderr', text: stderr.slice(sent.stderr) },
        ] as const
      ).filter((piece) => piece.text !== '');
      if (state.settled) return [[...pieces, { kind: 'ended', end: execEnd(state.attempts.at(-1)) }], Option.none<Sent>()] as const;
      const now = yield* Clock.currentTimeMillis;
      const quiet = pieces.length === 0 && now - sent.at >= QUIET_MS;
      const said: readonly ExecFollowed[] = quiet ? [{ kind: 'output', stream: 'stdout', text: '' }] : pieces;
      const next: Sent = { stdout: stdout.length, stderr: stderr.length, at: said.length ? now : sent.at, first: false };
      return [said, Option.some(next)] as const;
    }),
  ).pipe(
    Stream.ensuring(
      Effect.gen(function* () {
        const e = yield* EngineService;
        if ((yield* asked('view', e.view(id))).state.settled) return;
        yield* stopAsked(e, id);
      }),
    ),
  );

/**
 * One command run in a folder of a run, walled, and followed: refused before anything is filed for a run that is not there (`NotFound`), a
 * line with no word or a time that is no whole number of seconds from 1 (`Invalid`), and for what `execRefusal` says; else its output and
 * then its end, as a stream whose reader's going stops the command.
 * @param given The run, the line, where and how long, and who asks.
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
  const { timeoutSeconds } = given;
  const field = !given.command.trim()
    ? 'command'
    : timeoutSeconds !== undefined && (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1)
      ? 'timeoutSeconds'
      : undefined;
  if (field !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueInvalid', field }] },
        message: `nemia exec ${run.id} takes one shell line, and with --timeout a whole number of seconds from 1.`,
      }),
    );
  const id = yield* FILING.withPermits(1)(execFiled(given, run));
  return followed(id, everyMs);
});
