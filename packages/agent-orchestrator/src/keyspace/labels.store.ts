/**
 * The labels of the rows of a kind's table, in the `labels` table (`kind`, `namespace`, `name`, `key`, `value`), shared by every kind that
 * selects by label: a row's whole map written in the transaction that writes the row (`labelsWritten`), and a label selector
 * (`parseSelectors`, `src/watch/selector.ts`) rendered to SQL over it (`labelsWhere`), which keeps what `selectsLabels` keeps of the
 * same maps.
 * Names no kind: the caller says which.
 */
import { Effect } from 'effect';
import type { Clause, Selectors } from '../watch/selector.ts';
import type { TableName } from './keyspace.ts';
import type { Cell, KeyTxn } from './keyspace.store.ts';

/** The selectors of a list, as `labelled` takes them: the clauses of one all hold, and one selector of them does. */
export type LabelSelectors = Selectors;

/**
 * A row's labels replaced by `labels`, whole, in the transaction `tx`.
 * @param tx The transaction the row is written in.
 * @param kind The kind of the row, as its table is named.
 * @param namespace The row's namespace.
 * @param name The row's name.
 * @param labels The row's whole map of labels.
 */
export const labelsWritten = (tx: KeyTxn, kind: string, namespace: string, name: string, labels: Readonly<Record<string, string>>) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM labels WHERE kind = ? AND namespace = ? AND name = ?', [kind, namespace, name]);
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
 * A SQL condition on `labels` for one clause of a selector, and the parameters its `?` take, for the row at `row` (`namespace`,
 * `name` columns), a row of the empty namespace. A clause a label must meet starts from the labels, found by their key and value
 * (`labels_selector_index`), and names the rows that carry it; the `+` keeps SQLite off the primary key there, which would read the
 * labels of every row. A clause a row meets by lacking a label is asked of each row.
 */
const clauseSql = (kind: string, row: string, clause: Clause) => {
  const here = `FROM labels AS l WHERE l.kind = ? AND l.namespace = ${row}.namespace AND l.name = ${row}.name AND l.key = ?`;
  const carrying = `${row}.name IN (SELECT l.name FROM labels AS l WHERE l.kind = ? AND +l.namespace = '' AND l.key = ?`;
  const base: Cell[] = [kind, clause.key];
  if (clause.op === 'exists') return { text: `${carrying})`, params: base };
  if (clause.op === '=') return { text: `${carrying} AND l.value = ?)`, params: [...base, clause.value] };
  if (clause.op === '!=') return { text: `NOT EXISTS (SELECT 1 ${here} AND l.value = ?)`, params: [...base, clause.value] };
  const marks = clause.values.map(() => '?').join(', ');
  return {
    text: clause.op === 'in' ? `${carrying} AND l.value IN (${marks}))` : `NOT EXISTS (SELECT 1 ${here} AND l.value IN (${marks}))`,
    params: [...base, ...clause.values],
  };
};

/**
 * The SQL condition that keeps the rows of `table` whose labels `selectors` select: the clauses of one selector AND'd, the selectors OR'd,
 * a condition true of every row where none is given.
 * @param kind The kind of the rows, as the `labels` table holds it.
 * @param row The alias or name of the table in the query, whose `namespace` and `name` columns name the row, every one of them in the
 * empty namespace.
 * @param selectors The parsed selectors.
 */
export const labelsWhere = (kind: string, row: string, selectors: Selectors) => {
  if (selectors.length === 0) return { text: '1 = 1', params: [] as Cell[] };
  const params: Cell[] = [];
  const ors = selectors.map((clauses) => {
    if (clauses.length === 0) return '1 = 1';
    const ands = clauses.map((clause) => {
      const one = clauseSql(kind, row, clause);
      params.push(...one.params);
      return one.text;
    });
    return `(${ands.join(' AND ')})`;
  });
  return { text: `(${ors.join(' OR ')})`, params };
};

/**
 * A row's labels deleted, in the transaction `tx`.
 * @param tx The transaction the row is deleted in.
 * @param kind The kind of the row, as its labels are kept under.
 * @param namespace The row's namespace.
 * @param name The row's name.
 */
export const labelsDrop = (tx: KeyTxn, kind: string, namespace: string, name: string) =>
  tx.rows.run('DELETE FROM labels WHERE kind = ? AND namespace = ? AND name = ?', [kind, namespace, name]);

/**
 * The names of the rows of `table` in the empty namespace whose labels `selectors` select (`labelsWhere`): every row where none is given.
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
  const where = labelsWhere(kind, 't', selectors);
  return Effect.map(
    from.rows.all<{ readonly name: string }>(
      `SELECT t.name FROM ${table} AS t WHERE t.namespace = '' AND ${where.text} ORDER BY t.name`,
      where.params,
    ),
    (rows) => new Set(rows.map((row) => row.name)) as ReadonlySet<string>,
  );
};
