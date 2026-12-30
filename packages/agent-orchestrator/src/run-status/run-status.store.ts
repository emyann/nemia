/**
 * A run's observed status as the columns of its row in `runs` (`run-status.ts`, `statusColumns`) in the store `StoreRoot` names: written
 * by the run controller alone (`runStatusesWritten`), read by whoever serves the runs from the table's queries (`run-list.verb.ts`) and by
 * what reads one run's status (`runStatusesHeld`). A status is written only where it differs from the row's (`recordDue`, the times
 * measured to the read left out of what is compared, by the `fingerprint` column), all in one transaction, so a revision moves exactly
 * when a run's status does; the write moves neither of the run's stamps and is announced under `/registry/runstatus/<id>`, which wakes no
 * run (`runWriteMoves`). The run's whole map of labels, which a list selects by, is written with it. A GET writes nothing here.
 */
import { Effect, Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import type { PartOn, RunState } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile, RECORD_CEILING, type KeyRefused, type Keyspace } from '../keyspace/keyspace.store.ts';
import { labelsWritten } from '../keyspace/labels.store.ts';
import { recordDue } from '../observed/observed.ts';
import { runEndingOf } from '../run-ending/run-ending.ts';
import { runPutIfThere } from '../runs/rows.store.ts';
import { ASKS_OF, stepsAsked } from '../runs/asks-beside.store.ts';
import { partOn } from './part-on.ts';
import { statusColumns } from './run-row.ts';
import { comparedText, fingerprintOf, stateOfDoc, servedStatus, type StatusDoc, type StatusRecord } from './run-status.ts';

/** A value as the JSON it is, or none where it is no JSON. */
const unknownIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * The record `value` is, a status or a run left unjudged, or null where it is no record the controller wrote. A record written before
 * records held the run's metadata has none.
 * @param value The text of a run's `status` column.
 */
export const recordIn = (value: string) => {
  const read = unknownIn(value);
  if (Option.isNone(read) || !isObject(read.value)) return null;
  const judged = isObject(read.value['spec']) && isObject(read.value['status']);
  return judged || isObject(read.value['unjudged']) ? (read.value as StatusDoc) : null;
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
 * Each observed run's status written into its row where it differs from the row's (`recordDue`, by fingerprint), with the run's labels, all
 * in one transaction. A status that would pass what a record holds (`RECORD_CEILING`) is written as the run left unjudged. A run with no
 * row is passed over, one removed as the statuses are written among them, so its removal costs no other run its status; a write another
 * hand raced is refused and left to the next pass. Answers how many statuses it wrote.
 * @param observed The record of each run the pass judged and built, or the run left unjudged, by the run's id.
 */
export const runStatusesWritten = Effect.fn('runStatusesWritten')(function* (observed: ReadonlyMap<string, StatusDoc>) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home));
  const held = new Map(
    (yield* keyspace.rows.all<{ readonly name: string; readonly fingerprint: string | null }>(
      "SELECT name, fingerprint FROM runs WHERE namespace = '' AND name IN (SELECT value FROM json_each(?))",
      [JSON.stringify([...observed.keys()])],
    )).map((r) => [r.name, r.fingerprint]),
  );
  const docs: [string, StatusDoc][] = [];
  for (const [id, asked] of observed) {
    if (!held.has(id)) continue;
    const doc = yield* fitted(id, asked);
    if ('keep' in recordDue(held.get(id) ?? null, fingerprintOf(comparedText(doc)))) continue;
    docs.push([id, doc]);
  }
  if (docs.length === 0) return 0;
  const wrote = yield* keyspace
    .within((tx) =>
      Effect.gen(function* () {
        let written = 0;
        for (const [id, doc] of docs) {
          if (!(yield* runPutIfThere(tx, id, 'status', statusColumns(doc)))) continue;
          yield* labelsWritten(tx, 'runs', '', id, doc.metadata.labels);
          written++;
        }
        return written;
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (_err: KeyRefused) => Effect.succeed(0)));
  return wrote;
});

/** A run's observed status as the keyspace holds it, and the revision its row is at. */
export type StatusHeld = { readonly record: StatusRecord; readonly revision: number };

/** A run's row as its status is read off it. */
type StatusRow = { readonly name: string; readonly revision: number; readonly status: string };

/** The rows of the runs `ids` that hold a status, in the order asked. */
const statusRowsOf = (keyspace: Keyspace, ids: readonly string[]) =>
  Effect.forEach(ids, (id) =>
    keyspace.rows.all<StatusRow>('SELECT name, revision, status FROM runs WHERE namespace = ? AND name = ? AND status IS NOT NULL', [
      '',
      id,
    ]),
  ).pipe(Effect.map((rows) => rows.flat()));

