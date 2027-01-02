/**
 * The daemon's measure of what the store takes on the disk: one sweep (`diskOnce`) asks the runtime what it keeps by task, lists the
 * store's root, walks it in bursts, and says what each part holds, by factory where a part is kept by run or by task, what did not
 * read, what is free, and the runs that hold the most; `disk` is the loop the daemon forks. A verb: it reads the disk and the
 * engine on every sweep and decides on nothing it remembers.
 */
import { paced, whyOf } from '../pace/paced.verb.ts';
import { runNamespace } from '../run-list/index.ts';
import { Clock, Effect, Metric, type Duration } from 'effect';
import { RunDoor } from '../runs/runs.store.ts';
import { GIT_NAME, metIn, type FolderMeasure } from '../store-files/index.ts';
import type { Holders, Transcript } from '../store-files/folders.store.ts';
import { rootSpan } from '../meter/meter.verb.ts';
import { runTasks } from '../record/record.ts';
import { EngineService, HARNESSES, tried, type KeptReport } from '../runtime-client.ts';
import { walk, type Tell } from '../forget/prune/freed.store.ts';
import type { Answered } from '../forget/prune/prune.ts';
import { committedLines } from '../feed/feed.verb.ts';
import { importedJudged, importedRemoved, importedSeen, stateLeftSaid } from '../store-files/imported-folder.store.ts';
import { importedRoot } from '../store-files/paths.store.ts';
import { straysSettled, type StoreMet, type StraysMemory } from '../store-files/strays.verb.ts';
import { storeFree, storeRoots } from './disk.store.ts';
import {
  entryKey,
  entryOf,
  kindAt,
  foldersOf,
  kindsOf,
  largestOf,
  mayStray,
  placeAt,
  placeIn,
  readingOf,
  unreadByPart,
  runOf,
  vanished,
  withKept,
  diskWalked,
  type DiskReading,
  type DiskRoot,
  type DiskRun,
} from './disk.ts';
import { StoreRoot } from '../config/root.store.ts';

/** The sweep's pace, which no caller shortens: the disk moves slowly, and a sweep walks the whole store. */
export const DISK_EVERY: Duration.Input = '10 minutes';

/**
 * How long a tally kept of a root of a run at rest answers for it, in milliseconds, whatever its stamp says: the backstop for what no
 * write of the store reports, files a process writes under the run's folders. A resting run's roots are walked again when its stamp
 * moves, and else after this.
 */
export const DISK_REST_EVERY = 60 * 60 * 1000;

/**
 * The metrics of the store's disk, in the registry of whoever runs the sweep: the bytes a kind of a part holds (`disk.bytes`, by `part`
 * and `kind`, `DISK_KINDS`, and by `factory` where the part is kept by run or by task: `worktrees`, `runs`, `engine` and `sessions`),
 * the names that did not read and are in no byte (`disk.unread`, by `part`), and the bytes free on the file system that holds the
 * store and its size (`disk.free`, `disk.size`). `sessions` is what the harnesses keep: the records of sessions in the store
 * (`harness-records`) and the rest of each factory's harness folder (`harness`, `factories/<factory>/harness`), which the walk reads and
 * the records are taken off, so no byte is counted twice; and the records in the harness folder of the machine's user (`home-records`),
 * outside the store, perhaps on another file system than the two describe.
 */
export const DISK_METRICS = {
  bytes: Metric.gauge('disk.bytes', { description: 'the bytes a kind of a part of the store holds on disk, as the last sweep read them' }),
  unread: Metric.gauge('disk.unread', { description: 'the names of a part of the store the last sweep could not read' }),
  free: Metric.gauge('disk.free', { description: 'the bytes free on the file system that holds the store' }),
  size: Metric.gauge('disk.size', { description: 'the size in bytes of the file system that holds the store' }),
};

/** The span each of the largest runs is traced as by a sweep, its name the one a dashboard reads. */
export const DISK_SPAN = 'disk.run';

