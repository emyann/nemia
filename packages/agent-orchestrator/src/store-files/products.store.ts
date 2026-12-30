/**
 * The rows of the products, the files steps left in their files folders: the one writer of `product_folders` and `products`, and of the
 * state of each (`productWritten`, asked before each write). They hang from a run's row as its tries do, reached as the Run door's
 * `products` (`productMethods`), and carry no revision: a listing is announced once, under the run (`runPut` for the part `products`).
 *
 * A listing is level-triggered. A run is looked at while its row is past the revision it was last looked at (`products_seen`); what is due
 * of it is worked out of its row, its tries' and its folders' (`listingDue`), and what is written, of the rows and the folder as it stands.
 * The last rows of a listing are written in the transaction that marks its folders listed, so one cut short is still due, and still says
 * that something changed.
 */
import { Effect } from 'effect';
import { fromThrow } from '../door/door.store.ts';
import type { Cell, KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { RunId } from '../record/record.model.ts';
import type { Beside } from '../record/record.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { Marking } from '../runs/marks.store.ts';
import { runPutIfThere, type RowReads } from '../runs/rows.store.ts';
import { listingDue, productWritten, type ListingFacts, type ProductRow, type ProductState } from './index.ts';
import { BESIDE_STEP, dropFiles, folderListed, foldersThere, keepBeside } from './paths.store.ts';

/** The most rows one transaction writes, so none holds the thread for long. */
const ROWS_A_WRITE = 500;

/**
 * A file a step left, as its row says it: its path from the step's files folder, its state, and its size and time last seen.
 * @public
 */
export type Product = ProductRow & { readonly path: string };

/** A files folder of a run as its rows say it: when it was last listed, null while it was not yet, and the files in it. */
type ProductFolder = { readonly step: string; readonly listedAt: string | null; readonly products: readonly Product[] };

/** The Run door's products: which runs a listing may be due of, the listing of one, and what its rows say. */
export type ProductMethods = {
  /** The runs whose row moved since a listing last looked at them, those at work first. */
  readonly due: () => Effect.Effect<readonly string[], Refusal>;
  /** List each files folder of the run that is due: whether one was. */
  readonly list: (id: RunId) => Effect.Effect<boolean, Refusal>;
  /** The run's files folders that have a row, by step: one with no row, or no `listedAt`, was not listed yet. */
  readonly of: (id: RunId) => Effect.Effect<readonly ProductFolder[], Refusal>;
};

/** What a listing reads of the run's row: which run it is, whose, and what is said of all its folders. */
type RunAt = {
  readonly revision: number;
  readonly seen: number;
  readonly created: number;
  readonly factory: string;
  readonly factoryCreated: number | null;
  readonly finished: number;
  readonly removed: number;
};

/** The run's row as a listing reads it, undefined where it has none. */
const runAt = (tx: RowReads, id: string) =>
  Effect.map(
    tx.rows.all<RunAt>(
      `SELECT r.revision, r.products_seen AS seen, r.created_revision AS created, r.run_namespace AS factory,
         (SELECT f.created_revision FROM factories AS f WHERE f.namespace = '' AND f.name = r.factory) AS factoryCreated,
         COALESCE(r.state = 'finished', 0) AS finished,
         CASE WHEN json_valid(r.pruned) THEN json_type(r.pruned, '$.artifacts') IS NOT NULL ELSE 0 END AS removed
       FROM runs AS r WHERE r.namespace = '' AND r.name = ?`,
      [id],
    ),
    ([row]) => row,
  );

/** A step that filed a task, as the run's record and the try's row say it: 1 for signed once what it named was collected, and for ended. */
type StepAt = { readonly step: string; readonly task: string; readonly try: number; readonly signed: number; readonly ended: number };

const stepsAt = (tx: RowReads, id: string) =>
  tx.rows.all<StepAt>(
    `SELECT s.step, s.task, s.try, s.signed,
       COALESCE((SELECT t.ended FROM tries AS t WHERE t.run = ?1 AND t.step = s.step AND t.try = s.try), 0) AS ended
     FROM (SELECT e.key AS step, e.value ->> '$.taskId' AS task, COALESCE(json_array_length(e.value, '$.tries'), 0) + 1 AS try,
         COALESCE(e.value ->> '$.handedOff' = e.value ->> '$.taskId', 0)
           OR COALESCE(e.value ->> '$.filesRead.taskId' = e.value ->> '$.taskId', 0) AS signed
       FROM runs AS r, json_each(CASE WHEN json_valid(r.doc) THEN r.doc ELSE '{}' END, '$.steps') AS e
       WHERE r.namespace = '' AND r.name = ?1 AND e.type = 'object') AS s
     WHERE s.task IS NOT NULL`,
    [id],
  );

/** A folder's row: what its last listing was taken at, and the try at which Nemia began to remove its files, null where it did not. */
type FolderAt = {
  readonly id: number;
  readonly step: string;
  readonly try: number;
  readonly task: string | null;
  readonly ended: number;
  readonly removed: number;
  readonly removing: number | null;
  readonly listedAt: string | null;
};

const foldersAt = (tx: RowReads, id: string, created: number) =>
  tx.rows.all<FolderAt>(
    'SELECT id, step, try, task, ended, removed, removing, listed_at AS listedAt FROM product_folders WHERE run = ? AND run_created = ? ORDER BY step',
    [id, created],
  );

const productsAt = (tx: RowReads, folder: number) =>
  tx.rows.all<Product>('SELECT path, state, size, written_ms AS writtenMs FROM products WHERE folder = ? ORDER BY path', [folder]);

/** A files folder of a run, where its step stands, and its row where it has one. */
type Facing = { readonly step: string; readonly facts: ListingFacts; readonly row: FolderAt | undefined };

/** Whether the folder is due a listing (`listingDue`). */
const isDue = ({ facts, row }: Facing) =>
  listingDue(
    facts,
    row === undefined || row.listedAt === null
      ? null
      : { try: row.try, task: row.task, ended: row.ended === 1, removed: row.removed === 1 },
  );

/**
 * Every files folder of the run and where its step stands: each step that filed a task; once the run is over, each other folder there is,
 * which a node that files no task wrote; each that has a row already; and the folder of what was beside its worktrees, whose try is how
 * many moves it holds. `over` says the run is over whatever its row says.
 */
const facing = (
  run: RunAt,
  steps: readonly StepAt[],
  rows: readonly FolderAt[],
  there: { readonly steps: readonly string[]; readonly moves: number },
  over: boolean,
) => {
  const byStep = new Map(rows.map((row) => [row.step, row]));
  const filed = new Set(steps.map((s) => s.step));
  const facingOf = (step: string, at: Omit<ListingFacts, 'removed'>) => {
    const row = byStep.get(step);
    const removed = run.removed === 1 || (row !== undefined && row.removing === at.try);
    return { step, facts: { ...at, removed }, row } satisfies Facing;
  };
  const others = new Set([...(over ? there.steps : []), ...byStep.keys()].filter((step) => step !== BESIDE_STEP && !filed.has(step)));
  const moves = Math.max(there.moves, byStep.get(BESIDE_STEP)?.try ?? 0);
  return [
    ...steps.map((s) => facingOf(s.step, { try: s.try, task: s.task, signed: over || s.signed === 1, ended: s.ended === 1 })),
    ...[...others].map((step) =>
      facingOf(step, { try: byStep.get(step)?.try ?? 0, task: byStep.get(step)?.task ?? null, signed: over, ended: false }),
    ),
    ...(moves > 0 ? [facingOf(BESIDE_STEP, { try: moves, task: null, signed: true, ended: true })] : []),
  ] satisfies Facing[];
};

/** One row a listing writes, or takes away where it has no state. */
type Change = {
  readonly step: string;
  readonly path: string;
  readonly state: ProductState | null;
  readonly size: number | null;
  readonly writtenMs: number | null;
};

/** What a listing writes of the folder's rows: its files as they stand against the rows it has, each path asked of `productWritten`. */
const changesOf = ({ step, facts }: Facing, held: readonly Product[], seen: Awaited<ReturnType<typeof folderListed>>) => {
  const rows = new Map(held.map((row) => [row.path, row]));
  const named = new Set(seen.missed);
  return [...new Set([...rows.keys(), ...seen.files.keys(), ...named])].flatMap((path) => {
    const write = productWritten(rows.get(path) ?? null, {
      file: seen.files.get(path) ?? null,
      named: named.has(path),
      removing: facts.removed,
    });
    if (write.kind === 'none') return [];
    return [{ step, path, ...(write.kind === 'put' ? write.row : { state: null, size: null, writtenMs: null }) } satisfies Change];
  });
};

/** The rows of `changes` written over the folders' in `tx`, each statement one read of them all as JSON. */
const changesWritten = (tx: KeyTxn, id: string, run: RunAt, changes: readonly Change[]) =>
  Effect.gen(function* () {
    const asJson = (some: readonly Change[]) => JSON.stringify(some.map((c) => [c.step, c.path, c.size, c.writtenMs, c.state]));
    const puts = changes.filter((c) => c.state !== null);
    const drops = changes.filter((c) => c.state === null);
    if (puts.length > 0)
      yield* tx.rows.run(
        `INSERT INTO products (folder, path, size, written_ms, state)
         SELECT f.id, c.value ->> 1, c.value ->> 2, c.value ->> 3, c.value ->> 4
         FROM json_each(?) AS c JOIN product_folders AS f ON f.run = ? AND f.run_created = ? AND f.step = c.value ->> 0 WHERE true
         ON CONFLICT (folder, path) DO UPDATE SET size = excluded.size, written_ms = excluded.written_ms, state = excluded.state`,
        [asJson(puts), id, run.created],
      );
    if (drops.length > 0)
      yield* tx.rows.run(
        `DELETE FROM products WHERE (folder, path) IN (SELECT f.id, c.value ->> 1
         FROM json_each(?) AS c JOIN product_folders AS f ON f.run = ? AND f.run_created = ? AND f.step = c.value ->> 0)`,
        [asJson(drops), id, run.created],
      );
  });

/** The rows of `folders` made in `tx` where they have none, not listed yet, each under its owner. */
const foldersMade = (tx: KeyTxn, id: string, run: RunAt, folders: readonly Facing[]) =>
  Effect.forEach(
    folders.filter((folder) => folder.row === undefined),
    ({ step, facts }) =>
      tx.rows.run(
        `INSERT INTO product_folders (run, run_created, step, factory, factory_created, try, task, ended, removed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0) ON CONFLICT (run, run_created, step) DO NOTHING`,
        [id, run.created, step, run.factory, run.factoryCreated, facts.try, facts.task],
      ),
    { discard: true },
  );

/** Whether the row of the run is the one read (`run`), not another made since under its id, and has not moved from it. */
const stillAt = (tx: KeyTxn, id: string, run: RunAt) =>
  Effect.map(
    tx.rows.all<{ readonly revision: number; readonly created: number }>(
      "SELECT revision, created_revision AS created FROM runs WHERE namespace = '' AND name = ?",
      [id],
    ),
    ([now]) => ({ same: now?.created === run.created, unmoved: now?.revision === run.revision }),
  );

/** The run said looked at, in `tx`: at its row's revision now where nothing else wrote it meanwhile, else at the one read. */
const looked = (tx: KeyTxn, id: string, run: RunAt, unmoved: boolean) =>
  tx.rows.run(`UPDATE runs SET products_seen = ${unmoved ? 'revision' : '?'} WHERE namespace = '' AND name = ?`, [
    ...(unmoved ? [] : [run.revision]),
    id,
  ] satisfies Cell[]);

/**
 * The listing of the folders `due` of the run, written: its rows in transactions of at most `ROWS_A_WRITE`, the last of which marks each
 * folder listed at what it was judged by and puts the run's row once, where a row changed or a folder was listed for the first time. It
 * stops where the run is gone, or another was made under its id.
 */
const listingWritten = ({ inside }: Marking, id: string, run: RunAt, due: readonly Facing[], changes: readonly Change[]) =>
  Effect.gen(function* () {
    const early = Math.max(0, Math.ceil(changes.length / ROWS_A_WRITE) - 1) * ROWS_A_WRITE;
    const written = (some: readonly Change[], last: boolean) =>
      inside((tx) =>
        Effect.gen(function* () {
          const { same, unmoved } = yield* stillAt(tx, id, run);
          if (!same) return false;
          yield* foldersMade(tx, id, run, due);
          yield* changesWritten(tx, id, run, some);
          if (!last) return true;
          for (const { step, facts } of due)
            yield* tx.rows.run(
              `UPDATE product_folders SET try = ?, task = ?, ended = ?, removed = ?, listed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE run = ? AND run_created = ? AND step = ?`,
              [facts.try, facts.task, facts.ended ? 1 : 0, facts.removed ? 1 : 0, id, run.created, step],
            );
          if (some.length > 0 || due.some((folder) => (folder.row?.listedAt ?? null) === null)) yield* runPutIfThere(tx, id, 'products');
          yield* looked(tx, id, run, unmoved);
          return true;
        }),
      );
    for (let from = 0; from < early; from += ROWS_A_WRITE) if (!(yield* written(changes.slice(from, from + ROWS_A_WRITE), false))) return;
    yield* written(changes.slice(early), true);
  });

/** What a read of the disk rejects with, as the defect it is: the caller says it and goes on to the next run. */
const read = <A>(ask: () => Promise<A>) => Effect.promise(ask);

/**
 * List each files folder of the run that is due, whatever pass or verb asks: whether one was. `over` says the run is over whatever its row
 * says, as a removal of its files knows. A run with nothing due is said looked at, and announced to nobody.
 */
const listed = (home: string, marking: Marking, id: string, over = false) =>
  Effect.gen(function* () {
    const ks = yield* marking.held;
    const run = ks === undefined ? undefined : yield* runAt(ks, id);
    if (ks === undefined || run === undefined) return false;
    const steps = yield* stepsAt(ks, id);
    const rows = yield* foldersAt(ks, id, run.created);
    const due = facing(run, steps, rows, yield* read(() => foldersThere(home, id)), over || run.finished === 1).filter(isDue);
    if (due.length === 0) {
      if (run.revision > run.seen)
        yield* marking.inside((tx) =>
          Effect.flatMap(stillAt(tx, id, run), ({ same }) => (same ? looked(tx, id, run, false) : Effect.void)),
        );
      return false;
    }
    const changes: Change[] = [];
    for (const folder of due) {
      const seen = yield* read(() => folderListed(home, id, folder.step));
      changes.push(...changesOf(folder, folder.row === undefined ? [] : yield* productsAt(ks, folder.row.id), seen));
    }
    yield* listingWritten(marking, id, run, due, changes);
    return true;
  });

/** What the rows say of the run's files folders, in `ks`. */
const foldersOf = (ks: Keyspace, id: string) =>
  Effect.gen(function* () {
    const run = yield* runAt(ks, id);
    const folders: ProductFolder[] = [];
    for (const { id: folder, step, listedAt } of run === undefined ? [] : yield* foldersAt(ks, id, run.created))
      folders.push({ step, listedAt, products: yield* productsAt(ks, folder) });
    return folders;
  });

/**
 * The Run door's products, over where to write inside one transaction and where to read.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 */
export const productMethods = (home: string, marking: Marking) => {
  const methods: ProductMethods = {
    due: () =>
      Effect.flatMap(marking.held, (ks) =>
        ks === undefined
          ? Effect.succeed([])
          : Effect.map(
              ks.rows.all<{ readonly name: string }>('SELECT name FROM runs WHERE revision > products_seen ORDER BY open DESC, name'),
              (rows) => rows.map((row) => row.name),
            ),
      ),
    list: (id) => listed(home, marking, id),
    of: (id) => Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed([]) : foldersOf(ks, id))),
  };
  return methods;
};