/**
 * The observed status the keyspace holds of each of `ids` (every run's where none is given), by the run's id, each read and decoded now:
 * a value that reads as no status, or as a run left unjudged, is left out.
 * @param ids The runs wanted: only these rows' statuses are read.
 */
export const runStatusesHeld = Effect.fn('runStatusesHeld')(function* (ids?: Iterable<string>) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const held = new Map<string, StatusHeld>();
  const wanted = ids === undefined ? undefined : [...ids];
  const rows =
    wanted === undefined
      ? yield* keyspace.rows.all<StatusRow>('SELECT name, revision, status FROM runs WHERE status IS NOT NULL')
      : yield* statusRowsOf(keyspace, wanted);
  for (const { name, status, revision } of rows) {
    const record = recordIn(status);
    if (record !== null && 'status' in record) held.set(name, { record, revision });
  }
  return held;
});

/**
 * What a join reads of a part's run: its state in the list, what it is on (`partOn`), absent where nothing of it runs here nor waits on a
 * condition and for a run left unjudged, whether its status is `failed`, as a run whose check was refused reads while it waits on a
 * person, and what it asks of a person in words, absent where it asks nothing.
 */
export type PartState = { readonly state: RunState; readonly on?: PartOn; readonly failed: boolean; readonly needs?: string };

/** What a status document says of its run as a part (`PartState`). */
const partStateOf = (doc: StatusDoc) => {
  const state = stateOfDoc(doc);
  if ('unjudged' in doc) return { state, failed: false } satisfies PartState;
  const on = partOn(
    doc.status.steps.map(({ reason, queuedFor, checking }) => ({ reason, queued: Boolean(queuedFor), checking: checking ?? null })),
  );
  const said = { state, ...(on === null ? {} : { on }), failed: runEndingOf(doc.status.status) === 'broken' };
  const needs = state === 'waiting' ? doc.status.waitingOnYouWords?.join('; ') : undefined;
  return { ...said, ...(needs ? { needs } : {}) } satisfies PartState;
};

/**
 * What the keyspace holds of each of `ids` as a part of a split, by the run's id: a run with no row, or with no status yet, is left out.
 * @param ids The runs wanted.
 */
export const partStates = Effect.fn('partStates')(function* (ids: readonly string[]) {
  const keyspace = yield* keyspaceAt(keyspaceFile(yield* StoreRoot)).pipe(Effect.orDie);
  const read = new Map<string, PartState>();
  for (const { name, status } of yield* statusRowsOf(keyspace, [...new Set(ids)])) {
    const doc = recordIn(status);
    if (doc !== null) read.set(name, partStateOf(doc));
  }
  return read;
});

/**
 * One run's row as the run read alone is laid: its revision, which a list stamps the run with, and the wall time and clock its status
 * record serves (`servedStatus`), a going run's measured to `asOf`. None where the run has no row; `timed` holds neither where the run
 * is not yet observed, is left unjudged, or its record is older than the frame. `pending` holds each ask of a person's the run has not
 * picked up, by its step, read against the same record a list reads it against.
 * @param id The run's id.
 * @param asOf The instant the read is made at, in epoch ms.
 */
export const runRowOf = Effect.fn('runRowOf')(function* (id: string, asOf: number) {
  const home = yield* StoreRoot;
  const keyspace = yield* keyspaceAt(keyspaceFile(home)).pipe(Effect.orDie);
  const [row] = yield* keyspace.rows.all<{ readonly revision: number; readonly status: string | null; readonly asks: string | null }>(
    `SELECT revision, status, ${ASKS_OF} FROM runs WHERE namespace = ? AND name = ?`,
    ['', id],
  );
  if (row === undefined) return undefined;
  const record = row.status === null ? null : recordIn(row.status);
  const served = record !== null && 'status' in record ? servedStatus(record, asOf) : undefined;
  const timed = {
    ...(served?.wallMs === undefined ? {} : { wallMs: served.wallMs }),
    ...(served?.clock === undefined ? {} : { clock: served.clock }),
  };
  const steps = row.asks !== null && record !== null && 'status' in record ? stepsAsked(record.status.steps, row.asks) : [];
  const pending = new Map(steps.flatMap(({ name, pendingAsk }) => (pendingAsk === undefined ? [] : [[name, pendingAsk] as const])));
  return { revision: row.revision, timed, pending };
});
