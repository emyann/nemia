/**
 * The daemon's measure of what the store takes on the disk: one sweep (`diskOnce`) asks the runtime what it keeps by task, lists the
 * store's root, walks it in bursts, and says what each part holds, by factory where a part is kept by run or by task, what did not
 * read, what is free, and the runs that hold the most; `disk` is the loop the daemon forks. A verb: it reads the disk and the
 * engine on every sweep and decides on nothing it remembers.
 */
import { paced } from '../forget/prune/free.verb.ts';
import { runNamespace } from '../run-list/index.ts';
import { Clock, Effect, Metric, type Duration } from 'effect';
import { RunDoor } from '../runs/runs.store.ts';
import { rootSpan } from '../meter/meter.verb.ts';
import { runTasks } from '../record/record.ts';
import { EngineService, HARNESSES, tried, type KeptReport } from '../runtime-client.ts';
import { walk } from '../forget/prune/freed.store.ts';
import type { Answered } from '../forget/prune/prune.ts';
import { storeFree, storeRoots } from './disk.store.ts';
import {
  entryKey,
  entryOf,
  kindAt,
  kindIn,
  largestOf,
  readingOf,
  unreadByPart,
  runOf,
  vanished,
  withKept,
  diskWalked,
  type DiskReading,
  type DiskRoot,
  type DiskKind,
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
 * store and its size (`disk.free`, `disk.size`). `sessions` is the harness's own records of the sessions, kept where the harness keeps
 * them: outside the store, perhaps on another file system than the two describe, or, for a named factory's sessions, in the factory's
 * harness folder inside it (`factories/<factory>/harness`), which the walk leaves to `sessions` so no byte is counted twice.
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
 * a later sweep answers the root from while the stamp stands (`diskWalked`). Lost at a restart, every root is walked again.
 */
export type DiskMemory = { said: Set<string>; tallies: Map<string, DiskTally> };

/**
 * What one walk read of one root, kept with the stamp of its run and when it was walked: `bytes`, `kinds`, `unread` and `read` as
 * `Walked` has them.
 */
type DiskTally = {
  readonly path: string;
  readonly stamp: string | null;
  readonly at: number;
  readonly bytes: number;
  readonly kinds: Record<string, number> | undefined;
  readonly unread: number;
  readonly read: boolean;
};

/** What a daemon's sweeps remember when it starts: nothing. */
export const freshDiskMemory = () => ({ said: new Set(), tallies: new Map() }) satisfies DiskMemory;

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

/**
 * What the runtime answered of each task, as the pure half takes it: its journal, bodies, output (`outputKind`) and files as the
 * kinds of `engine`, its records as `sessions`.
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
    ...(task.records === undefined ? {} : { sessions: task.records }),
    unread: task.unread?.length ?? 0,
  }));

/**
 * What the runtime keeps by task, asked once (`kept`), or undefined where the ask failed: the sweep then says the engine whole and the
 * sessions unread, and measures the rest.
 */
const keptAsked = Effect.gen(function* () {
  const e = yield* EngineService;
  return yield* e.kept().pipe(
    Effect.map(keptOf),
    Effect.catch(() => Effect.succeed(undefined)),
  );
});

/**
 * One sweep over the store, given the runs the latest pass answered (`answers`) and what this daemon's sweeps remember (`memory`):
 *
 * - the runtime is asked what it keeps by task (`keptAsked`), each task its run's factory's (`runTasks`), or the default factory's: the
 *   engine's folder is said by factory, what belongs to no run answered left in the part alone, and the records its sessions left
 *   outside the store are the part `sessions` (`withKept`); a runtime that keeps no record of a session answers none, and none is said;
 * - the store's root is listed (`storeRoots`, or `given` where a caller listed it), each name under a part kept by run a root of its own;
 * - the roots to walk are those of no run, of a run at work, or whose run's stamp (`runs.stamps()`) moved since the root was walked or
 *   whose tally is `DISK_REST_EVERY` old (`diskWalked`); a root of a run at rest that has not moved is answered from the tally its last
 *   walk kept, and no folder of it is listed;
 * - those roots are walked in one walk (`walk`), a burst of names at a time, so a file with two names in the store is counted once, and
 *   one with a name outside it not at all, each name of its kind (`kindIn`) from its root's (`DiskRoot.kind`);
 * - each root of a run answered is its factory's, or the default factory's; a name of no run answered is its part's alone;
 * - the reading goes into the gauges (`DISK_METRICS`), and each of the largest runs into a span (`DISK_SPAN`), which may carry a run.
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
  const kept = yield* keptAsked;
  const roots = given ?? (yield* tried(() => storeRoots(home)));
  const factories = new Map(answers.map((a) => [a.run.id, runNamespace(a.run.factory)]));
  const runs = { ids: new Set(factories.keys()), factoryOf: (id: string) => factories.get(id) };
  const stamps = yield* (yield* RunDoor).runs.stamps();
  const now = yield* Clock.currentTimeMillis;
  const resting = new Set(answers.filter((a) => a.feed.atRest === true).map((a) => a.run.id));
  const owner = (root: DiskRoot) => (root.name === undefined ? undefined : runOf(root.name, runs.ids));
  const asked = roots.flatMap((root) => {
    const run = root.own === undefined ? (owner(root) ?? null) : undefined;
    return run === undefined
      ? []
      : [{ path: root.path, run, stamp: run === null ? null : (stamps.get(run) ?? null), atRest: run !== null && resting.has(run) }];
  });
  const toWalk = new Set(diskWalked(asked, [...memory.tallies.values()], now, DISK_REST_EVERY));
  const walking = roots.flatMap((root, k) => (root.own === undefined && toWalk.has(root.path) ? [{ root, k }] : []));
  const answered = roots.flatMap((root, k) => {
    const tally = root.own === undefined && !toWalk.has(root.path) ? memory.tallies.get(root.path) : undefined;
    return tally === undefined ? [] : [{ k, tally }];
  });
  const walked = yield* walk(
    walking.map(({ root }) => root.path),
    { kinds: walking.map(({ root }) => root.kind), kindIn: (kind, name) => kindIn(kind as DiskKind, name) },
  );
  const read = {
    bytes: roots.map((root) => root.own ?? 0),
    kinds: roots.map<Record<string, number> | undefined>(() => undefined),
    unread: roots.map(() => 0),
    read: roots.map(() => true),
  };
  for (const [at, { k }] of walking.entries()) {
    read.bytes[k] = walked.bytes[at] ?? 0;
    read.kinds[k] = walked.kinds[at];
    read.unread[k] = walked.unread[at] ?? 0;
    read.read[k] = walked.read[at] ?? false;
  }
  for (const { k, tally } of answered) {
    read.bytes[k] = tally.bytes;
    read.kinds[k] = tally.kinds;
    read.unread[k] = tally.unread;
    read.read[k] = tally.read;
  }
  memory.tallies.clear();
  const askedAt = new Map(asked.map((a) => [a.path, a]));
  for (const [at, { k, root }] of walking.entries()) {
    const rootAsked = askedAt.get(root.path);
    if (rootAsked?.run == null || !rootAsked.atRest) continue;
    memory.tallies.set(root.path, {
      path: root.path,
      stamp: rootAsked.stamp,
      at: now,
      bytes: read.bytes[k] ?? 0,
      kinds: read.kinds[k],
      unread: read.unread[k] ?? 0,
      read: walked.read[at] ?? false,
    });
  }
  for (const { tally } of answered) memory.tallies.set(tally.path, tally);
  const at = new Date().toISOString();
  const tasks = new Map(answers.flatMap((a) => runTasks(a.run).map((taskId) => [taskId, runNamespace(a.run.factory)])));
  const walkedReading = readingOf(roots, read, runs, yield* tried(() => storeFree(home)), at);
  const reading = { ...walkedReading, entries: withKept(walkedReading.entries, kept, (taskId) => tasks.get(taskId)) };
  const largest = largestOf(roots, read, runs);
  yield* gauged(reading, memory);
  for (const run of largest) yield* named(run, at);
  yield* Effect.annotateCurrentSpan({ names: walked.names, bursts: walked.bursts, roots: roots.length, walked: walking.length });
  return { reading, largest, names: walked.names, bursts: walked.bursts } satisfies Measured;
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