/** The keys a large run's span carries beside its factory: the run and its bytes, neither of which a metric is kept by. */
export const DISK_SPAN_KEYS = ['run', 'value'] as const;

/**
 * What the sweeps of one daemon remember: the label sets of `disk.bytes` they said (`said`), so one that is gone is said at zero, and
 * what each root of a run at rest read when it was last walked, with the stamp of its run and the time (`tallies`, by path), which
 * a later sweep answers the root from while the stamp stands (`diskWalked`); and what was last handed of the folders of each run
 * (`handed`), so what has not changed is not handed again; and what is remembered of the strays (`strays`). Lost at a restart, every root
 * is walked again.
 */
export type DiskMemory = { said: Set<string>; tallies: Map<string, DiskTally>; handed: Map<string, string>; strays: StraysMemory };

/**
 * What one walk read of one root, kept with the stamp of its run and when it was walked: `bytes`, `kinds`, `unread` and `read` as
 * `Walked` has them, and the `folders` of its run in it (`foldersOf`).
 */
type DiskTally = {
  readonly path: string;
  readonly stamp: string | null;
  readonly at: number;
  readonly bytes: number;
  readonly kinds: Record<string, number> | undefined;
  readonly folders: Folders;
  readonly unread: number;
  readonly read: boolean;
};

/** What a walk read of the folders of a run, by `<kind>/<name>`, null for one a name of which did not read. */
type Folders = ReadonlyMap<string, FolderMeasure | null>;

/** What a daemon's sweeps remember when it starts: nothing. */
export const freshDiskMemory = () =>
  ({
    said: new Set(),
    tallies: new Map(),
    handed: new Map(),
    strays: { askedAt: null, unlisted: false, unnamed: new Set() },
  }) satisfies DiskMemory as DiskMemory;

/** What one sweep answers: the reading, the runs it named, and what the walk cost, the names it read and the bursts it yielded. */
type Measured = { reading: DiskReading; largest: DiskRun[]; names: number; bursts: number };

/** `value` into `disk.bytes` for the part, kind and factory `key` names (`entryKey`), a key of no kind its part's own (`kindAt`). */
const bytesSaid = (key: string, value: number) => {
  const { part, kind = kindAt(part), factory } = entryOf(key);
  return factory === undefined
    ? Metric.update(Metric.withAttributes(DISK_METRICS.bytes, { part, kind }), value)
    : Metric.update(Metric.withAttributes(DISK_METRICS.bytes, { part, kind, factory }), value);
};

/**
 * The reading into the gauges (`DISK_METRICS`): each entry that holds bytes, each part's unread names, the room free and the size; and
 * each label set said before that the reading has no bytes of (`vanished`) at zero, once, since a gauge keeps its last value.
 */
const gauged = Effect.fnUntraced(function* (reading: DiskReading, memory: DiskMemory) {
  for (const key of vanished(memory.said, reading.entries)) {
    yield* bytesSaid(key, 0);
    memory.said.delete(key);
  }
  for (const entry of reading.entries) {
    if (entry.bytes === undefined) continue;
    yield* bytesSaid(entryKey(entry), entry.bytes);
    memory.said.add(entryKey(entry));
  }
  for (const { part, unread } of unreadByPart(reading.entries))
    yield* Metric.update(Metric.withAttributes(DISK_METRICS.unread, { part }), unread);
  yield* Metric.update(DISK_METRICS.free, reading.free);
  yield* Metric.update(DISK_METRICS.size, reading.size);
});

/** One of the largest runs into a span of its own (`DISK_SPAN`), a root of no length at `at`, with its factory where it has one. */
const named = (run: DiskRun, at: string) =>
  rootSpan(
    DISK_SPAN,
    at,
    at,
    { run: run.run, value: run.bytes } satisfies Record<(typeof DISK_SPAN_KEYS)[number], string | number>,
    run.factory === undefined ? {} : { factory: run.factory },
  );

