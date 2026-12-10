/**
 * The reads and writes of a cluster-scoped kind's table that its door shares (`cards`, `card_tries`, `subscriptions`, `deliveries`,
 * `catalogs`): each row is its record's `doc` under the empty namespace and the record's name, written through the keyspace's one shared
 * write (`KeyTxn.put`, `tables.store.ts`). The keyspace parses no record: what `doc` says is the door's.
 */
import { Effect } from 'effect';
import type { TableName } from './keyspace.ts';
import type { Cell, KeyTxn } from './keyspace.store.ts';

/** A row of such a table as a read selects it: its name, its revisions and its record's text. */
export type DocRow = { readonly name: string; readonly revision: number; readonly created_revision: number; readonly doc: string };

/** The reads a table's rows are made through: a keyspace's, or a transaction's. */
type Reader = { readonly rows: Pick<KeyTxn['rows'], 'all'> };

/**
 * Every row of `table`, by name.
 * @param from The keyspace or the transaction read through.
 * @param table The table read.
 */
export const docRows = (from: Reader, table: TableName) =>
  from.rows.all<DocRow>(`SELECT name, revision, created_revision, doc FROM ${table} WHERE namespace = '' ORDER BY name`);

/**
 * The row of `table` named `name`, undefined where there is none.
 * @param from The keyspace or the transaction read through.
 * @param table The table read.
 * @param name The row's name.
 */
export const docRow = (from: Reader, table: TableName, name: string) =>
  Effect.map(
    from.rows.all<DocRow>(`SELECT name, revision, created_revision, doc FROM ${table} WHERE namespace = '' AND name = ?`, [name]),
    (rows) => rows[0],
  );

/**
 * The row of `table` named `name` made, or written whole over the one there, in the transaction `tx` is.
 * @param tx The transaction.
 * @param table The table written.
 * @param name The row's name.
 * @param columns The row's columns, `doc` among them.
 */
export const putDocRow = (tx: KeyTxn, table: TableName, name: string, columns: Readonly<Record<string, Cell>>) =>
  Effect.flatMap(docRow(tx, table, name), (there) =>
    tx.put(table, { verb: there === undefined ? 'create' : 'update', namespace: '', name, expected: null, columns, files: [] }),
  );

/**
 * The row of `table` named `name` deleted where there is one, in the transaction `tx` is.
 * @param tx The transaction.
 * @param table The table written.
 * @param name The row's name.
 */
export const dropDocRow = (tx: KeyTxn, table: TableName, name: string) =>
  Effect.flatMap(docRow(tx, table, name), (there) =>
    there === undefined
      ? Effect.succeed(false)
      : Effect.as(tx.put(table, { verb: 'delete', namespace: '', name, expected: null, columns: {}, files: [] }), true),
  );
