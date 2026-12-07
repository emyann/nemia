/**
 * The keyspace's records of the runs' observed status (`/registry/runstatus/<id>`, `run-status.ts`) in the store `StoreRoot` names:
 * written by the run controller alone (`runStatusesWritten`), read by whoever serves the runs from the status cache
 * (`status-cache.verb.ts`) and by what reads one run's status (`runStatusesHeld`). A record is written only where it differs from the
 * keyspace's (`recordDue`, the times measured to the read left out of what is compared), one that no run stands for is deleted, all in
 * one transaction, so a revision moves exactly when a run's status does. A GET writes nothing here.
 */
import { Effect, Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING, type KeyRecord, type KeyWriteOf } from '../keyspace/keyspace.store.ts';
import { recordDue } from '../observed/observed.ts';
import { RUNSTATUS_PREFIX, runStatusKey } from '../runs/run-keys.ts';
import { comparedText, stateOfDoc, type StatusDoc, type StatusRecord } from './run-status.ts';
import { fingerprintOf } from './status-cache.ts';

/** A value as the JSON it is, or none where it is no JSON. */
const unknownIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * The record `value` is, a status or a run left unjudged, or null where it is no record the controller wrote. A record written before
 * records held the run's metadata has none.
 * @param value The text of a record of `/registry/runstatus/`.
 */
export const recordIn = (value: string) => {
  const read = unknownIn(value);
  if (Option.isNone(read) || !isObject(read.value)) return null;
  const judged = isObject(read.value['spec']) && isObject(read.value['status']);
  return judged || isObject(read.value['unjudged']) ? (read.value as StatusDoc) : null;
};

/** The fingerprint of the record text `value`: of its compared text where it reads as a record, of the text where it does not. */
const fingerprintOfText = (value: string) => {
  const doc = recordIn(value);
  return fingerprintOf(doc === null ? value : comparedText(doc));
};

/**
 * `doc` as the record holds it: itself where that fits what a record holds, else the run as left unjudged and said so in the log.
 */
const fitted = (id: string, doc: StatusDoc) =>
  Effect.gen(function* () {
    if (Buffer.byteLength(JSON.stringify(doc)) <= RECORD_CEILING) return doc;
    yield* Effect.logWarning(
      `the observed status of run ${id} is larger than a record holds (${RECORD_CEILING} bytes): it is listed as a run left unjudged`,
    );
    const links =
      'unjudged' in doc
        ? { from: doc.from, startedBy: doc.startedBy, phase: doc.phase }
        : { from: doc.spec.from, startedBy: doc.spec.startedBy, phase: doc.status.phase };
    return {
      metadata: doc.metadata,
      ...links,
      unjudged: {
        error: `its observed status is larger than a record holds (${RECORD_CEILING} bytes): read the run itself`,
        steps: [],
        state: stateOfDoc(doc),
      },
    } satisfies StatusDoc;
  });

/**
 * Each observed run's status written where it differs from the keyspace's record of it (`recordDue`, by fingerprint), the record of
 * each run `gone` names deleted, all in one transaction by the revisions it read. A status that would pass what a record holds
 * (`RECORD_CEILING`) is written as the run left unjudged. A write another hand raced is refused and left to the next pass.
 * @param observed The record of each run the pass judged and built, or the run left unjudged, by the run's id.
 * @param gone The runs the store no longer has, whose records are deleted.
 * @param read The records the caller has already read of the runs it names, by key (none where the keyspace holds none): a record there
 * is not read again, so a run's status is read once to compare.
 */
export const runStatusesWritten = Effect.fn('runStatusesWritten')(function* (
  observed: ReadonlyMap<string, StatusDoc>,
  gone: ReadonlySet<string> = new Set(),
  read: ReadonlyMap<string, KeyRecord | undefined> = new Map(),
) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const held = (key: string) => (read.has(key) ? Effect.succeed(read.get(key)) : keyspace.get(key));
  const writes: [string, KeyWriteOf][] = [];
  for (const [id, asked] of observed) {
    const key = runStatusKey(id);
    const at = yield* held(key);
    const doc = yield* fitted(id, asked);
    const due = recordDue(at === undefined ? null : fingerprintOfText(at.value), fingerprintOf(comparedText(doc)));
    if ('keep' in due) continue;
    writes.push([key, { verb: due.write, expected: at?.revision ?? null, value: JSON.stringify(doc) }]);
  }
  for (const id of gone) {
    if (observed.has(id)) continue;
    const at = yield* held(runStatusKey(id));
    if (at !== undefined) writes.push([at.key, { verb: 'delete', expected: at.revision, value: '' }]);
  }
  if (writes.length === 0) return 0;
  const records = yield* keyspace.txn(writes).pipe(Effect.catchTag('KeyRefused', () => Effect.succeed(null)));
  return records === null ? 0 : writes.length;
});

/** A run's observed status as the keyspace holds it, and the revision it is at. */
export type StatusHeld = { readonly record: StatusRecord; readonly revision: number };

/**
 * The observed status the keyspace holds of each of `ids` (every run's where none is given), by the run's id, each read and decoded now:
 * a value that reads as no status, or as a run left unjudged, is left out.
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
    if (record !== null && 'status' in record) held.set(key.slice(RUNSTATUS_PREFIX.length), { record, revision });
  }
  return held;
});