/** The kind a task's output is: a check's where the task was filed on the checks' harness (`HARNESSES.check`), else a session's. */
const outputKind = (harness: string | undefined) => (harness === HARNESSES.check.name ? 'check-output' : 'session-output');

/** The bytes of a task's records in the store (`handed`) and outside it (`home`), each absent where it has none there. */
const recordsApart = ({ records, sessions = [] }: KeptReport['tasks'][number]) => {
  if (records === undefined) return {};
  const inStore = sessions.filter((session) => session.place === 'Handed');
  const handed = inStore.reduce((sum, session) => sum + session.bytes, 0);
  return {
    ...(inStore.length > 0 ? { handed } : {}),
    ...(inStore.length < sessions.length || sessions.length === 0 ? { home: records - handed } : {}),
  };
};

/**
 * What the runtime answered of each task, as the pure half takes it: its journal, bodies, output (`outputKind`) and files as the
 * kinds of `engine`, and its records by whose folder they are in: one handed to a harness, in the store, or another, outside it.
 */
const keptOf = (report: KeptReport) =>
  report.tasks.map((task) => ({
    taskId: task.taskId,
    engine: {
      journals: task.journal,
      bodies: task.bodies,
      [outputKind(task.harness)]: task.output,
      'session-files': task.files,
    },
    ...recordsApart(task),
    unread: task.unread?.length ?? 0,
  }));

/**
 * What the runtime keeps by task, asked once (`kept`), or undefined where the ask failed: the sweep then says the engine whole and the
 * sessions unread, and measures the rest.
 */
const keptAsked = Effect.gen(function* () {
  const e = yield* EngineService;
  return yield* e.kept().pipe(Effect.catch(() => Effect.succeed(undefined)));
});

/**
 * The transcripts the runtime found of each run in a folder a harness was handed, by run, a session counted in another task left to it. A
 * run one of whose tasks did not read whole has null: what is not named of it may be there all the same.
 */
const transcriptsOf = (report: KeptReport, runOfTask: Holders['runOfTask']) => {
  const byRun = new Map<string, Transcript[] | null>();
  for (const { taskId, sessions = [], unread } of report.tasks) {
    const run = runOfTask.get(taskId);
    if (run === undefined) continue;
    const held = byRun.has(run) ? byRun.get(run) : [];
    const found = sessions.filter((one) => one.place === 'Handed' && one.countedIn === undefined);
    byRun.set(
      run,
      held == null || unread !== undefined
        ? null
        : [...held, ...found.map(({ sessionId, bytes }) => ({ session: sessionId, task: taskId, size: bytes }))],
    );
  }
  return byRun;
};

/** What a sweep read of the folders of the runs, for `foldersHanded`. */
type FoldersRead = {
  readonly holders: Holders;
  readonly resting: ReadonlySet<string>;
  /** What was read of each run's folders, off the walk or off a tally. */
  readonly folders: ReadonlyMap<string, Folders>;
  /** The runs a root of which was walked in this sweep. */
  readonly walked: ReadonlySet<string>;
  /** The transcripts by run, or undefined where the runtime did not answer. */
  readonly transcripts: ReturnType<typeof transcriptsOf> | undefined;
};

/**
 * What a sweep has to say of the folders of the run `id`: undefined where it read none of them and no row says one is
 * there, which a look would then say gone. */
const saidOf = ({ holders, resting, folders, transcripts }: FoldersRead, id: string) => {
  const rests = resting.has(id);
  const sizes: Folders = (rests ? folders.get(id) : undefined) ?? new Map();
  const named = transcripts === undefined ? null : (transcripts.get(id) ?? (transcripts.has(id) ? null : []));
  const kept = named?.map((one) => (rests ? one : { ...one, size: null })) ?? null;
  const hasNone = sizes.size === 0 && (kept ?? []).length === 0 && holders.runs.get(id)?.folders !== true;
  return hasNone ? undefined : { sizes, transcripts: kept };
};

