/**
 * The rows of the files a deleted run left (`product_folders.run_gone`): made so as the run is deleted, counted, moved to the default
 * factory's list as their factory is, and taken away with the last file. The files themselves are `products.store.ts`'s to open and remove.
 */
import { Effect } from 'effect';
import { DEFAULT_NAMESPACE, type ProductsFate } from 'objects';
import type { KeyTxn } from '../keyspace/keyspace.store.ts';
import type { RowReads } from '../runs/rows.store.ts';
import type { ProductRow } from './index.ts';
import { foldersForgotten } from './folders.store.ts';
import type { ProductPlace } from './product-list.store.ts';

/** What some products come to: how many files, and their bytes. */
export type ProductsCounted = { readonly files: number; readonly bytes: number };

/**
 * What the kept files of the folders `clause` names come to.
 * @param tx The keyspace, or a transaction.
 * @param clause The folders, as SQL over `f`, a row of `product_folders`.
 * @param values What the clause binds.
 */
export const countedOf = (tx: RowReads, clause: string, values: readonly string[]) =>
  Effect.map(
    tx.rows.all<ProductsCounted>(
      `SELECT COUNT(*) AS files, COALESCE(SUM(p.size), 0) AS bytes
       FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id AND p.state = 'kept' WHERE ${clause}`,
      values,
    ),
    ([sum]) => sum ?? { files: 0, bytes: 0 },
  );

/**
 * The rows of a run's files as the run is deleted, in `tx`: with `delete` every one removed; with `keep` those of the files that are
 * there stay, their folders marked of a run that is gone, and every other goes. Files kept by an earlier delete of the run stay whatever is
 * said, and its other folders' rows go.
 * @param tx The transaction that removes the run.
 * @param id The run's id.
 * @param fate What becomes of the files.
 */
export const productsForgotten = (tx: KeyTxn, id: string, fate: ProductsFate) =>
  Effect.gen(function* () {
    const folders = 'SELECT id FROM product_folders WHERE run = ? AND run_gone = 0';
    yield* tx.rows.run(`DELETE FROM products WHERE folder IN (${folders})${fate === 'keep' ? " AND state <> 'kept'" : ''}`, [id]);
    yield* tx.rows.run('DELETE FROM product_folders WHERE run = ? AND run_gone = 0 AND id NOT IN (SELECT folder FROM products)', [id]);
    yield* tx.rows.run('UPDATE product_folders SET run_gone = 1, version = version + 1 WHERE run = ? AND run_gone = 0', [id]);
    yield* foldersForgotten(tx, id);
  });

/**
 * The files kept of a run that is gone, each by its step and path: what a removal of its folder leaves.
 * @param tx The keyspace, or a transaction.
 * @param id The run's id.
 */
export const productsHeldOf = (tx: RowReads, id: string) =>
  tx.rows.all<{ readonly step: string; readonly path: string }>(
    'SELECT f.step, p.path FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id WHERE f.run = ? AND f.run_gone = 1',
    [id],
  );

/**
 * What the files kept of the deleted runs of a factory come to.
 * @param tx The keyspace, or a transaction.
 * @param factory The factory's name.
 */
export const productsKeptOf = (tx: RowReads, factory: string) => countedOf(tx, 'f.run_gone = 1 AND f.factory = ?', [factory]);

/**
 * The files kept of the runs of a factory that is deleted, moved in `tx` to the default factory's list, each saying the factory it came
 * from, so a new factory of the name neither lists them nor holds a right over them: what they come to.
 * @param tx The transaction that removes the factory.
 * @param factory The factory's name.
 */
export const productsRehomed = (tx: KeyTxn, factory: string) =>
  Effect.gen(function* () {
    const counted = yield* productsKeptOf(tx, factory);
    yield* tx.rows.run(
      `UPDATE product_folders SET factory = ?, factory_created = NULL, former_factory = ?, version = version + 1
       WHERE run_gone = 1 AND factory = ?`,
      [DEFAULT_NAMESPACE, factory, factory],
    );
    return counted;
  });

/**
 * Whether files of a run of this name, deleted since, are still kept, so no new run takes the name.
 * @param tx The keyspace, or a transaction.
 * @param id The run's id.
 */
export const productsHoldName = (tx: RowReads, id: string) =>
  Effect.map(tx.rows.all('SELECT 1 FROM product_folders WHERE run = ? AND run_gone = 1 LIMIT 1', [id]), (rows) => rows.length > 0);

/**
 * The row of a file of a run that is gone taken away in `tx`, and its folder's with the last of them.
 * @param tx The transaction the file goes in.
 * @param at The file: its folder and its path in it.
 */
export const rowDropped = (tx: KeyTxn, at: ProductPlace) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM products WHERE folder = ? AND path = ?', [at.folder, at.path]);
    yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE id = ?', [at.folder]);
    yield* tx.rows.run('DELETE FROM product_folders WHERE id = ? AND NOT EXISTS (SELECT 1 FROM products WHERE folder = ?)', [
      at.folder,
      at.folder,
    ]);
  });

/** A file kept of a run that is gone, as its row says it: its folder, when its run was made, and whether its removal is marked. */
type ProductGone = ProductRow & {
  readonly path: string;
  readonly folder: number;
  readonly created: number;
  readonly removing: number;
};

/**
 * One file kept of a run that is gone, undefined where no row names it.
 * @param tx The keyspace, or a transaction.
 * @param id The run's id.
 * @param step The step that left it.
 * @param path Its path in the step's files folder.
 */
export const productGoneAt = (tx: RowReads, id: string, step: string, path: string) =>
  Effect.map(
    tx.rows.all<ProductGone>(
      `SELECT p.path, p.state, p.size, p.written_ms AS writtenMs, p.removing, f.id AS folder, f.run_created AS created
       FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id WHERE f.run = ? AND f.run_gone = 1 AND f.step = ? AND p.path = ?`,
      [id, step, path],
    ),
    ([row]) => row,
  );
