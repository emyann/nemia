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
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { RunId } from '../record/record.model.ts';
import type { Beside } from '../record/record.ts';
import type { Refusal } from '../refusal/refusal.ts';
import type { Marking } from '../runs/marks.store.ts';
import {
  runLookedAt,
  runPutIfThere,
  runRow,
  runsToLookAt,
  runToList,
  stepsFiled,
  type RowReads,
  type RunToList,
  type StepFiled,
} from '../runs/rows.store.ts';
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

/** The artifacts the closeout of a task told the runtime, by the task: none where it told none, or its journal does not read. */
export type Told = (task: string) => Effect.Effect<readonly unknown[], Refusal>;

/** The Run door's products: which runs a listing may be due of, the listing of one, and what its rows say. */
export type ProductMethods = {
  /** The runs whose row moved since a listing last looked at them, those at work first. */
  readonly due: () => Effect.Effect<readonly string[], Refusal>;
  /** List each files folder of the run that is due, what each signed try's closeout named asked of `told`: whether one was. */
  readonly list: (id: RunId, told: Told) => Effect.Effect<boolean, Refusal>;
  /** The run's files folders that have a row, by step: one with no row, or no `listedAt`, was not listed yet. */
  readonly of: (id: RunId) => Effect.Effect<readonly ProductFolder[], Refusal>;
};

/**
 * A folder's row: what its last listing was taken at, the try at which Nemia began to remove its files, null where it did not, and how many
 * writes it had.
 */
type FolderAt = {
  readonly id: number;
  readonly step: string;
  readonly try: number;
  readonly task: string | null;
  readonly ended: number;
  readonly checked: number;
  readonly removed: number;
  readonly removing: number | null;
  readonly listedAt: string | null;
  readonly version: number;
};

const foldersAt = (tx: RowReads, id: string, created: number) =>
  tx.rows.all<FolderAt>(
    'SELECT id, step, try, task, ended, checked, removed, removing, listed_at AS listedAt, version FROM product_folders WHERE run = ? AND run_created = ? ORDER BY step',
    [id, created],
  );

const productsAt = (tx: RowReads, folder: number) =>
  tx.rows.all<Product>('SELECT path, state, size, written_ms AS writtenMs FROM products WHERE folder = ? ORDER BY path', [folder]);

/** A files folder of a run, where its step stands, whether its closeout is of the try it is on, and its row where it has one. */
type Facing = { readonly step: string; readonly facts: ListingFacts; readonly named: boolean; readonly row: FolderAt | undefined };

/** Whether the folder is due a listing (`listingDue`). */
const isDue = ({ facts, row }: Facing) =>
  listingDue(
    facts,
    row === undefined || row.listedAt === null
      ? null
      : { try: row.try, task: row.task, ended: row.ended === 1, checked: row.checked, removed: row.removed === 1 },
  );

/**
 * Every files folder of the run and where its step stands: each step that filed a task; once the run is over, each other folder there is,
 * which a node that files no task wrote, whose try is how many tasks the run has filed; each that has a row already; and the folder of what
 * was beside its worktrees, whose try is how many moves it holds. `over` says the run is over whatever its row says.
 */
