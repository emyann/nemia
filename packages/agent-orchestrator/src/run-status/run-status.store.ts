/**
 * The keyspace's records of the runs' observed status (`/registry/runstatus/<id>`, `run-status.ts`) in the store `StoreRoot` names:
 * written by the daemon's pass alone (`runStatusesWritten`), read by whoever serves the runs (`runStatusesHeld`, `runStatusRows`). A
 * record is written only where it differs from the keyspace's (`recordDue`, the times measured to the read left out of what is compared),
 * one that no run stands for is deleted, all in one transaction, so a revision moves exactly when a run's status does. A GET writes
 * nothing here.
 *
 * What a process holds of the records is an index (`StatusIndex`), by key and revision: each record's fingerprint, state, outcome and
 * finish time, never the record. A record at a revision the index holds is neither read nor parsed nor sorted again: the writer compares
 * fingerprints, and a list asked by state counts and orders off the rows, decoding only the records of its page.
 */
import { createHash } from 'node:crypto';
import { Context, Effect, Layer, Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import type { RunOutcome, RunState } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING, type KeyRecord, type KeyWriteOf } from '../keyspace/keyspace.store.ts';
import { recordDue } from '../observed/observed.ts';
import { RUNSTATUS_PREFIX, runStatusKey } from '../runs/run-keys.ts';
import { comparedText, stateOfRecord, type StatusRecord } from './run-status.ts';

/** A value as the JSON it is, or none where it is no JSON. */
const unknownIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * The record `value` is, or null where it is no record this pass wrote.
 * @param value The text of a record of `/registry/runstatus/`.
 */
export const recordIn = (value: string) => {
  const read = unknownIn(value);
  if (Option.isNone(read) || !isObject(read.value) || !isObject(read.value['spec']) || !isObject(read.value['status'])) return null;
  return read.value as StatusRecord;
};

/** What a process holds of one record at one revision: what compares it, and what a list asked by state reads off it. */
export type StatusRow = {
  readonly revision: number;
  /** The sha-256 of the record's compared text, or of its text where it reads as no record. */
  readonly fingerprint: string;
  /** The state the record's status says, undefined where it says none. */
  readonly state: RunState | undefined;
  /** The outcome a finished run's status says, or null. */
  readonly outcome: RunOutcome | null;
  /** When the run's work stopped, as the status says it, or null. */
  readonly finishedAt: string | null;
};

/** The fingerprint of `compared`, the text two records are compared by. */
const fingerprintOf = (compared: string) => createHash('sha256').update(compared).digest('hex');

/** The row of `record`, the status `value` reads as, at `revision`; `record` is null where the value reads as none. */
const rowOf = (value: string, record: StatusRecord | null, revision: number) =>
  ({
    revision,
    fingerprint: fingerprintOf(record === null ? value : comparedText(record)),
    state: record === null ? undefined : stateOfRecord(record),
    outcome: record?.status.outcome ?? null,
    finishedAt: record?.status.finishedAt ?? null,
  }) satisfies StatusRow;

/**
 * The rows this process holds, by record key, each valid only at its revision: a `Context.Reference` whose default is none. A daemon
 * gives one (`statusIndexLayer`) that its passes fill and its lists read; a process given none reads each record it needs.
 */
export const StatusIndex = Context.Reference<Map<string, StatusRow> | undefined>('agent-orchestrator/StatusIndex', {
  defaultValue: () => undefined,
});

/** One index for a process, made by its layer: the api gives one per app, read by the daemon's pass and every request alike. */
export const statusIndexLayer = () => Layer.sync(StatusIndex, () => new Map<string, StatusRow>());

/** The row of the record `held` is, reading it where `index` holds no row at its revision (and keeping the row then). */
const rowAt = (index: Map<string, StatusRow>, key: string, revision: number, read: () => Effect.Effect<KeyRecord | undefined>) =>
  Effect.gen(function* () {
    const known = index.get(key);
    if (known !== undefined && known.revision === revision) return known;
    const record = yield* read();
    if (record === undefined) return undefined;
    const row = rowOf(record.value, recordIn(record.value), record.revision);
    index.set(key, row);
    return row;
  });