/**
 * What the sweep read of each run's folders handed to the layer that keeps their rows (`products.measured`), a run at a time: the sizes of
 * a run at rest, and the transcripts of any. A run handed the same before, none of whose roots was walked again, is passed over. One whose
 * rows could not be written is said, and its roots are walked again by the next sweep; it stops no other.
 */
const foldersHanded = Effect.fnUntraced(function* (memory: DiskMemory, read: FoldersRead) {
  const { products } = yield* RunDoor;
  const { runs } = read.holders;
  for (const id of memory.handed.keys()) if (!runs.has(id)) memory.handed.delete(id);
  for (const [id, { stamp }] of runs) {
    const said = saidOf(read, id);
    if (said === undefined) continue;
    const handed = JSON.stringify([[...said.sizes], said.transcripts]);
    if (memory.handed.get(id) === handed && !(read.resting.has(id) && read.walked.has(id))) continue;
    yield* Effect.suspend(() => products.measured(id, { stamp, ...said })).pipe(
      Effect.andThen(Effect.sync(() => memory.handed.set(id, handed))),
      Effect.catchCause((cause) => {
        memory.handed.delete(id);
        return Effect.logWarning(
          `the sizes of the folders of ${id} could not be kept, and are read again by the next sweep: ${whyOf(cause)}`,
        );
      }),
    );
  }
});

/** The end of the key of the closeouts of a run's checks, which a walk meets by run in one folder of the store. */
const CLOSEOUTS = 'check-closeouts/';

/** What was read of the folders of each run, over its roots: those met under a root of its own, and the closeouts of its checks. */
const foldersByRun = (roots: readonly DiskRoot[], read: readonly Folders[], owner: (root: DiskRoot) => string | undefined) => {
  const byRun = new Map<string, Map<string, FolderMeasure | null>>();
  const add = (run: string, key: string, measure: FolderMeasure | null) => {
    const folders = byRun.get(run) ?? new Map<string, FolderMeasure | null>();
    byRun.set(run, folders.set(key, measure));
  };
  for (const [k, root] of roots.entries())
    for (const [key, measure] of read[k] ?? []) {
      const run = key.startsWith(CLOSEOUTS) ? key.slice(CLOSEOUTS.length) : owner(root);
      if (run !== undefined) add(run, key.startsWith(CLOSEOUTS) ? CLOSEOUTS : key, measure);
    }
  return byRun;
};

/** What a sweep read, for what it met to be handed on. */
type SweptStore = {
  readonly holders: Holders;
  readonly resting: ReadonlySet<string>;
  readonly roots: readonly DiskRoot[];
  readonly walking: readonly DiskRoot[];
  readonly read: { readonly bytes: readonly number[]; readonly unread: readonly number[]; readonly read: readonly boolean[] };
  readonly met: ReturnType<typeof metIn>;
};

/**
 * What the sweep met, as the step that makes the files and their rows agree takes it: each run at rest whose own folder was walked now and
 * read whole, and each that keeps files and has no folder any more; and the names no row named as the sweep began.
 */
