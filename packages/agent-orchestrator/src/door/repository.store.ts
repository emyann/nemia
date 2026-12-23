/**
 * The repository layer: how a door asks the tables it owns. A door declares its table once (`repositoryOf`) with the filters it answers
 * by, each a condition written beside the declaration, and is answered a page at a time (`page`), or a count (`count`). There is no read
 * of a table whole: a page asked with no limit holds the list's default (`LIST_PAGE`), and none holds more than its most, so a caller
 * that names no limit costs a page, never the store. Work that must go through every object walks the pages (`walked`), one page in
 * memory at a time, and keeps only what it makes of each. It names no aggregate.
 */
import { Effect } from 'effect';
import { LIST_PAGE } from 'objects';
import type { TableName } from '../keyspace/index.ts';
import type { Cell, KeyTxn } from '../keyspace/keyspace.store.ts';
import { badLimit, pageSizeOf } from '../object/page.ts';
import type { Answered, Asked } from './asked.ts';

/** The reads a repository asks: a keyspace's, or a transaction's. */
type Reader = { readonly rows: Pick<KeyTxn['rows'], 'all'> };

/** A filter's condition: its SQL over the table's columns, and the values it binds. */
type Condition = { readonly sql: string; readonly params: readonly Cell[] };

/** The filters a table is asked by, each its condition for the value asked. */
type Filters = Readonly<Record<string, (value: never) => Condition>>;

/** What a read asks of a table: a value for each filter it is narrowed by, every one held. */
export type WhereOf<F extends Filters> = { readonly [K in keyof F]?: Parameters<F[K]>[0] };

/** How many objects a walk holds at a time, unless it says: enough that a store's records are read in few queries, few enough to hold. */
const WALK_PAGE = 50;

/**
 * A filter on a column that holds the value asked.
 * @param column The column.
 */
export const holds = (column: string) => (value: string) => ({ sql: `${column} = ?`, params: [value] }) satisfies Condition;

/**
 * The repository of `table`, whose rows are named within the empty namespace.
 * @param table The table the door owns.
 * @param filters The filters its reads are narrowed by.
 */
export const repositoryOf = <F extends Filters>(table: TableName, filters: F) => {
  const narrowed = (where: WhereOf<F> = {}) => {
    const held = Object.entries(where)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => filters[name]?.(value as never))
      .filter((condition) => condition !== undefined);
    return {
      sql: ["namespace = ''", ...held.map((condition) => `(${condition.sql})`)].join(' AND '),
      params: held.flatMap((condition) => condition.params),
    } satisfies Condition;
  };
  return {
    page: <R extends { readonly name: string }>(from: Reader, columns: string, asked: Asked<WhereOf<F>> = {}) =>
      Effect.gen(function* () {
        const size = pageSizeOf(asked.limit ?? null, LIST_PAGE);
        if (size === undefined) return yield* badLimit(asked.limit ?? null);
        const { sql, params } = narrowed(asked.where);
        const rows = yield* from.rows.all<R>(`SELECT ${columns} FROM ${table} WHERE ${sql} AND name > ? ORDER BY name LIMIT ?`, [
          ...params,
          asked.after ?? '',
          size + 1,
        ]);
        const items = rows.slice(0, size);
        const last = items.at(-1);
        return { items, ...(rows.length > size && last !== undefined ? { next: last.name } : {}) } satisfies Answered<R>;
      }),
    count: (from: Reader, where?: WhereOf<F>) => {
      const { sql, params } = narrowed(where);
      return Effect.map(
        from.rows.all<{ readonly n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${sql}`, params),
        (rows) => rows[0]?.n ?? 0,
      );
    },
  };
};

/**
 * What `each` makes of every object `read` pages through, in order, one page in memory at a time: `each` is handed a page and answers what
 * is kept of it. Stops after the first page `how.enough` says so of what is kept so far.
 * @param read Reads one page, starting after the name it is given.
 * @param each What is kept of a page's objects.
 * @param how Whether what is kept answers already (`enough`; never, where not given), and how many objects a page holds (`size`).
 */
export const walked = <T, P, E, R, E2, R2>(
  read: (asked: { readonly after?: string; readonly limit: number }) => Effect.Effect<Answered<T>, E, R>,
  each: (items: readonly T[]) => Effect.Effect<readonly P[], E2, R2>,
  how: { readonly enough?: (kept: readonly P[]) => boolean; readonly size?: number } = {},
) =>
  Effect.gen(function* () {
    const { enough = () => false, size = WALK_PAGE } = how;
    const kept: P[] = [];
    let after: string | undefined;
    do {
      const page: Answered<T> = yield* read({ limit: size, ...(after === undefined ? {} : { after }) });
      for (const one of yield* each(page.items)) kept.push(one);
      after = enough(kept) ? undefined : page.next;
    } while (after !== undefined);
    return kept satisfies P[];
  });