/**
 * What the writer does with the status `record` of run `id`, whose key stands at `at` (none where it holds none): 'kept' where the held
 * record compares the same, 'oversize' where it would pass what a record holds (named in the log), else the write that brings it to it.
 */
const statusDue = (
  held: (key: string) => Effect.Effect<KeyRecord | undefined>,
  index: Map<string, StatusRow>,
  key: string,
  id: string,
  record: StatusRecord,
  at: number | undefined,
) =>
  Effect.gen(function* () {
    const row = at === undefined ? undefined : yield* rowAt(index, key, at, () => held(key));
    const due = recordDue(row?.fingerprint ?? null, fingerprintOf(comparedText(record)));
    if ('keep' in due) return 'left' as const;
    const text = JSON.stringify(record);
    if (Buffer.byteLength(text) <= RECORD_CEILING) return { verb: due.write, expected: at ?? null, value: text } satisfies KeyWriteOf;
    yield* Effect.logWarning(
      `the observed status of run ${id} is larger than a record holds (${RECORD_CEILING} bytes): it is served as a run with no record, judged on each read, and moves no revision`,
    );
    return at === undefined ? ('left' as const) : ({ verb: 'delete', expected: at, value: '' } satisfies KeyWriteOf);
  });

/**
 * The index after a committed transaction: a deleted key's row gone, a written key's row its record's, a key the keyspace no longer
 * holds dropped. Returns the revision each run's record stands at.
 */
const indexed = (
  index: Map<string, StatusRow>,
  revisions: ReadonlyMap<string, number>,
  writes: readonly (readonly [string, KeyWriteOf])[],
  pending: ReadonlyMap<string, { record: StatusRecord }>,
  records: readonly KeyRecord[],
  standing: ReadonlyMap<string, number>,
  whole: boolean,
) => {
  for (const [key, write] of writes) if (write.verb === 'delete') index.delete(key);
  const revisionsNow = new Map(standing);
  for (const written of records) {
    const made = pending.get(written.key);
    if (made === undefined) continue;
    index.set(written.key, rowOf(written.value, made.record, written.revision));
    revisionsNow.set(written.key.slice(RUNSTATUS_PREFIX.length), written.revision);
  }
  if (whole) for (const key of index.keys()) if (!revisions.has(key) && !pending.has(key)) index.delete(key);
  return revisionsNow;
};

/** The deletes of the records no pass observed or kept, where `droppedKeys` allows it. */
const strayDeletes = (
  revisions: ReadonlyMap<string, number>,
  wanted: ReadonlySet<string>,
  keptKeys: ReadonlySet<string>,
  droppedKeys: ReadonlySet<string> | undefined,
) => {
  const deletes: [string, KeyWriteOf][] = [];
  for (const [key, at] of revisions)
    if (!wanted.has(key) && !keptKeys.has(key) && (droppedKeys === undefined || droppedKeys.has(key)))
      deletes.push([key, { verb: 'delete', expected: at, value: '' }]);
  return deletes;
};

/**
 * Each observed run's status written where it differs from the keyspace's record of it (`recordDue`, by fingerprint), the record of every
 * run neither observed nor kept deleted (only the runs `dropped` names, where it is given), all in one transaction by the revisions it
 * read. A status whose record would pass what a record
 * holds (`RECORD_CEILING`) is left unwritten, its run served as one with no record, and named in the log. A write another hand raced is
 * refused and left to the next pass.
 * @param observed The status of each run the pass judged and built, by the run's id.
 * @param kept The ids of the runs whose status the pass left as recorded: their records are neither read nor compared nor deleted.
 * @param dropped The runs whose record is deleted where nothing is observed of it; none given, every record neither observed nor kept
 * is, and every record of the prefix is read for that.
 * @param read The records the caller has already read of the runs it names, by key (none where the keyspace holds none): a record there
 * is not read again, so a run's status is read once to compare.
 */