const straysMet = Effect.fnUntraced(function* ({ holders, resting, roots, walking, read, met }: SweptStore) {
  const { products } = yield* RunDoor;
  const own = roots.flatMap((root) => (root.part === 'runs' && root.name !== undefined && holders.runs.has(root.name) ? [root.name] : []));
  const there = new Set(own);
  const walked = new Set(walking);
  const whole = roots.filter(
    (root, k) => root.part === 'runs' && walked.has(root) && read.read[k] === true && read.unread[k] === 0 && resting.has(root.name ?? ''),
  );
  const listed = there.size > 0 || holders.runs.size === 0;
  const folderless = listed ? yield* products.keepers([...resting].filter((id) => !there.has(id))) : [];
  const bytesOf = new Map(roots.map((root, k) => [root.path, read.bytes[k] ?? 0]));
  const sizeOf = new Map(
    roots.flatMap((root) => (root.name === undefined ? [] : [[`${root.part}/${root.name}`, bytesOf.get(root.path) ?? 0] as const])),
  );
  return {
    listed,
    bytes: read.bytes.reduce((sum, bytes) => sum + bytes, 0),
    runs: [...whole.flatMap((root) => root.name ?? []), ...folderless].flatMap((id) => {
      const stamp = holders.runs.get(id)?.stamp;
      return stamp === undefined ? [] : [{ id, stamp, files: met.files.get(id) ?? new Map<string, never>() }];
    }),
    checkouts: met.checkouts,
    names: met.names
      .filter(({ kind, name }) => (kind === 'check-closeout' ? !holders.runOfTask.has(name) : !holders.runs.has(name)))
      .map((one) =>
        one.kind === 'check-closeout' || one.kind === 'upload'
          ? one
          : { ...one, size: sizeOf.get(`${one.kind === 'run-folder' ? 'runs' : 'worktrees'}/${one.name}`) ?? null },
      ),
  } satisfies StoreMet;
});

/** What the walk of the store's roots reads: which root of no part said apart is asked, whose it is and whether its run is at rest. */
const rootsAsked = (
  roots: readonly DiskRoot[],
  owner: (root: DiskRoot) => string | undefined,
  holders: Holders,
  resting: ReadonlySet<string>,
) =>
  roots
    .filter((root) => root.own === undefined)
    .map((root) => {
      const run = owner(root) ?? null;
      const stamp = run === null ? null : (holders.runs.get(run)?.stamp ?? null);
      return { path: root.path, run, stamp, atRest: run !== null && resting.has(run) };
    });

/** What a sweep reads of the store's roots: each walked again, or answered from the tally its last walk kept. It keeps the next one's. */
const rootsRead = Effect.fnUntraced(function* (
  memory: DiskMemory,
  roots: readonly DiskRoot[],
  asked: ReturnType<typeof rootsAsked>,
  runOfTask: Holders['runOfTask'],
  tell: Tell,
) {
  const now = yield* Clock.currentTimeMillis;
  const toWalk = new Set(diskWalked(asked, [...memory.tallies.values()], now, DISK_REST_EVERY));
  const walking = roots.filter((root) => root.own === undefined && toWalk.has(root.path));
  const walked = yield* walk(
    walking.map((root) => root.path),
    { kinds: walking.map(placeAt), kindIn: (place, name) => placeIn(place, name, runOfTask) },
    tell,
  );
  const found = new Map(
    walking.map((root, at) => [
      root.path,
      {
        bytes: walked.bytes[at] ?? 0,
        kinds: kindsOf(walked.kinds[at] ?? {}),
        folders: foldersOf(walked.files[at] ?? {}),
        unread: walked.unread[at] ?? 0,
        read: walked.read[at] ?? false,
      },
    ]),
  );
  const held = roots.map((root) => found.get(root.path) ?? (root.own === undefined ? memory.tallies.get(root.path) : undefined));
  const tallies = asked.flatMap(({ path, run, stamp, atRest }) => {
    const one = found.get(path);
    if (one === undefined) return memory.tallies.get(path) ?? [];
    return run !== null && atRest ? { path, stamp, at: now, ...one } : [];
  });
  memory.tallies.clear();
  for (const tally of tallies) memory.tallies.set(tally.path, tally);
  return {
    read: {
      bytes: roots.map((root, k) => held[k]?.bytes ?? root.own ?? 0),
      kinds: held.map((one) => one?.kinds),
      folders: held.map((one) => one?.folders ?? (new Map() satisfies Folders)),
      unread: held.map((one) => one?.unread ?? 0),
      read: held.map((one) => one?.read ?? true),
    },
    walking,
    names: walked.names,
    bursts: walked.bursts,
  };
});

