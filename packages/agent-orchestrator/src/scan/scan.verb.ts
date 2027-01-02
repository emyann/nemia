/**
 * The scan of what Nemia's work fills outside the store: started (`scanStarted`), stopped (`scanStopped`) and read (`scanNow`). A scan is
 * a fiber of the app that started it (`ScanFiber`), which gathers the folders, runs a thread that reads them (`scan-worker.verb.ts`), and
 * writes how far it is once a second. Nothing of where it stands is kept in memory: the file is its whole state (`scan.store.ts`).
 *
 * It sizes the volumes of the factories, the runtime's own store and the command line's cache, those outside the store. A harness's own
 * folder is the person's: it bounds the walk, where the runtime says it is, both moved by its variable and under the home.
 *
 * No path a scan reads is read on this thread, and nobody here waits on the one that does: a read of it may never come back, off a
 * network mount that is gone, so a stop is written, the thread told to end, and the answer given at once.
 */
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { Cause, Context, DateTime, Effect, FiberHandle, Layer } from 'effect';
import { clientCacheIn } from 'objects';
import { type Env, setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { identify, thisProcess } from '../daemon/daemon.store.ts';
import { fromThrow } from '../door/door.store.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { factoryVolumesNamed } from '../factory/volume/index.ts';
import { harnessHomes } from '../runtime-client.ts';
import type { FolderAsked, ScanAsked, ScanCounts, ScannedFolder, ScanSaid } from './scan-folder.ts';
import { scanEnded, scanSpoke, scanStanding, scanUnread, startScan, stopScan, type ScanEnding } from './scan.store.ts';

/** The program a scan's thread runs, by its path. */
const PROGRAM = new URL('./scan-worker.verb.ts', import.meta.url);

/** How often a scan writes how far it is. */
const SPEAKS_EVERY = '1 second';

/** The most memory a scan's thread may hold, in MB: it keeps a number for each file of several names. */
const HEAP_MB = 512;

/** The one scan an app runs: its fiber, the environment the folders are found by, and the program of its thread. */
export class ScanFiber extends Context.Service<
  ScanFiber,
  { readonly fiber: FiberHandle.FiberHandle<void, never>; readonly env: Env; readonly program: URL }
>()('orchestrator/ScanFiber') {}

/**
 * The service an app runs its scan with, one an app: a scan at work as the app closes is ended, and said so.
 * @param env The environment the harnesses' folders and the command line's cache are found by, as `process.env` holds it.
 * @param program The program of the scan's thread; a test gives one that never answers.
 */
export const scanFiberLayer = (env: Env, program = PROGRAM) =>
  Layer.effect(ScanFiber)(Effect.map(FiberHandle.make<void, never>(), (fiber) => ScanFiber.of({ fiber, env, program })));

const nowDate = Effect.map(DateTime.now, DateTime.toDateUtc);

/** What a scan is asked: the folders, what bounds it, and the factories whose record does not read. */
const gathered = Effect.fnUntraced(function* (store: string, env: Env) {
  const listed = yield* listedAt(store);
  const home = os.homedir();
  const volumes = listed.flatMap((factory) =>
    'error' in factory
      ? []
      : factoryVolumesNamed(factory).map(
          (volume) =>
            ({
              kind: 'Volume',
              path: path.resolve(volume.path),
              mounts: [{ factory: factory.name, volume: volume.name, readOnly: volume.readOnly }],
            }) satisfies FolderAsked,
        ),
  );
  const tools: FolderAsked[] = [
    { kind: 'Runtime', path: yield* setting('engineStore'), mounts: [] },
    { kind: 'Client', path: clientCacheIn(env, env.HOME || home), mounts: [] },
  ];
  const harnesses = [...harnessHomes(env), ...harnessHomes({})].map(({ folder }) => path.resolve(folder));
  return {
    asked: { folders: [...volumes, ...tools], store, home, harnesses } satisfies ScanAsked,
    factoriesUnread: listed.flatMap((factory) => ('error' in factory ? [factory.name] : [])),
  };
});

/** The thread of a scan, with nothing of this process but its memory: no environment, no flag, no output, and no hold on its end. */
const threadOn = (program: URL, asked: ScanAsked) => {
  const thread = new Worker(program, {
    workerData: asked,
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: HEAP_MB },
  });
  thread.unref();
  return thread;
};

