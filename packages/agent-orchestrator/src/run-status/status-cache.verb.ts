/**
 * The serving memory of the runs' observed status, as Kubernetes' watch cache is the apiserver's: every run's last status record of
 * `/registry/runstatus/`, finished runs included, which the run controller alone writes (`runStatusesWritten`). A process that serves
 * gives one (`statusCacheLayer`); it is filled once by a list of the prefix, which returns the records and the head together, and then
 * followed by the keyspace's changes since its head (`since`), applied in revision order (`statusChangeApplied`). A write under the
 * prefix wakes the loop (`StoreWrites`, through `paced`), and a backstop reads the changes anyway, for a write no event reaches (another
 * process). A request waits on the fill and then reads memory alone: the runs' lists and their watch (`statusSnapshot`, `statusReplay`,
 * `statusHead`) make no read of the store.
 *
 * What it holds of a record is its text, to decode a page from, and its row (`statusRowOf`), to select, count, order and page by. A
 * delete leaves a tombstone, kept for the last `TOMBSTONES` deletes, so a watch can still say a run was deleted; a revision below the
 * oldest history the memory holds is refused `gone`, as Kubernetes answers a `resourceVersion` it no longer retains (410). A process that
 * gives none reads the records once for the read that asks (`statusSnapshot`), and follows nothing.
 *
 * In memory alone, a cache of what the keyspace holds and never a source of truth: a process starts with none, and a keyspace that
 * refuses the watch (`since` answers `gone` or `ahead`) fills it again whole. A record written before the record held the run's metadata
 * is read with its run, once, at the fill. A store: it reads the keyspace and holds process memory.
 */
import { Context, Effect, Exit, Latch, Layer, Scope, type Duration } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { RunId } from '../record/record.model.ts';
import { watchStart } from '../keyspace/index.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import type { KindChange } from '../list-watch/index.ts';
import { runMetadataOf } from '../object/run.verb.ts';
import { paced } from '../forget/prune/free.verb.ts';
import { RUNSTATUS_PREFIX } from '../runs/run-keys.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { recordIn } from './run-status.store.ts';
import type { StatusDoc, UnjudgedRecord } from './run-status.ts';
import { statusChangeApplied, statusRowOf, type StatusRow } from './status-cache.ts';

/** How many deletes the memory remembers, to say a run was deleted to a watch that resumes from before it. */
const TOMBSTONES = 4096;

/** One record the memory holds: its text, and its row. */
export type StatusEntry = { readonly text: string; readonly row: StatusRow };

/** A delete the memory remembers: its revision, the revision its record was made at, and the text it held. */
type Tombstone = { readonly revision: number; readonly createRevision: number; readonly was: string };

/**
 * What a process holds of the runs' status: each run's entry by its id, the deletes it remembers, the revision it has read the keyspace
 * to (`head`), the oldest revision a watch may resume from (`floor`), and the gate a read waits at until the fill ends.
 */
export type StatusCache = {
  readonly entries: Map<string, StatusEntry>;
  readonly tombstones: Map<string, Tombstone>;
  head: number;
  floor: number;
  started: boolean;
  readonly synced: Latch.Latch;
  readonly backstop: Duration.Input;
  /** The scope the cache's loop runs in: closed as the cache's layer is, which interrupts the loop. */
  readonly scope: Scope.Closeable;
};

/**
 * An empty cache that follows the keyspace at `backstop`.
 * @param backstop How long the loop rests when no write wakes it.
 * @public
 */
export const cacheOf = (backstop: Duration.Input) =>
  ({
    entries: new Map(),
    tombstones: new Map(),
    head: 0,
    floor: 0,
    started: false,
    synced: Latch.makeUnsafe(false),
    backstop,
    scope: Scope.makeUnsafe(),
  }) satisfies StatusCache;

/**
 * This process's status cache, a `Context.Reference` whose default is none: a process that serves gives one (`statusCacheLayer`), and a
 * program given none reads the records once for each read that asks.
 */
export const RunStatusCache = Context.Reference<StatusCache | undefined>('agent-orchestrator/RunStatusCache', {
  defaultValue: () => undefined,
});

/**
 * One cache for a process, made by its layer: the api gives one per app, read by every request alike.
 * @param backstop How often the cache reads the keyspace's changes whatever a write woke: the least a write by another process waits.
 */
export const statusCacheLayer = (backstop: Duration.Input) =>
  Layer.effect(
    RunStatusCache,
    Effect.acquireRelease(
      Effect.sync(() => cacheOf(backstop)),
      (cache) => Scope.close(cache.scope, Exit.void),
    ),
  );

/** The entry of a record's `text` at `revision`: undefined where it reads as no record, or holds no metadata (`legacy`, in the fill). */
const entryOf = (text: string, revision: number, createRevision: number, doc: StatusDoc | null) =>
  doc === null ? undefined : ({ text, row: statusRowOf(doc, revision, createRevision) } satisfies StatusEntry);

