/**
 * The products of every run read as one list off their rows (`product_folders` and `products`): a page of what a selector keeps, the
 * newest folder first and a folder's files in the order of their paths; what all of it comes to; and one product by its name. It opens no
 * file and writes nothing.
 *
 * What a whole store comes to reads every row, so it is summed a few folders at a time and gives the thread back between them: a file
 * written meanwhile may be counted or not, as it may be in the next page.
 */
import crypto from 'node:crypto';
import { Effect } from 'effect';
import { PRODUCT_FILE_DIGITS, PRODUCT_STATES, productNamed, productNameOf, type ProductState } from 'objects';
import type { RowReads } from '../runs/rows.store.ts';
import type { ProductSelected } from './product-field.ts';

/** How many folders one read of the totals sums, so none holds the thread for long. */
const FOLDERS_A_READ = 256;

/** A product as the list reads it: its row, and what its folder's says of it. */
export type ProductListed = {
  readonly folder: number;
  readonly run: string;
  readonly step: string;
  readonly factory: string;
  /** The deleted factory the file came from, null while its own is there. */
  readonly formerFactory: string | null;
  /** 1 where its run was deleted and the file kept. */
  readonly runGone: number;
  readonly listedAt: string | null;
  readonly version: number;
  readonly path: string;
  readonly state: ProductState;
  readonly size: number | null;
  readonly writtenMs: number | null;
  readonly removing: number;
};

/** What a list keeps: the products of one factory, or of all for null, that a selector keeps. */
export type ProductsAsked = { readonly factory: string | null; readonly selected: ProductSelected };

/** The place of a product in the list: its folder's id, and its path in it. */
export type ProductPlace = Pick<ProductListed, 'folder' | 'path'>;

/** The columns of a product listed, of its folder `f` and its own row `p`. */
const LISTED = `f.id AS folder, f.run, f.step, f.factory, f.former_factory AS formerFactory, f.run_gone AS runGone, f.listed_at AS listedAt, f.version, p.path, p.state, p.size,
  p.written_ms AS writtenMs, p.removing`;

/** The clauses that keep the folders asked, with what each is given. */
const foldersKept = ({ factory, selected: { run, step, factory: former, owner } }: ProductsAsked) => {
  const given = [
    ['f.factory = ?', factory],
    ['f.run = ?', run],
    ['f.step = ?', step],
    ['f.former_factory = ?', former],
  ] as const;
  const asked = given.flatMap(([clause, value]) => (value === null || value === undefined ? [] : [{ clause, value }]));
  const owned = owner === undefined ? [] : [owner === 'removed' ? 'f.run_gone = 1' : 'f.run_gone = 0'];
  return { clauses: [...asked.map((one) => one.clause), ...owned], values: asked.map((one) => one.value) };
};

/** `clauses` as a `WHERE`, all of which a row must keep. */
const where = (clauses: readonly string[]) => (clauses.length === 0 ? '' : `WHERE ${clauses.join(' AND ')}`);

/**
 * At most `limit` of the products asked, those after `after` in the list's order.
 * @param ks The keyspace, or a transaction.
 * @param asked What the list keeps.
 * @param after The place of the last product of the page before, or null for the first page.
 * @param limit The most products answered.
 */
export const productsPaged = (ks: RowReads, asked: ProductsAsked, after: ProductPlace | null, limit: number) => {
  const { clauses, values } = foldersKept(asked);
  const { state } = asked.selected;
  const kept = [
    ...clauses,
    ...(state === undefined ? [] : ['p.state = ?']),
    ...(after === null ? [] : ['f.id <= ?', '(f.id < ? OR p.path > ?)']),
  ];
  return ks.rows.all<ProductListed>(
    `SELECT ${LISTED} FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id
     ${where(kept)} ORDER BY f.id DESC, p.path LIMIT ?`,
    [...values, ...(state === undefined ? [] : [state]), ...(after === null ? [] : [after.folder, after.folder, after.path]), limit],
  );
};