/** The run's row put for its files in a transaction of its own, where it has one, so that a listing looks at it. */
const asked = (marking: Marking, id: string, more: (tx: KeyTxn) => Effect.Effect<unknown> = () => Effect.void) =>
  Effect.flatMap(marking.held, (ks) =>
    ks === undefined ? Effect.void : Effect.asVoid(marking.inside((tx) => Effect.andThen(more(tx), runPutIfThere(tx, id, 'products')))),
  );

/** A listing beside a removal, which it never stops: one that fails leaves the run due, and the sweep says why. */
const listedBeside = (home: string, marking: Marking, id: string) => Effect.ignoreCause(listed(home, marking, id, true));

/**
 * The run's files directory removed, and its rows made to say so: what is there is listed first, so its sizes are known; that Nemia removes
 * it is written before the bytes go, so a removal cut short is finished by the next listing; and what is gone is then `removed`. Null once
 * the directory is gone, else the first line of why it would not go.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 * @param id The run's id.
 */
export const filesDropped = (home: string, marking: Marking, id: string) =>
  Effect.gen(function* () {
    yield* listedBeside(home, marking, id);
    yield* asked(marking, id, (tx) =>
      tx.rows.run(
        "UPDATE product_folders SET removing = try, removed = 0 WHERE run = ? AND run_created = (SELECT created_revision FROM runs WHERE namespace = '' AND name = ?)",
        [id, id],
      ),
    );
    const why = yield* fromThrow(() => dropFiles(home, id));
    yield* listedBeside(home, marking, id);
    return why;
  });

/**
 * What is left in the run's folder of worktrees moved into its files (`keepBeside`), the run asked a listing of before the move and after
 * it, so one cut short in between is listed too.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 * @param id The run's id.
 * @param within The run's folder of worktrees.
 * @param at When it is moved, an ISO time.
 */
export const besideKept = (home: string, marking: Marking, id: string, within: string, at: string) =>
  Effect.gen(function* () {
    yield* asked(marking, id);
    const beside: Beside = yield* fromThrow(() => keepBeside(home, id, within, at));
    if (beside.entries > 0) yield* asked(marking, id);
    return beside;
  });

/**
 * Every row of the run's files removed, in `tx`, those of a run made before under its id too.
 * @param tx The transaction that removes the run.
 * @param id The run's id.
 */
export const productsForgotten = (tx: KeyTxn, id: string) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM products WHERE folder IN (SELECT id FROM product_folders WHERE run = ?)', [id]);
    yield* tx.rows.run('DELETE FROM product_folders WHERE run = ?', [id]);
  });
