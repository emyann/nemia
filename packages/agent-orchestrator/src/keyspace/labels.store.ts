/**
 * A kind's labels as rows of the `labels` table (`kind`, `namespace`, `name`, `key`, `value`, indexed on `kind`, `key`, `value`),
 * written by the kind's door in the transaction of the record they come from, and the selectors of the kind's list answered by a query
 * over them: a list asked for a label keeps the names the query returns, and decodes no record it does not return. The keyspace parses
 * no record: the door says which labels a record has.
 */
import { Effect } from 'effect';
import type { TableName } from './keyspace.ts';
import type { Cell, KeyTxn } from './keyspace.store.ts';

/** One clause of a selector (the grammar of `src/watch/selector.ts`): a key compared with one value, with a list, or named alone. */
export type LabelClause =
  | { readonly key: string; readonly op: '='; readonly value: string }
  | { readonly key: string; readonly op: '!='; readonly value: string }
  | { readonly key: string; readonly op: 'in'; readonly values: readonly string[] }
  | { readonly key: string; readonly op: 'notin'; readonly values: readonly string[] }
  | { readonly key: string; readonly op: 'exists' };

/** The selectors of a list: the clauses of one all hold, and one selector of them does. */
export type LabelSelectors = readonly (readonly LabelClause[])[];

/**
 * The labels of the record `name` of `kind` in `namespace` written whole over what was, in the transaction `tx` is.
 * @param tx The transaction.
 * @param kind The kind of the record, as its list names it.
 * @param namespace The record's namespace, empty for a cluster-scoped one.
 * @param name The record's name.
 * @param labels The record's labels, by key.
 */
export const labelsPut = (tx: KeyTxn, kind: string, namespace: string, name: string, labels: Readonly<Record<string, string>>) =>
  Effect.gen(function* () {
    yield* labelsDrop(tx, kind, namespace, name);
    for (const [key, value] of Object.entries(labels))
      yield* tx.rows.run('INSERT INTO labels (kind, namespace, name, key, value) VALUES (?, ?, ?, ?, ?)', [
        kind,
        namespace,
        name,
        key,
        value,
      ]);
  });

/**
 * The labels of the record `name` of `kind` in `namespace` deleted, in the transaction `tx` is.
 * @param tx The transaction.
 * @param kind The kind of the record.
 * @param namespace The record's namespace.
 * @param name The record's name.
 */
export const labelsDrop = (tx: KeyTxn, kind: string, namespace: string, name: string) =>
  tx.rows.run('DELETE FROM labels WHERE kind = ? AND namespace = ? AND name = ?', [kind, namespace, name]);

/** The SQL of one clause over the row aliased `t`, its parameters appended to `params`. */
const clauseSql = (kind: string, clause: LabelClause, params: Cell[]) => {
  const held = (more: string) =>
    `EXISTS (SELECT 1 FROM labels AS l WHERE l.kind = ? AND l.namespace = t.namespace AND l.name = t.name AND l.key = ?${more})`;
  params.push(kind, clause.key);
  if (clause.op === 'exists') return held('');
  if (clause.op === '=' || clause.op === '!=') {
    params.push(clause.value);
    return clause.op === '=' ? held(' AND l.value = ?') : `NOT ${held(' AND l.value = ?')}`;
  }
  params.push(...clause.values);
  const listed = held(` AND l.value IN (${clause.values.map(() => '?').join(', ')})`);
  return clause.op === 'in' ? listed : `NOT ${listed}`;
};

/**
 * The names of the rows of `table` in the empty namespace whose labels `selectors` select: every row where none is given.
 * @param from The keyspace or the transaction read through.
 * @param table The table of the kind.
 * @param kind The kind of the rows, as its labels are kept under.
 * @param selectors The selectors: the clauses of one all hold, and one selector of them does.
 */
export const labelled = (
  from: { readonly rows: Pick<KeyTxn['rows'], 'all'> },
  table: TableName,
  kind: string,
  selectors: LabelSelectors,
) => {
  const params: Cell[] = [];
  const any = selectors.map((clauses) => `(${clauses.map((clause) => clauseSql(kind, clause, params)).join(' AND ') || '1'})`).join(' OR ');
  return Effect.map(
    from.rows.all<{ readonly name: string }>(
      `SELECT t.name FROM ${table} AS t WHERE t.namespace = ''${selectors.length === 0 ? '' : ` AND (${any})`} ORDER BY t.name`,
      params,
    ),
    (rows) => new Set(rows.map((row) => row.name)) as ReadonlySet<string>,
  );
};