/** What the products of some folders come to: of each state how many and their sizes summed, and how many are after a place of the list. */
type Summed = Readonly<Record<'after' | `${'files' | 'bytes'}_${ProductState}`, number>>;

/** What of `Summed` each state is read by. */
const SUMS = PRODUCT_STATES.map(
  (state) =>
    `COUNT(*) FILTER (WHERE p.state = '${state}') AS files_${state}, COALESCE(SUM(p.size) FILTER (WHERE p.state = '${state}'), 0) AS bytes_${state}`,
).join(', ');

/**
 * What every product asked comes to by its state, and how many are after `last` in the list's order.
 * @param ks The keyspace, or a transaction.
 * @param asked What the list keeps.
 * @param last The place of the last product a page answered, or null where it answered none.
 */
export const productsSummed = Effect.fnUntraced(function* (ks: RowReads, asked: ProductsAsked, last: ProductPlace | null) {
  const { clauses, values } = foldersKept(asked);
  const { state } = asked.selected;
  const none = { files: 0, bytes: 0 };
  const totals = { kept: { ...none }, removed: { ...none }, lost: { ...none } } satisfies Record<ProductState, typeof none>;
  let remaining = 0;
  let from = 0;
  while (true) {
    const [end] = yield* ks.rows.all<{ readonly id: number }>(
      `SELECT f.id FROM product_folders AS f ${where([...clauses, 'f.id > ?'])} ORDER BY f.id LIMIT 1 OFFSET ?`,
      [...values, from, FOLDERS_A_READ - 1],
    );
    const upTo = end?.id ?? Number.MAX_SAFE_INTEGER;
    const summed = yield* ks.rows.all<Summed>(
      `SELECT ${SUMS},
         COUNT(*) FILTER (WHERE f.id < ? OR (f.id = ? AND p.path > ?)) AS after
       FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id
       ${where([...clauses, 'f.id > ?', 'f.id <= ?', ...(state === undefined ? [] : ['p.state = ?'])])}`,
      [last?.folder ?? 0, last?.folder ?? 0, last?.path ?? '', ...values, from, upTo, ...(state === undefined ? [] : [state])],
    );
    for (const one of summed) {
      remaining += one.after;
      for (const each of PRODUCT_STATES) {
        totals[each].files += one[`files_${each}`];
        totals[each].bytes += one[`bytes_${each}`];
      }
    }
    if (end === undefined) return { totals, remaining };
    from = end.id;
    yield* Effect.yieldNow;
  }
});

/** The digits of the sha256 of `path` that its product's name carries. */
const digitsOf = (path: string) => crypto.createHash('sha256').update(path).digest('hex').slice(0, PRODUCT_FILE_DIGITS);

/**
 * The name of the product at `path` of a files folder.
 * @param product The run it is of, its folder's id and its path.
 */
export const productName = (product: Pick<ProductListed, 'run' | 'folder' | 'path'>) =>
  productNameOf({ run: product.run, folder: product.folder, file: digitsOf(product.path) });

/**
 * The product named `name`, undefined where no row is of it.
 * @param ks The keyspace, or a transaction.
 * @param name The name the list gave it.
 */
export const productCalled = (ks: RowReads, name: string) => {
  const parts = productNamed(name);
  if (parts === null) return Effect.succeed(undefined);
  return Effect.map(
    ks.rows.all<ProductListed>(
      `SELECT ${LISTED} FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id WHERE f.id = ? AND f.run = ?`,
      [parts.folder, parts.run],
    ),
    (rows) => rows.find((row) => digitsOf(row.path) === parts.file),
  );
};

/**
 * The products a person asked to remove whose removal is not finished.
 * @param ks The keyspace, or a transaction.
 * @param run The run they are of, or undefined for every run's.
 */
export const productsRemoving = (ks: RowReads, run?: string) =>
  ks.rows.all<ProductListed>(
    `SELECT ${LISTED} FROM products AS p INDEXED BY products_removing_index CROSS JOIN product_folders AS f ON f.id = p.folder
     WHERE p.removing = 1${run === undefined ? '' : ' AND f.run = ?'}`,
    run === undefined ? [] : [run],
  );
