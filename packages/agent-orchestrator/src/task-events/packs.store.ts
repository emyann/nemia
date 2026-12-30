/**
 * The packed journals of settled tasks: `task_packs`, one row a pack, the entries of several tasks compressed together as one blob, and
 * `packed_tasks`, one row a task, which says the pack that holds it. Tasks are packed together because those of a run repeat each other:
 * one packed alone gives back about half as much.
 *
 * A pack is written, and the rows it takes the place of deleted, in one transaction (`packWritten`), so a journal is whole or packed at
 * any moment, never both and never neither. It keeps each entry's text as its row held it. A pack's id is never given again and a task
 * only ever leaves a pack, so what was read of a pack stays true of each task `packed_tasks` still says it holds.
 *
 * This file speaks plain types and imports nothing of the runtime (`test/boundary.test.ts`): what a journal says to the runtime is made by
 * the function the sweep hands in, and kept as JSON. `task-events.store.ts` reads a packed task and its rows as one journal.
 */
import zlib from 'node:zlib';
import { Effect, Schema } from 'effect';
import type { Keyspace, KeyTxn } from '../keyspace/keyspace.store.ts';

/** The reads of the rows a transaction and the keyspace both give. */
type Reads = Keyspace['rows'];

/** A task's journal in a pack: the text of each of its entries, in order. */
type PackedJournal = { readonly task: string; readonly docs: readonly string[] };

const PackText = Schema.fromJsonString(Schema.Array(Schema.Struct({ task: Schema.String, docs: Schema.Array(Schema.String) })));
const decodedPack = Schema.decodeUnknownSync(PackText);

/** Brotli's quality 5: smaller packs here than gzip's or zstd's at their defaults, a pack made in a few milliseconds. */
const QUALITY = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } };

/**
 * The journals as a pack's bytes: their JSON, compressed.
 * @param journals The journals to pack, in order.
 */
export const packBytesOf = (journals: readonly PackedJournal[]) =>
  new Uint8Array(zlib.brotliCompressSync(JSON.stringify(journals), QUALITY));

/**
 * The journals a pack's bytes hold, by task.
 * @param bytes A pack's `doc`.
 */
export const journalsOfPack = (bytes: Uint8Array) =>
  new Map(decodedPack(zlib.brotliDecompressSync(bytes).toString('utf8')).map((journal) => [journal.task, journal.docs]));

/** The pack a process read last, decoded, so that the tasks of a run, side by side in one, are read by one decompression. */
export type LastPack = { id: number; journals: ReadonlyMap<string, readonly string[]> };

/** What a process keeps of the packs: the one it read last, or undefined before it reads one. */
export type PackKept = { last: LastPack | undefined };

/** The journals of the pack `id`, off `kept` where it was the last one read; none where no such pack is there any more. */
const packRead = (rows: Reads, id: number, kept: PackKept) =>
  Effect.gen(function* () {
    if (kept.last?.id === id) return kept.last.journals;
    const [row] = yield* rows.all<{ doc: Uint8Array }>('SELECT doc FROM task_packs WHERE id = ?', [id]);
    if (row === undefined) return new Map() as LastPack['journals'];
    kept.last = { id, journals: journalsOfPack(row.doc) };
    return kept.last.journals;
  });

/**
 * The texts of a task's packed entries, in order; none for a task not packed.
 * @param rows The reads of the keyspace, or of the transaction the caller is in.
 * @param task The task.
 * @param kept What this process keeps of the packs.
 */
export const packedDocs = (rows: Reads, task: string, kept: PackKept) =>
  Effect.gen(function* () {
    const [row] = yield* rows.all<{ pack: number }>('SELECT pack FROM packed_tasks WHERE task = ?', [task]);
    if (row === undefined) return [];
    return (yield* packRead(rows, row.pack, kept)).get(task) ?? [];
  });

/**
 * The texts of a task's entries after its first `from`, in order: the packed ones, then its rows. The rows are read first, so that a task
 * packed between the two reads is found in its pack, and the rows the pack holds too are left out.
 * @param rows The reads of the keyspace.
 * @param task The task.
 * @param from How many of its entries the caller has.
 * @param kept What this process keeps of the packs.
 */
export const taskDocs = (rows: Reads, task: string, from: number, kept: PackKept) =>
  Effect.gen(function* () {
    const found = yield* rows.all<{ seq: number; doc: string }>(
      'SELECT seq, doc FROM task_events WHERE task = ? AND seq > ? ORDER BY seq',
      [task, from],
    );
    const packed = yield* packedDocs(rows, task, kept);
    return [...packed.slice(from), ...found.filter((row) => row.seq > packed.length).map((row) => row.doc)];
  });

/**
 * The settled tasks whose journal is whole and that nothing was appended to since their mark: each with how many entries it has, their
 * bytes, and when it had its last one, in milliseconds. One whose last entry says no time is left out, and stays whole. In id order, so
 * that the tasks of a run stand side by side.
 * @param rows The reads of the keyspace.
 */
export const quietTasks = (rows: Reads) =>
  Effect.map(
    rows.all<{ id: string; events: number; at: string | null }>(
      `SELECT id, events, (SELECT json_extract(doc, '$.at') FROM task_events WHERE task = tasks.id AND seq = tasks.events) AS at
       FROM tasks WHERE marked_events = events AND NOT EXISTS (SELECT 1 FROM packed_tasks WHERE task = tasks.id) ORDER BY id`,
    ),
    (found) =>
      found.flatMap(({ id, events, at }) => {
        const quietSince = Date.parse(at ?? '');
        return Number.isNaN(quietSince) ? [] : [{ id, events, quietSince }];
      }),
  );