/**
 * `doc`, a record written before records held the run's metadata, with the metadata of its run read now; undefined where the run is
 * gone.
 */
const legacyRead = Effect.fnUntraced(function* (id: string, doc: StatusDoc) {
  const run = yield* Effect.flatMap(RunDoor, (door) => door.runs.find(RunId.read(id)));
  if (run === undefined) return undefined;
  const { name, namespace, creationTimestamp, labels } = runMetadataOf(run);
  return { ...doc, metadata: { name, namespace, creationTimestamp, labels } } satisfies StatusDoc;
});

/**
 * `doc`, a run left unjudged by a record written before it kept the run's card links, with them read from its run now, its phase left
 * out; undefined where the run is gone. A finished run's record is never written again, so the links are read once, here, at the fill.
 */
const linksRead = Effect.fnUntraced(function* (id: string, doc: UnjudgedRecord) {
  const run = yield* Effect.flatMap(RunDoor, (door) => door.runs.find(RunId.read(id)));
  if (run === undefined) return undefined;
  return { ...doc, from: run.from ?? null, startedBy: run.startedBy ?? null } satisfies StatusDoc;
});

/** The entry of `id`'s record `value` at `revision`: a record with no metadata (`legacyRead`) has the run's read now; none if unread. */
const entryFrom = Effect.fnUntraced(function* (id: string, value: string, revision: number, createRevision: number) {
  const doc = recordIn(value);
  if (doc === null) return undefined;
  if ('metadata' in doc && doc.metadata !== undefined) {
    if (!('unjudged' in doc) || 'from' in doc) return entryOf(value, revision, createRevision, doc);
    const linked = yield* linksRead(id, doc);
    return linked === undefined
      ? undefined
      : ({ text: JSON.stringify(linked), row: statusRowOf(linked, revision, createRevision) } satisfies StatusEntry);
  }
  const patched = yield* legacyRead(id, doc);
  return patched === undefined
    ? undefined
    : ({ text: JSON.stringify(patched), row: statusRowOf(patched, revision, createRevision) } satisfies StatusEntry);
});

/** How many records the fill reads at once: the cache holds the pages it has built, never one whole read of the prefix. */
const FILL_PAGE = 500;

/**
 * The cache filled: the head noted first, the prefix's keys listed, and the records read a page at a time, each kept as its text. A write
 * made while it reads is above the head noted, so the first pass of the loop that follows applies it (`caughtUp`), those already read
 * being skipped by their revision.
 */
const filled = Effect.fnUntraced(function* (cache: StatusCache) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const revision = yield* keyspace.head;
  const keys = yield* keyspace.keys(RUNSTATUS_PREFIX);
  const entries = new Map<string, StatusEntry>();
  for (let from = 0; from < keys.length; from += FILL_PAGE) {
    const records = yield* Effect.forEach(keys.slice(from, from + FILL_PAGE), (key) => keyspace.get(key));
    for (const record of records) {
      if (record === undefined) continue;
      const id = record.key.slice(RUNSTATUS_PREFIX.length);
      const entry = yield* entryFrom(id, record.value, record.revision, record.createRevision);
      if (entry !== undefined) entries.set(id, entry);
    }
  }
  cache.entries.clear();
  for (const [id, entry] of entries) cache.entries.set(id, entry);
  cache.tombstones.clear();
  cache.head = revision;
  cache.floor = revision;
  yield* cache.synced.open;
});

/**
 * A delete remembered, the oldest forgotten once the cache holds more than `TOMBSTONES`, the floor above what was forgotten.
 * @param cache The cache that remembers.
 * @param id The run deleted.
 * @param tombstone The delete: its revision, the revision its record was made at, and the text it held.
 * @public
 */
export const tombstoned = (cache: StatusCache, id: string, tombstone: Tombstone) => {
  cache.tombstones.delete(id);
  cache.tombstones.set(id, tombstone);
  while (cache.tombstones.size > TOMBSTONES) {
    const [oldest] = cache.tombstones;
    if (oldest === undefined) break;
    cache.tombstones.delete(oldest[0]);
    cache.floor = Math.max(cache.floor, oldest[1].revision);
  }
};

/**
 * The cache brought up to the keyspace's head: the changes since its head applied, or the whole read again where the keyspace refuses
 * them.
 */
