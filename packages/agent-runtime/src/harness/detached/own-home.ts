/**
 * The runner of a detached harness whose walled sessions each run under a home of their own (`HarnessSpec.home`): `detachedOps`, its spawn
 * first handed that home's place and a copy of the harness's sign-in, its release and its forget first taking the session's conversation
 * back into the host's home. What a home holds, and how its sign-in is copied, is the harness's.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { HarnessArgs } from '../args.ts';
import { refusedOsError, RunnerError } from '../error.ts';
import { folderMade, type Watched } from '../handed.ts';
import type { RunnerOps, SpawnRequest } from '../seam.ts';
import { leftRecordOf, takenBackBy, type recordsTakenBy } from '../taken.ts';
import type { DetachedOptions } from './detached-options.ts';
import { detachedOps, endedRun, endedRunsOf, runPathOf, type HarnessSpec } from './detached.ts';
import { ownFolderOf } from './own-folder.ts';

/** The copy of a harness's sign-in its walled sessions read, alone in its folder, as the host keeps it fresh (`harness/handed.ts`). */
export type HandedCopy = {
  /** The copy, whose folder is granted to read. */
  readonly file: string;
  /** Brings the copy up to date, the sign-in refreshed first where due. */
  readonly settled: () => Promise<void>;
  /** How long from `now` until the copy needs the host, none where it does already, null for never. */
  readonly leftMs: (now: number) => number | null;
  /** The harness's own sign-in file, watched so a change of it reaches the copy with no tick. */
  readonly watched: Watched;
};

/** What a harness whose walled sessions have a home of their own says of it. */
export type OwnHome = {
  /** The host's own home, read at every call: kept from every walled session, whatever its harness. */
  readonly host: () => string;
  /** Whether a task says itself which home its sessions run under, so that none is handed to them. */
  readonly named: (config: HarnessArgs | undefined) => boolean;
  /** The copy of the harness's sign-in in the engine's store `root`. */
  readonly signIn: (root: string) => HandedCopy;
  /** Takes an ended session's conversation back into the host's home. */
  readonly taken: ReturnType<typeof recordsTakenBy>;
};

/** A spec with a home. */
type Homed = HarnessSpec & { readonly home: OwnHome };

/**
 * Whether `spec` gives its walled sessions a home of their own.
 * @param spec The harness.
 */
export const hasHome = (spec: HarnessSpec): spec is Homed => spec.home !== undefined;

/**
 * What the ended run whose run file is `run` left for the host to take back (`leftRecordOf`); undefined for no run.
 * @param run The run file of a run that has ended.
 */
export const runRecordOf = (run: ReturnType<typeof endedRun>) => run && leftRecordOf(run, run.nativeId, run.resumeFrom);

/**
 * The runner `ops` of `spec`, its release taking the session's conversation back into the host's folder and removing the session's own,
 * once the inner release has succeeded: nothing of the session runs any more then. A session still at work, which a release leaves alone,
 * is left whole.
 * @param ops The runner.
 * @param spec The harness its runs are of.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param takenBack How the harness has a conversation taken back (`takenBackBy`).
 */
export const withRecordsTaken = (
  { release, ...ops }: RunnerOps,
  spec: HarnessSpec,
  root: string,
  takenBack: ReturnType<typeof takenBackBy>,
) =>
  ({
    ...ops,
    ...(release && {
      release: (session, task) =>
        release(session, task).pipe(
          Effect.tap(() =>
            Effect.suspend(() => takenBack('release', session.sessionId, runRecordOf(endedRun(spec, root, session.sessionId)))),
          ),
        ),
    }),
  }) satisfies RunnerOps as RunnerOps;

/** The refusal of a spawn of `spec` whose copies could not be written under `root`: nothing was started. */
const unhanded = (spec: HarnessSpec, root: string) => (cause: unknown) =>
  new RunnerError({
    verb: 'spawn',
    message: `${spec.name}: what a walled session is started with, the copy of its sign-in and the conversation it resumes, could not be written under ${root}: ${cause instanceof Error ? cause.message : String(cause)}. Make that path a folder the engine can write, then start it again.`,
    ...(refusedOsError(cause) ? { refused: true } : {}),
  });

/**
 * `r` as a session of `spec` is started on it: where the backend walls it, the host's home, the session's own in its run's own folder, and
 * the folder of the copy of its sign-in, brought up to date first; otherwise as it is. The two folders a kept request names are from when
 * it was written, and are worked out again. A task that names its home itself is handed nothing.
 */
const handed = async ({ home, ...spec }: Homed, root: string, walls: boolean, r: SpawnRequest) => {
  const { credentialsFolder: _, sessionFolder: __, ...rest } = r;
  if (!walls || home.named(rest.config)) return rest satisfies SpawnRequest as SpawnRequest;
  const copy = home.signIn(root);
  const credentialsFolder = folderMade(path.dirname(copy.file));
  await copy.settled();
  return {
    ...rest,
    config: { ...rest.config, harnessFolder: home.host() },
    sessionFolder: path.join(ownFolderOf(runPathOf(spec, root, r.name)), spec.name),
    credentialsFolder,
  } satisfies SpawnRequest as SpawnRequest;
};

/**
 * The runner of `spec`, whose walled sessions have a home of their own. A spawn that resumes a conversation first copies back what ended
 * runs of it not released yet still hold, so the session finds all of it; then it is handed its folders, a refresh once sent not cut by an
 * interruption, and is refused where they cannot be written. A session that has ended has its conversation taken back at its release, and
 * before a forget that is not dry.
 * @param spec The detached harness its sessions run on.
 * @param root The runtime's store, whose `runs` folder keeps each harness's runs.
 * @param options The detached runner's own (`DetachedOptions`), whose backend says whether a session is walled.
 */
export const ownHomeOps = (spec: Homed, root: string, options: DetachedOptions = {}) => {
  const takenBack = takenBackBy(spec.name, spec.home.taken);
  const { forget, ...ops } = withRecordsTaken(detachedOps(spec, root, options), spec, root, takenBack);
  const started = (r: SpawnRequest) => {
    const before = r.resumeFrom === undefined ? [] : endedRunsOf(spec, root, r.resumeFrom).map(runRecordOf);
    for (const left of before) if (left !== undefined) spec.home.taken(left, true);
    return handed(spec, root, options.backend?.declared.walls === true, r);
  };
  return {
    ...ops,
    spawn: (r) =>
      Effect.flatMap(Effect.uninterruptible(Effect.tryPromise({ try: async () => started(r), catch: unhanded(spec, root) })), ops.spawn),
    ...(forget && {
      forget: (session, { dry }) =>
        Effect.andThen(
          Effect.suspend(() => (dry ? Effect.void : takenBack('forget', session.name, runRecordOf(endedRun(spec, root, session.name))))),
          forget(session, { dry }),
        ),
    }),
  } satisfies RunnerOps as RunnerOps;
};
