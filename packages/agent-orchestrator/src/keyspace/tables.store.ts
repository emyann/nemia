/**
 * The keyspace's tables: a kind that has moved out of Kine's table (`kine`) is rows of a table of its own, each written by one shared
 * write, `tableWrite`, inside the transaction of the keyspace (`keyspace.store.ts`) on the same client, so one revision counter
 * (`store_revision`) serves both layouts. A write is decided by `keyspaceWrite` against the row's revision (a table keeps no tombstone: a
 * deleted row reads as none), its pointers by `pointersHold` (SQL foreign keys to `files` stand behind it), and it adds one row to the
 * change log (`changes`) that a watch of the kind replays. Rows are keyed by (`namespace`, `name`); a cluster-scoped row has the empty
 * namespace. The keyspace imports nothing of a kind: the doors own what a row's columns say.
 */
import { Data, Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import { keyspaceWrite, pointersHold, type Held, type TableName, type WriteVerb } from './keyspace.ts';

/** A column's value as a write sets it. */
export type Cell = string | number | null;

/**
 * A write of one row of a table: its verb, the row's place, the revision the writer read it at (null where it names none), the columns
 * a create or an update sets (a delete's are not read), the names of the Files of its namespace the row names, the columns a create or
 * an update sets to the write's own revision (`revisionColumns`, where a row keeps the revision a part of it last moved at), and the key
 * the write is announced under (`published`, where it is not the table's own key: a write of a part that must not wake what the row's
 * key wakes).
 */
export type TableWriteOf = {
  readonly verb: WriteVerb;
  readonly namespace: string;
  readonly name: string;
  readonly expected: number | null;
  readonly columns: Readonly<Record<string, Cell>>;
  readonly files: readonly string[];
  readonly revisionColumns?: readonly string[];
  readonly published?: string;
};

/** A row as a table write leaves it: its place and its revisions. */
export type TableRowAt = { readonly namespace: string; readonly name: string; readonly revision: number; readonly createRevision: number };

/**
 * The key a table's row is published under to the process's `StoreWrites` hub, as Kine's keys are.
 * @param table The table.
 * @param namespace The row's namespace, empty for a cluster-scoped row.
 * @param name The row's name.
 */
export const tableKeyOf = (table: TableName, namespace: string, name: string) =>
  `/registry/${table}/${namespace === '' ? '' : `${namespace}/`}${name}`;

/** The size of a row's `doc` column in bytes, which the keyspace's ceiling bounds. */
const docSize = (columns: Readonly<Record<string, Cell>>) => {
  const doc = columns.doc;
  return typeof doc === 'string' ? Buffer.byteLength(doc, 'utf8') : 0;
};

/** A table write refused: why (`keyspaceWrite` and `pointersHold` say), the row's place, the revision it is at, and the File at fault. */
export class TableRefused extends Data.TaggedError('TableRefused')<{
  readonly refusal: 'exists' | 'missing' | 'stale' | 'too-large' | 'dangling' | 'referenced';
  readonly namespace: string;
  readonly name: string;
  readonly at: number | null;
  readonly pointer: string | null;
}> {}

/** The Files among `names` of `namespace` that the `files` table holds none of, each once. */
const filesAbsent = (namespace: string, names: readonly string[]) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const absent: string[] = [];
    for (const name of new Set(names)) {
      const rows = yield* sql`SELECT 1 AS one FROM files WHERE namespace = ${namespace} AND name = ${name}`;
      if (rows.length === 0) absent.push(name);
    }
    return absent;
  });

/** The rows that name the File `name` of `namespace`: `proposals` rows by their columns, and Kine's records pointing to its key. */
const filesReferrers = (namespace: string, name: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const proposals = yield* sql<{ readonly name: string }>`SELECT name FROM proposals
      WHERE namespace = ${namespace} AND (objects_file = ${name} OR result_file = ${name}) ORDER BY name`;
    const pointers = yield* sql<{ readonly name: string }>`SELECT name FROM kine_pointers
      WHERE target = ${`/registry/files/${namespace}/${name}`} ORDER BY name`;
    return [...proposals.map((row) => tableKeyOf('proposals', namespace, row.name)), ...pointers.map((row) => row.name)];
  });