const facing = (
  run: RunToList,
  steps: readonly StepFiled[],
  rows: readonly FolderAt[],
  there: { readonly steps: readonly string[]; readonly moves: number },
  over: boolean,
) => {
  const byStep = new Map(rows.map((row) => [row.step, row]));
  const filed = new Set(steps.map((s) => s.step));
  const facingOf = (step: string, at: Omit<ListingFacts, 'removed'>, named: boolean) => {
    const row = byStep.get(step);
    const removed = run.removed === 1 || (row !== undefined && row.removing === at.try);
    return { step, facts: { ...at, removed }, named, row } satisfies Facing;
  };
  const others = new Set([...(over ? there.steps : []), ...byStep.keys()].filter((step) => step !== BESIDE_STEP && !filed.has(step)));
  const moves = Math.max(there.moves, byStep.get(BESIDE_STEP)?.try ?? 0);
  return [
    ...steps.map((s) =>
      facingOf(
        s.step,
        { try: s.try, task: s.task, signed: over || s.signed === 1, ended: s.ended === 1, checked: s.checked },
        s.signed === 1,
      ),
    ),
    ...[...others].map((step) => facingOf(step, { try: run.filed, task: null, signed: over, ended: false, checked: 0 }, true)),
    ...(moves > 0 ? [facingOf(BESIDE_STEP, { try: moves, task: null, signed: true, ended: true, checked: 0 }, false)] : []),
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
const changesWritten = (tx: KeyTxn, id: string, run: RunToList, changes: readonly Change[]) =>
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
const foldersMade = (tx: KeyTxn, id: string, run: RunToList, folders: readonly Facing[]) =>
  Effect.forEach(
    folders.filter((folder) => folder.row === undefined),
    ({ step, facts }) =>
      tx.rows.run(
        `INSERT INTO product_folders (run, run_created, step, factory, factory_created, try, task, ended, checked, removed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0) ON CONFLICT (run, run_created, step) DO NOTHING`,
        [id, run.created, step, run.factory, run.factoryCreated, facts.try, facts.task],
      ),
    { discard: true },
  );

/** Whether the row of the run is the one read (`run`), not another made since under its id, and has not moved from it. */
const stillAt = (tx: KeyTxn, id: string, run: RunToList) =>
  Effect.map(runRow(tx, id), (now) => ({ same: now?.created === run.created, unmoved: now?.revision === run.revision }));

/** Whether each of the folders `due` had no write but the listing's own `writes` since its row was read. */
const untouched = (tx: KeyTxn, id: string, run: RunToList, due: readonly Facing[], writes: number) =>
  Effect.map(foldersAt(tx, id, run.created), (rows) => {
    const now = new Map(rows.map((row) => [row.step, row.version]));
    return due.every(({ step, row }) => (now.get(step) ?? 0) === (row?.version ?? 0) + writes);
  });

/**
 * The listing of the folders `due` of the run, written: its rows in transactions of at most `ROWS_A_WRITE`, the last of which marks each
 * folder listed at what it was judged by and puts the run's row once, where a row changed or a folder was listed for the first time. It
 * stops where the run is gone, or another was made under its id, and answers false where another write of a folder came between: what was
 * seen is then of before it. A folder listed as removed whose files were still there is not marked so, and is due again.
 */
const listingWritten = (
  { inside }: Marking,
  id: string,
  run: RunToList,
  due: readonly Facing[],
  changes: readonly Change[],
  still: ReadonlySet<string>,
) =>
  Effect.gen(function* () {
    const early = Math.max(0, Math.ceil(changes.length / ROWS_A_WRITE) - 1) * ROWS_A_WRITE;
    const written = (some: readonly Change[], writes: number, last: boolean) =>
      inside((tx) =>
        Effect.gen(function* () {
          const { same, unmoved } = yield* stillAt(tx, id, run);
          if (!same) return 'gone' as const;
          if (!(yield* untouched(tx, id, run, due, writes))) return 'overtaken' as const;
          yield* foldersMade(tx, id, run, due);
          yield* changesWritten(tx, id, run, some);
          for (const { step } of due)
            yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE run = ? AND run_created = ? AND step = ?', [
              id,
              run.created,
              step,
            ]);
          if (!last) return 'written' as const;
          for (const { step, facts } of due)
            yield* tx.rows.run(
              `UPDATE product_folders SET try = ?, task = ?, ended = ?, checked = ?, removed = ?, listed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE run = ? AND run_created = ? AND step = ?`,
              [facts.try, facts.task, facts.ended ? 1 : 0, facts.checked, facts.removed && !still.has(step) ? 1 : 0, id, run.created, step],
            );
          if (some.length > 0 || due.some((folder) => (folder.row?.listedAt ?? null) === null)) yield* runPutIfThere(tx, id, 'products');
          yield* runLookedAt(tx, id, unmoved ? undefined : run.revision);
          return 'written' as const;
        }),
      );
    for (let from = 0; from < early; from += ROWS_A_WRITE) {
      const wrote = yield* written(changes.slice(from, from + ROWS_A_WRITE), from / ROWS_A_WRITE, false);
      if (wrote !== 'written') return wrote === 'gone';
    }
    return (yield* written(changes.slice(early), early / ROWS_A_WRITE, true)) !== 'overtaken';
  });

