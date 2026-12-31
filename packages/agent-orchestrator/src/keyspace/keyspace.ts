/**
 * The keyspace's decisions, proved law by law (contracts/keyspace.contract.ts), each asked by the store (`keyspace.store.ts`) inside the
 * SQLite transaction that read what it is handed: what a write does to its key (`keyspaceWrite`), where a watch starts (`watchStart`),
 * how far a compaction reaches (`compactTo`), what opening a file asks of its tables (`schemaDue`), whether a write's pointers hold
 * (`pointersHold`), and when the file is rebuilt (`shrinkDue`). Pure.
 */
import type { CompactTo, KeyspaceWrite, PointersHold, SchemaDueOf, ShrinkDue, WatchStartOf } from '../../contracts/keyspace.contract.ts';

export type { FileSpace, Held, PointerRefusal, WriteRefusal, WriteVerb } from '../../contracts/keyspace.contract.ts';

/**
 * The tables whose rows are one text, `doc`, a cluster-scoped record kept as it was: the factories' records, the frozen store's, the
 * conversions' marks and the definition index.
 */
const DOC_TABLES = ['factories', 'access', 'retention', 'servers', 'applied', 'frozen', 'conversions', 'definitions'] as const;

/** A table of `DOC_TABLES`. */
export type DocTable = (typeof DOC_TABLES)[number];

/**
 * Whether a table is a doc table, one whose rows are one text.
 * @param table The table.
 */
export const isDocTable = (table: TableName): table is DocTable => DOC_TABLES.some((doc) => doc === table);

/** The tables the keyspace holds, each a kind's rows written by one shared write (`tables.store.ts`). */
export type TableName = 'files' | 'proposals' | DocTable | RunTable | RowTable | AccessTable;

/**
 * The cluster-scoped tables whose rows are a record's `doc` beside the columns its door reads, each written by its door's rows
 * (`rows.store.ts`): the inbox's cards, the tick's tries of them, subscriptions and their deliveries, catalogs, and the deletes of
 * factories.
 */
export const ROW_TABLES = ['cards', 'card_tries', 'subscriptions', 'deliveries', 'catalogs', 'factory_deletions'] as const;

/** A table of `ROW_TABLES`. */
export type RowTable = (typeof ROW_TABLES)[number];

/**
 * The tables of access control: the roles and role bindings of a factory (namespaced) and the store-wide ones, each written by the one
 * shared write because a watch replays them (`role.store.ts`).
 */
export type AccessTable = 'roles' | 'cluster_roles' | 'role_bindings' | 'cluster_role_bindings';

/** The tables of a run's row and what hangs from it, whose rows are written by `runPut` and the rows beside it (`runs/rows.store.ts`). */
export type RunTable = 'runs' | 'card_claims' | 'run_forgetting';

/** The tables whose rows are in a namespace, the first segment of their key's rest; every other table's rows are cluster-scoped. */
const NAMESPACED_TABLES: readonly TableName[] = ['files', 'proposals', 'roles', 'role_bindings'];

/** Every table's name: a key names a table by a whole segment. */
const TABLE_NAMES: readonly TableName[] = [
  'files',
  'proposals',
  ...DOC_TABLES,
  ...ROW_TABLES,
  'roles',
  'cluster_roles',
  'role_bindings',
  'cluster_role_bindings',
];

/**
 * The table a key or a prefix of keys belongs to, where it is under `/registry/<table>/` of one of the keyspace's tables.
 * @param key The key, or a prefix of keys.
 */
export const tableOfKey = (key: string) => TABLE_NAMES.find((table) => key.startsWith(`/registry/${table}/`));

/**
 * The key a table's row is published under to the process's `StoreWrites` hub.
 * @param table The table.
 * @param namespace The row's namespace, empty for a cluster-scoped row.
 * @param name The row's name.
 */
export const tableKeyOf = (table: TableName, namespace: string, name: string) =>
  `/registry/${table}/${namespace === '' ? '' : `${namespace}/`}${name}`;