/** A task to pack: its id and the entries it had when it was found quiet. */
type ToPack = { readonly id: string; readonly events: number };

/**
 * The bytes of a task's rows.
 * @param rows The reads of the keyspace.
 * @param task The task.
 */
export const journalBytes = (rows: Reads, task: string) =>
  Effect.map(
    rows.all<{ bytes: number | null }>('SELECT SUM(OCTET_LENGTH(doc)) AS bytes FROM task_events WHERE task = ?', [task]),
    ([row]) => row?.bytes ?? 0,
  );

/** The rows of a task read to be packed, in order; undefined where it is packed, gone, no longer settled, or not as it was found. */
const rowsToPack = (tx: KeyTxn, { id, events }: ToPack) =>
  Effect.gen(function* () {
    const [still] = yield* tx.rows.all(
      `SELECT 1 FROM tasks WHERE id = ? AND events = ? AND marked_events = events
       AND NOT EXISTS (SELECT 1 FROM packed_tasks WHERE task = tasks.id)`,
      [id, events],
    );
    if (still === undefined) return undefined;
    const found = yield* tx.rows.all<{ cursor: number; doc: string }>('SELECT cursor, doc FROM task_events WHERE task = ? ORDER BY seq', [
      id,
    ]);
    const [first, last] = [found[0], found.at(-1)];
    if (first === undefined || last === undefined || found.length !== events) return undefined;
    const docs = found.map((row) => row.doc);
    const bytes = docs.reduce((sum, doc) => sum + Buffer.byteLength(doc), 0);
    return { task: id, docs, bytes, first: first.cursor, last: last.cursor };
  });

/**
 * One pack written of `tasks`, and their rows deleted, in one transaction. Each task is judged again in it, and one that moved since it was
 * found is left as it is. Answers how many journals were packed, the bytes of their entries and the bytes of the pack.
 * @param keyspace The store's keyspace.
 * @param tasks The tasks to pack, as `quietTasks` found them.
 * @param summaryOf What the runtime says of a journal's entries, kept with the task as JSON (`packedSummaries`).
 */
export const packWritten = (keyspace: Keyspace, tasks: readonly ToPack[], summaryOf: (entries: readonly unknown[]) => unknown) =>
  keyspace
    .within((tx) =>
      Effect.gen(function* () {
        const found = (yield* Effect.forEach(tasks, (task) => rowsToPack(tx, task))).filter((journal) => journal !== undefined);
        if (found.length === 0) return { journals: 0, bytes: 0, packed: 0 };
        const pack = packBytesOf(found.map(({ task, docs }) => ({ task, docs })));
        const lastCursor = Math.max(...found.map((journal) => journal.last));
        const [made] = yield* tx.rows.all<{ id: number }>('INSERT INTO task_packs (last_cursor, doc) VALUES (?, ?) RETURNING id', [
          lastCursor,
          pack,
        ]);
        if (made === undefined) return yield* Effect.die(new Error('The database gave the pack it wrote no id.'));
        for (const { task, docs, bytes, first } of found) {
          yield* tx.rows.run('INSERT INTO packed_tasks (task, pack, events, first_cursor, bytes, summary) VALUES (?, ?, ?, ?, ?, ?)', [
            task,
            made.id,
            docs.length,
            first,
            bytes,
            JSON.stringify(summaryOf(docs.map((doc) => jsonOf(doc)))),
          ]);
          yield* tx.rows.run('DELETE FROM task_events WHERE task = ?', [task]);
        }
        return { journals: found.length, bytes: found.reduce((sum, journal) => sum + journal.bytes, 0), packed: pack.length };
      }),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));

/**
 * An entry's text as the value it holds.
 * @param doc The text of an entry, as its row holds it.
 */
export const jsonOf = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Unknown));

/**
 * The packs `ids` written again without the tasks no longer in them, one left with none deleted: what a forget does in its transaction,
 * once the tasks' rows are gone, so that no pack holds a text of a task forgotten.
 * @param tx The transaction the tasks were forgotten in.
 * @param ids The packs that held them.
 */
export const packsWithoutGone = (tx: KeyTxn, ids: readonly number[]) =>
  Effect.forEach(
    ids,
    (id) =>
      Effect.gen(function* () {
        const left = new Set(
          (yield* tx.rows.all<{ task: string }>('SELECT task FROM packed_tasks WHERE pack = ?', [id])).map((row) => row.task),
        );
        if (left.size === 0) return yield* tx.rows.run('DELETE FROM task_packs WHERE id = ?', [id]);
        const journals = yield* packRead(tx.rows, id, { last: undefined });
        const kept = [...journals].filter(([task]) => left.has(task)).map(([task, docs]) => ({ task, docs }));
        yield* tx.rows.run('UPDATE task_packs SET doc = ? WHERE id = ?', [packBytesOf(kept), id]);
      }),
    { discard: true },
  );

/**
 * What the runtime said of each packed journal (`packWritten`'s `summaryOf`), by task, with the entries it had then and the cursor of its
 * first, which is what the task's stamp is made of.
 * @param rows The reads of the keyspace.
 */
export const packedSummaries = (rows: Reads) =>
  rows.all<{ task: string; events: number; first: number; summary: string }>(
    'SELECT task, events, first_cursor AS first, summary FROM packed_tasks',
  );

/**
 * The feed's cursor of the last entry packed, 0 where none is: a reader from before it may have missed entries the feed no longer holds.
 * @param rows The reads of the keyspace.
 */
export const packedTo = (rows: Reads) =>
  Effect.map(rows.all<{ floor: number | null }>('SELECT MAX(last_cursor) AS floor FROM task_packs'), ([row]) => row?.floor ?? 0);