/** What `thread` found, each count it says on the way handed to `heard`. */
const foundBy = (thread: Worker, heard: (counts: ScanCounts) => void) =>
  Effect.callback<readonly ScannedFolder[], unknown>((resume) => {
    thread.on('message', ({ counts, found }: ScanSaid) => {
      heard(counts);
      if (found !== undefined) resume(Effect.succeed(found));
    });
    thread.once('error', (err) => resume(Effect.fail(err)));
    thread.once('exit', (code) => resume(Effect.fail(new Error(`its thread ended with ${code} and no answer`))));
  });

/** Why a scan failed, as a person reads it. */
const failedWords = (cause: Cause.Cause<unknown>) => {
  const err = Cause.squash(cause);
  if ((err as { code?: unknown } | null)?.code === 'ERR_WORKER_OUT_OF_MEMORY')
    return `The scan ran out of memory: it may hold ${HEAP_MB} MB.`;
  return `The scan could not go on: ${err instanceof Error ? err.message : String(err)}`;
};

/** The scan `id` from its folders to its end, which it writes: what it found, why it failed, or that Nemia stopped. It fails never. */
const scanRun = (store: string, id: string, { env, program }: Pick<ScanFiber['Service'], 'env' | 'program'>) => {
  let counts: ScanCounts = { names: 0, folders: { read: 0, total: 0 } };
  const ended = (ending: ScanEnding) =>
    Effect.flatMap(nowDate, (now) => Effect.try({ try: () => scanEnded(store, id, counts, ending, now), catch: (err) => err }));
  const failed = (message: string) =>
    ended({ message }).pipe(Effect.catchCause((cause) => Effect.logWarning(`the end of a scan was not written: ${Cause.pretty(cause)}`)));
  const spoken = Effect.gen(function* () {
    for (;;) {
      yield* Effect.sleep(SPEAKS_EVERY);
      const now = yield* nowDate;
      if (!(yield* Effect.try({ try: () => scanSpoke(store, id, counts, now), catch: (err) => err }))) return undefined;
    }
  });
  return Effect.gen(function* () {
    const { asked, factoriesUnread } = yield* gathered(store, env);
    const folders = yield* Effect.acquireUseRelease(
      Effect.try({ try: () => threadOn(program, asked), catch: (err) => err }),
      (thread) =>
        Effect.raceFirst(
          foundBy(thread, (heard) => (counts = heard)),
          spoken,
        ),
      (thread) => Effect.sync(() => void thread.terminate()),
    );
    if (folders !== undefined) yield* ended({ folders, factoriesUnread });
  }).pipe(
    Effect.onInterrupt(() => failed('Nemia stopped while the scan ran. Start it again.')),
    Effect.catchCause((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : failed(failedWords(cause)))),
  );
};

/** Where the last scan of what Nemia fills outside the store stands, and what the last whole one found: one read of its file. */
export const scanNow = Effect.fn('scanNow')(function* () {
  return scanStanding(yield* StoreRoot, yield* nowDate, identify);
});

/** Starts a scan of what Nemia fills outside the store, or starts none where one runs, and answers the scan as it then stands. */
export const scanStarted = Effect.fn('scanStarted')(function* () {
  const store = yield* StoreRoot;
  const scans = yield* ScanFiber;
  if (scanUnread(store)) yield* Effect.logWarning('the last scan of the disk did not read: the next one writes over it');
  const id = startScan(store, yield* nowDate, thisProcess(), identify);
  if (id !== undefined) yield* FiberHandle.run(scans.fiber, scanRun(store, id, scans));
  return yield* scanNow();
}, Effect.uninterruptible);

/** Stops the scan that runs, in whichever process, and answers it stopped. Refuses (`NotFound`) where none runs. */
export const scanStopped = Effect.fn('scanStopped')(function* () {
  const store = yield* StoreRoot;
  const now = yield* nowDate;
  yield* fromThrow(() => stopScan(store, now, identify));
  yield* FiberHandle.clear((yield* ScanFiber).fiber);
  return yield* scanNow();
}, Effect.uninterruptible);