export const caughtUp = Effect.fnUntraced(function* (cache: StatusCache) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const read = yield* keyspace.since(cache.head, RUNSTATUS_PREFIX);
  if ('refused' in read) return yield* filled(cache);
  for (const change of read.changes) {
    const id = change.key.slice(RUNSTATUS_PREFIX.length);
    const held = cache.entries.get(id)?.row.revision ?? cache.tombstones.get(id)?.revision ?? null;
    const action = statusChangeApplied(held, { revision: change.revision, deleted: change.deleted });
    if (action === 'skip') continue;
    if (action === 'tombstone') {
      const was = cache.entries.get(id);
      cache.entries.delete(id);
      tombstoned(cache, id, { revision: change.revision, createRevision: change.createRevision, was: was?.text ?? '' });
      continue;
    }
    const entry = yield* entryFrom(id, change.value, change.revision, change.createRevision);
    if (entry === undefined) continue;
    cache.tombstones.delete(id);
    cache.entries.set(id, entry);
  }
  cache.head = Math.max(cache.head, read.head);
});

/**
 * The cache's loop started where it is not yet: one fiber, which fills it and then follows the keyspace for as long as the process runs
 * (`paced`, woken by a write under the prefix, its backstop `cache.backstop`). A failed pass is said once and tried again at the backstop.
 * @param cache The process's cache.
 */
const statusCacheStarted = Effect.fnUntraced(function* (cache: StatusCache) {
  if (cache.started) return;
  cache.started = true;
  yield* Effect.forkIn(
    paced(() => (Latch.isOpen(cache.synced) ? caughtUp(cache) : filled(cache)), {
      every: cache.backstop,
      words: 'The runs status memory could not be brought up to date',
      wakes: { under: [RUNSTATUS_PREFIX] },
    }),
    cache.scope,
  );
});

/**
 * The process's cache filled in the background, as the process starts serving: a read asked before the fill ends waits for it and
 * answers whole. Nothing where the process keeps no cache.
 */
export const statusCacheFilling = Effect.fnUntraced(function* () {
  const held = yield* RunStatusCache;
  if (held !== undefined) yield* statusCacheStarted(held);
});

/**
 * The cache a read is answered from, ready: the process's, started and waited on until it is filled; or, in a process that gives none,
 * one filled for this read alone.
 */
const readied = Effect.fnUntraced(function* () {
  const held = yield* RunStatusCache;
  if (held === undefined) {
    const own = cacheOf('1 hour');
    yield* filled(own);
    return own;
  }
  yield* statusCacheStarted(held);
  yield* held.synced.await;
  return held;
});

/**
 * The cache's memory of each run's status, by the run's id, with the head it stands at: what a list is answered from. A read makes none
 * of the store's.
 */
export const statusSnapshot = Effect.fnUntraced(function* () {
  const cache = yield* readied();
  return { entries: cache.entries as ReadonlyMap<string, StatusEntry>, head: cache.head };
});

/**
 * The revision of run `id`'s status record, as the cache holds it: what a list stamps the run with, so the run read alone is stamped the
 * same. None where the run has no record yet.
 * @param id The run's id.
 */
export const statusRevisionOf = Effect.fnUntraced(function* (id: string) {
  return (yield* statusSnapshot()).entries.get(id)?.row.revision;
});

/**
 * The revision the cache has read the keyspace to: where a list read from it stands, and what a watch of the runs holds to. A read of it
 * waits for the fill, which the store measure times (`tools/store-measure/daemon.ts`).
 * @public
 */
export const statusHead = Effect.fnUntraced(function* () {
  return (yield* readied()).head;
});

/** What a replay answers: why a watch cannot start there, or the changes after it and the head it holds to. */
type StatusReplay = { readonly refused: 'gone' | 'ahead' } | { readonly changes: readonly KindChange[]; readonly head: number };

/**
 * The changes to the runs after revision `after`, read from the cache alone: each run whose record moved, as it is sent, ADDED where
 * its record was made after `after`, DELETED a run whose delete is remembered; or why a watch cannot start there — `gone`, a revision
 * the cache no longer retains (410), `ahead`, one past its head (400).
 * @param after The revision the watch starts after.
 */
export const statusReplay = Effect.fnUntraced(function* (after: number) {
  const cache = yield* readied();
  const start = watchStart(after, cache.floor, cache.head);
  if ('refused' in start) return start satisfies StatusReplay;
  const changes: KindChange[] = [];
  for (const [id, { row }] of cache.entries)
    if (row.revision > after)
      changes.push({
        namespace: null,
        name: id,
        change: row.createRevision > after ? 'ADDED' : 'MODIFIED',
        revision: row.revision,
        standing: true,
        was: null,
      });
  for (const [id, gone] of cache.tombstones)
    if (gone.revision > after && gone.createRevision <= after)
      changes.push({
        namespace: null,
        name: id,
        change: 'DELETED',
        revision: gone.revision,
        standing: false,
        was: gone.was === '' ? null : gone.was,
      });
  changes.sort((a, b) => a.revision - b.revision);
  return { changes, head: cache.head } satisfies StatusReplay;
});