/**
 * The row a key under a table's prefix names: its table, its namespace (empty for a cluster-scoped table) and its name; undefined
 * for any other key, and for a key of a namespaced table that names no row. The inverse of `tableKeyOf`.
 * @param key The key.
 */
export const tableRowOf = (key: string) => {
  const table = tableOfKey(key);
  if (table === undefined) return undefined;
  const rest = key.slice(`/registry/${table}/`.length);
  if (!NAMESPACED_TABLES.includes(table)) return rest === '' ? undefined : { table, namespace: '', name: rest };
  const at = rest.indexOf('/');
  return at < 0 ? undefined : { table, namespace: rest.slice(0, at), name: rest.slice(at + 1) };
};

/**
 * A write of a row decided against the row its place holds and the store's head.
 * @param held The row the table holds at the write's place, or null where it holds none.
 * @param write The write: its verb, the revision it names, and its record's size in bytes.
 * @param head The store's highest revision.
 * @param ceiling The largest record the store holds, in bytes.
 */
export const keyspaceWrite: KeyspaceWrite = (held, write, head, ceiling) => {
  if (write.verb !== 'delete' && write.size > ceiling) return { refused: 'too-large' };
  if (write.verb === 'create') {
    if (held !== null) return { refused: 'exists' };
  } else {
    if (held === null) return { refused: 'missing' };
    if (write.expected !== null && write.expected !== held.modRevision) return { refused: 'stale' };
  }
  const revision = head + 1;
  return {
    written: {
      revision,
      createRevision: write.verb === 'create' || held === null ? revision : held.createRevision,
      deleted: write.verb === 'delete',
    },
  };
};

/**
 * Where a watch from `from` starts.
 * @param from The revision the watch asks to start after.
 * @param compacted The revision the store has compacted up to.
 * @param head The store's highest revision.
 */
export const watchStart: WatchStartOf = (from, compacted, head) => {
  if (from < compacted) return { refused: 'gone' };
  if (from > head) return { refused: 'ahead' };
  return { replayAfter: from };
};

/**
 * The revision a compaction removes superseded rows up to.
 * @param head The store's highest revision.
 * @param compacted The revision the store has compacted up to already.
 * @param seen The head the latest sweep of at least the window ago saw, 0 where none did.
 */
export const compactTo: CompactTo = (head, compacted, seen) => Math.max(compacted, Math.min(seen, head));

/**
 * The migrations opening a file applies, or its refusal where a newer release wrote it or it stops below the oldest the code upgrades from.
 * @param file The highest migration the file has recorded, 0 for a new file.
 * @param code The highest migration the code knows.
 * @param floor The oldest migration a file may stop at and still be upgraded.
 */
export const schemaDue: SchemaDueOf = (file, code, floor) =>
  file > code ? { refused: 'newer' } : file > 0 && file < floor ? { refused: 'older' } : { from: file, to: code };

/**
 * Whether the file is rebuilt now: a quarter of it or more is free and the free space reaches the floor.
 * @param file The file's size and the space its free pages hold, in bytes.
 * @param floor The least free space a rebuild is worth, in bytes.
 */
export const shrinkDue: ShrinkDue = (file, floor) => file.free >= floor && file.free * 4 >= file.size;

/**
 * Whether a write's pointers hold: a delete holds where no live record of another key points to its key, and a create or an update
 * where every key its record points to is live.
 * @param check The write's verb, how many of its pointers name no live key, and how many live records of other keys point to its key.
 */
export const pointersHold: PointersHold = (check) => {
  if (check.verb === 'delete') return check.referrers === 0 ? { held: true } : { refused: 'referenced' };
  return check.dangling === 0 ? { held: true } : { refused: 'dangling' };
};

/**
 * The first string after every string `prefix` begins: its last character moved one up, the upper end of a range of names.
 * @param prefix The prefix, not empty.
 */
export const pastPrefix = (prefix: string) => `${prefix.slice(0, -1)}${String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1)}`;