/** What the store's folder of old files comes to as `importedJudged` decides, its feed line told to what follows the feed. */
const importedTold = Effect.fnUntraced(function* (bytes: number) {
  const home = yield* StoreRoot;
  const { fate, said } = yield* importedJudged(home, importedSeen(home), bytes);
  if (said !== undefined) yield* committedLines(said);
  return fate;
});

/**
 * The folder of old files earlier releases moved aside as this sweep finds it: said, left, or removed once its notice is over, off the
 * event loop, and then said removed. `bytes` is what the sweep's walk read it takes. First the old files the upgrade could not take in
 * are said, once.
 */
const importedSettled = Effect.fn('importedSettled')(function* (bytes: number) {
  const home = yield* StoreRoot;
  const left = yield* stateLeftSaid(home);
  if (left !== undefined) yield* committedLines(left);
  if ((yield* importedTold(bytes)) !== 'remove') return;
  yield* Effect.promise(() => importedRemoved(home));
  yield* importedTold(bytes);
});

/**
 * One sweep over the store, given the runs the latest pass answered (`answers`) and what this daemon's sweeps remember (`memory`):
 *
 * - whose each run is, its stamp, and the run of each task are read off the rows (`products.holders`), since the answers hold the runs in
 *   play alone: a run is at rest where its row says finished or closed, or where the pass found it so. The answers say it for a run the
 *   rows do not have;
 * - the runtime is asked what it keeps by task (`keptAsked`), each task its run's factory's, or the default factory's: the
 *   engine's folder is said by factory, what belongs to no run answered left in the part alone, and the records of its sessions are of
 *   the part `sessions`, those in the store taken off the folder that holds them (`withKept`); a runtime that keeps no record of a session
 *   answers none, and none is said;
 * - the store's root is listed (`storeRoots`, or `given` where a caller listed it), each name under a part kept by run a root of its own;
 * - the roots to walk are those of no run, of a run at work, or whose run's stamp moved since the root was walked or
 *   whose tally is `DISK_REST_EVERY` old (`diskWalked`); a root of a run at rest that has not moved is answered from the tally its last
 *   walk kept, and no folder of it is listed;
 * - those roots are walked in one walk (`walk`), a burst of names at a time, so a file with two names in the store is counted once, and
 *   one with a name outside it not at all, each name of its place (`placeIn`) from its root's (`placeAt`),
 *   which says its kind and the folder of a run it is of;
 * - each root of a run answered is its factory's, or the default factory's; a name of no run answered is its part's alone;
 * - the reading goes into the gauges (`DISK_METRICS`), and each of the largest runs into a span (`DISK_SPAN`), which may carry a run;
 * - what was read of each run's folders is handed to the layer that keeps their rows (`foldersHanded`), so one walk serves both.
 *
 * A name that does not read is counted unread and in no byte, and an entry none of whose roots read has no bytes: never zero.
 * Level-triggered: a sweep reads what moved again, and a restart reads every root once. A file hardlinked between a root walked and one
 * answered from its tally counts in neither, so the reading stays a floor (`walk`).
 *
 * Dies of what `storeRoots` or `storeFree` threw: a store whose root does not read has no reading.
 *
 * @returns The reading, the runs named, and the walk's cost.
 */