/**
 * One write of a row of `table`: decided against the row's revision and the store's head (`keyspaceWrite`), its pointers judged
 * (`pointersHold`), then the row written, one row added to the change log and the head moved to the write's revision, in the
 * transaction the caller is in. Fails `TableRefused` as `keyspaceWrite` and `pointersHold` say.
 * @param table The table written.
 * @param write The write: the row's place, its verb and the revision read, its columns and the Files it names.
 * @param ceiling The largest `doc` the table holds, in bytes.
 */
export const tableWrite = (table: TableName, write: TableWriteOf, ceiling: number) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql.unsafe<{ revision: number; created_revision: number }>(
      `SELECT revision, created_revision FROM ${table} WHERE namespace = ? AND name = ?`,
      [write.namespace, write.name],
    );
    const row = rows[0];
    const held: Held | null =
      row === undefined ? null : { createRevision: row.created_revision, modRevision: row.revision, deleted: false };
    const [{ head } = { head: 0 }] = yield* sql<{ head: number }>`SELECT head FROM store_revision`;
    const refuse = (refusal: TableRefused['refusal'], pointer: string | null) =>
      new TableRefused({ refusal, namespace: write.namespace, name: write.name, at: row?.revision ?? null, pointer });
    const decided = keyspaceWrite(
      held,
      { verb: write.verb, expected: write.expected, size: write.verb === 'delete' ? 0 : docSize(write.columns) },
      head,
      ceiling,
    );
    if ('refused' in decided) return yield* refuse(decided.refused, null);
    const dangling = write.verb === 'delete' ? [] : yield* filesAbsent(write.namespace, write.files);
    const referrers = write.verb === 'delete' && table === 'files' ? yield* filesReferrers(write.namespace, write.name) : [];
    const pointed = pointersHold({ verb: write.verb, dangling: dangling.length, referrers: referrers.length });
    if ('refused' in pointed)
      return yield* refuse(
        pointed.refused,
        pointed.refused === 'dangling' ? `/registry/files/${write.namespace}/${dangling[0] ?? ''}` : (referrers[0] ?? null),
      );
    const w = decided.written;
    const moved = new Set(write.revisionColumns ?? []);
    const names = [...Object.keys(write.columns).filter((n) => !moved.has(n)), ...moved];
    const valueOf = (n: string) => (moved.has(n) ? w.revision : (write.columns[n] ?? null));
    if (write.verb === 'create')
      yield* sql.unsafe(
        `INSERT INTO ${table} (namespace, name, revision, created_revision${names.map((n) => `, ${n}`).join('')}) VALUES (?, ?, ?, ?${names.map(() => ', ?').join('')})`,
        [write.namespace, write.name, w.revision, w.createRevision, ...names.map(valueOf)],
      );
    else if (write.verb === 'update')
      yield* sql.unsafe(`UPDATE ${table} SET revision = ?${names.map((n) => `, ${n} = ?`).join('')} WHERE namespace = ? AND name = ?`, [
        w.revision,
        ...names.map(valueOf),
        write.namespace,
        write.name,
      ]);
    else yield* sql.unsafe(`DELETE FROM ${table} WHERE namespace = ? AND name = ?`, [write.namespace, write.name]);
    yield* sql`INSERT INTO changes (revision, kind, namespace, name, created_revision, deleted)
      VALUES (${w.revision}, ${table}, ${write.namespace}, ${write.name}, ${w.createRevision}, ${w.deleted ? 1 : 0})`;
    yield* sql`UPDATE store_revision SET head = ${w.revision}`;
    return { namespace: write.namespace, name: write.name, revision: w.revision, createRevision: w.createRevision } satisfies TableRowAt;
  });