export const runStatusesWritten = Effect.fn('runStatusesWritten')(function* (
  observed: ReadonlyMap<string, StatusRecord>,
  kept: ReadonlySet<string> = new Set(),
  dropped?: ReadonlySet<string>,
  read: ReadonlyMap<string, KeyRecord | undefined> = new Map(),
) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const held = (key: string) => (read.has(key) ? Effect.succeed(read.get(key)) : keyspace.get(key));
  const index = (yield* StatusIndex) ?? new Map<string, StatusRow>();
  const revisions: ReadonlyMap<string, number> =
    dropped === undefined
      ? yield* keyspace.revisions(RUNSTATUS_PREFIX)
      : new Map(
          (yield* Effect.forEach([...new Set([...observed.keys(), ...dropped])].map(runStatusKey), held)).flatMap((r) =>
            r === undefined ? [] : [[r.key, r.revision] as const],
          ),
        );
  const keptKeys = new Set([...kept].map(runStatusKey));
  const droppedKeys = dropped === undefined ? undefined : new Set([...dropped].map(runStatusKey));
  const writes: [string, KeyWriteOf][] = [];
  const pending = new Map<string, { record: StatusRecord }>();
  const standing = new Map<string, number>();
  for (const [id, record] of observed) {
    const key = runStatusKey(id);
    const at = revisions.get(key);
    const decided = yield* statusDue(held, index, key, id, record, at);
    if (decided === 'left') {
      if (at !== undefined) standing.set(id, at);
      continue;
    }
    if (decided.verb !== 'delete') pending.set(key, { record });
    writes.push([key, decided]);
  }
  writes.push(...strayDeletes(revisions, new Set([...observed.keys()].map(runStatusKey)), keptKeys, droppedKeys));
  const records = writes.length === 0 ? [] : yield* keyspace.txn(writes).pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(null)));
  if (records === null) return { written: 0, revisions: standing };
  const revisionsNow = indexed(index, revisions, writes, pending, records, standing, dropped === undefined);
  return { written: writes.length, revisions: revisionsNow };
});

/** A run's observed status as the keyspace holds it, and the revision it is at. */
export type StatusHeld = { readonly record: StatusRecord; readonly revision: number };

/**
 * The observed status the keyspace holds of each of `ids` (every run's where none is given), by the run's id, each read and decoded now:
 * a value that reads as no record is left out.
 * @param ids The runs wanted: only these records are read.
 */
export const runStatusesHeld = Effect.fn('runStatusesHeld')(function* (ids?: Iterable<string>) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const held = new Map<string, StatusHeld>();
  const records: Iterable<KeyRecord> =
    ids === undefined
      ? (yield* keyspace.list(RUNSTATUS_PREFIX)).records
      : (yield* Effect.forEach([...ids], (id) => keyspace.get(runStatusKey(id)))).flatMap((r) => (r === undefined ? [] : [r]));
  for (const { key, value, revision } of records) {
    const record = recordIn(value);
    if (record !== null) held.set(key.slice(RUNSTATUS_PREFIX.length), { record, revision });
  }
  return held;
});

/**
 * What the keyspace's records of `ids` say of their runs for a list asked by state, by the run's id: each row from the index at the
 * record's revision, the record read and kept in it where the index holds none; a record that says no state is left out.
 * @param ids The runs wanted.
 */
export const runStatusRows = Effect.fn('runStatusRows')(function* (ids: Iterable<string>) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const index = (yield* StatusIndex) ?? new Map<string, StatusRow>();
  const revisions = yield* keyspace.revisions(RUNSTATUS_PREFIX);
  const rows = new Map<string, StatusRow>();
  for (const id of ids) {
    const key = runStatusKey(id);
    const at = revisions.get(key);
    if (at === undefined) continue;
    const row = yield* rowAt(index, key, at, () => keyspace.get(key));
    if (row !== undefined && row.state !== undefined) rows.set(id, row);
  }
  return rows;
});