export const diskOnce = Effect.fn('diskOnce')(function* (answers: readonly Answered[], memory: DiskMemory, given?: readonly DiskRoot[]) {
  const home = yield* StoreRoot;
  const report = yield* keptAsked;
  const holders = yield* (yield* RunDoor).products.holders();
  const roots = given ?? (yield* tried(() => storeRoots(home)));
  const factories = new Map([
    ...answers.map((a) => [a.run.id, runNamespace(a.run.factory)] as const),
    ...[...holders.runs].map(([id, { factory }]) => [id, factory] as const),
  ]);
  const runs = { ids: new Set(factories.keys()), factoryOf: (id: string) => factories.get(id) };
  const resting = new Set([
    ...answers.filter((a) => a.feed.atRest === true).map((a) => a.run.id),
    ...[...holders.runs].flatMap(([id, { atRest }]) => (atRest ? [id] : [])),
  ]);
  const owner = (root: DiskRoot) => (root.name === undefined ? undefined : runOf(root.name, runs.ids));
  const met = metIn(home);
  const { read, walking, names, bursts } = yield* rootsRead(
    memory,
    roots,
    rootsAsked(roots, owner, holders, resting),
    holders.runOfTask,
    (at, place, is, size, writtenMs) => {
      if (mayStray(place) || at.endsWith(`/${GIT_NAME}`)) met.tell(at, is, size, writtenMs);
    },
  );
  const at = new Date().toISOString();
  const taskFactories = new Map(answers.flatMap((a) => runTasks(a.run).map((taskId) => [taskId, runNamespace(a.run.factory)] as const)));
  const factoryOf = (taskId: string) => {
    const run = holders.runOfTask.get(taskId);
    return (run === undefined ? undefined : factories.get(run)) ?? taskFactories.get(taskId);
  };
  const kept = report === undefined ? undefined : keptOf(report);
  const walkedReading = readingOf(roots, read, runs, yield* tried(() => storeFree(home)), at);
  const reading = { ...walkedReading, entries: withKept(walkedReading.entries, kept, factoryOf) };
  const largest = largestOf(roots, read, runs);
  yield* gauged(reading, memory);
  for (const run of largest) yield* named(run, at);
  const folders = foldersByRun(roots, read.folders, owner);
  yield* foldersHanded(memory, {
    holders,
    resting,
    folders,
    walked: new Set(walking.flatMap((root) => owner(root) ?? [])),
    transcripts: report === undefined ? undefined : transcriptsOf(report, holders.runOfTask),
  });
  const strays = yield* straysMet({ holders, resting, roots, walking, read, met }).pipe(
    Effect.flatMap((found) => straysSettled(memory.strays, found)),
    Effect.catchCause((cause) =>
      Effect.as(
        Effect.logWarning(`the store's files could not be compared with their rows, and are by the next sweep: ${whyOf(cause)}`),
        undefined,
      ),
    ),
  );
  yield* importedSettled(roots.reduce((sum, root, k) => (root.path === importedRoot(home) ? sum + (read.bytes[k] ?? 0) : sum), 0)).pipe(
    Effect.catchCause((cause) =>
      Effect.logWarning(
        `imported/, which earlier releases left, could not be looked at or removed, and is by the next sweep: ${whyOf(cause)}`,
      ),
    ),
  );
  yield* Effect.annotateCurrentSpan({
    names,
    bursts,
    roots: roots.length,
    walked: walking.length,
    strays_found: strays?.found ?? 0,
    strays_removed: strays?.removed ?? 0,
  });
  return { reading, largest, names, bursts } satisfies Measured;
});

/**
 * The measure, for as long as the daemon runs: a sweep (`diskOnce`) over what `answers` gives then, its reading handed to `keep`, and a
 * rest of `DISK_EVERY` (`paced`). It wakes on no write: the disk changes under files the store keeps, whatever process writes them, so
 * only its timer reads it. A sweep that fails hands `keep` no reading, so nothing stale is said for the store.
 * @param answers Gives the runs the latest pass answered, read at each sweep.
 * @param keep Takes each sweep's reading, or undefined where the sweep failed.
 */
export const disk = (answers: () => readonly Answered[], keep: (reading: DiskReading | undefined) => void) => {
  const memory = freshDiskMemory();
  return paced(() => diskOnce(answers(), memory), {
    every: DISK_EVERY,
    words: 'What the store takes on the disk could not be measured this sweep',
    done: ({ reading }) => keep(reading),
    failed: () => keep(undefined),
  });
};