/** What a read of the disk rejects with, as the defect it is: the caller says it and goes on to the next run. */
const read = <A>(ask: () => Promise<A>) => Effect.promise(ask);

/** What the closeout of the folder's try told of its artifacts, as `folderListed` takes it: null where that try signed none. */
const toldOf = ({ facts, named }: Facing, told: Told) => {
  if (!named) return Effect.succeed(null);
  return facts.task === null || facts.removed ? Effect.succeed([]) : told(facts.task);
};

/**
 * One look at the run's files folders, each that is due listed: `overtaken` where another write came between, to be looked at afresh.
 * `over` says the run is over whatever its row says, as a removal of its files knows. A run with nothing due is said looked at, and
 * announced to nobody.
 */
const lookedAt = (home: string, marking: Marking, id: string, told: Told, over: boolean) =>
  Effect.gen(function* () {
    const ks = yield* marking.held;
    const run = ks === undefined ? undefined : yield* runToList(ks, id);
    if (ks === undefined || run === undefined) return 'rests' as const;
    const steps = yield* stepsFiled(ks, id);
    const rows = yield* foldersAt(ks, id, run.created);
    const due = facing(run, steps, rows, yield* read(() => foldersThere(home, id)), over || run.finished === 1).filter(isDue);
    if (due.length === 0) {
      if (run.revision > run.seen)
        yield* marking.inside((tx) =>
          Effect.flatMap(stillAt(tx, id, run), ({ same }) => (same ? runLookedAt(tx, id, run.revision) : Effect.void)),
        );
      return 'rests' as const;
    }
    const still = new Set<string>();
    const changes: Change[] = [];
    for (const folder of due) {
      const said = yield* toldOf(folder, told);
      const seen = yield* read(() => folderListed(home, id, folder.step, said));
      if (seen.files.size > 0) still.add(folder.step);
      changes.push(...changesOf(folder, folder.row === undefined ? [] : yield* productsAt(ks, folder.row.id), seen));
    }
    return (yield* listingWritten(marking, id, run, due, changes, still)) ? ('listed' as const) : ('overtaken' as const);
  });

/**
 * List each files folder of the run that is due, whatever pass or verb asks: whether one was. A listing another write overtook is taken
 * again, so the last word on a folder is of a walk no write came after.
 */
const listed = (home: string, marking: Marking, id: string, told: Told, over = false) =>
  Effect.gen(function* () {
    let look = yield* lookedAt(home, marking, id, told, over);
    while (look === 'overtaken') look = yield* lookedAt(home, marking, id, told, over);
    return look === 'listed';
  });

/** What the rows say of the run's files folders, in `ks`. */
const foldersOf = (ks: Keyspace, id: string) =>
  Effect.gen(function* () {
    const run = yield* runToList(ks, id);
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
    due: () => Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed([]) : runsToLookAt(ks))),
    list: (id, told) => listed(home, marking, id, told),
    of: (id) => Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed([]) : foldersOf(ks, id))),
  };
  return methods;
};

/** The run's row put for its files in a transaction of its own, where it has one, so that a listing looks at it. */
const asked = (marking: Marking, id: string, more: (tx: KeyTxn) => Effect.Effect<unknown> = () => Effect.void) =>
  Effect.flatMap(marking.held, (ks) =>
    ks === undefined ? Effect.void : Effect.asVoid(marking.inside((tx) => Effect.andThen(more(tx), runPutIfThere(tx, id, 'products')))),
  );

/**
 * A listing beside a removal, which it never stops: one that fails leaves the run due, and the sweep says why. It asks no journal: a file
 * not there as Nemia removes them is not told from one removed.
 */
const listedBeside = (home: string, marking: Marking, id: string) =>
  Effect.ignoreCause(listed(home, marking, id, () => Effect.succeed([]), true));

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
      Effect.flatMap(runRow(tx, id), (run) =>
        tx.rows.run('UPDATE product_folders SET removing = try, removed = 0, version = version + 1 WHERE run = ? AND run_created = ?', [
          id,
          run?.created ?? null,
        ]),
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
