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
import { Effect, Exit } from 'effect';
import { DEFAULT_NAMESPACE, type ProductsFate } from 'objects';
import { fromThrow } from '../door/door.store.ts';
import { noProductFixes, runInPlayFixes } from '../fixes/index.ts';
import type { KeyTxn, Keyspace } from '../keyspace/keyspace.store.ts';
import type { RunId } from '../record/record.model.ts';
import type { Beside } from '../record/record.ts';
import { Conflict, NotFound, type Refusal } from '../refusal/refusal.ts';
import type { AtBase } from '../../contracts/file-before.contract.ts';
import type { Marking } from '../runs/marks.store.ts';
import {
  runLookedAt,
  runPutIfThere,
  runRests,
  standsAt,
  runRow,
  runsToLookAt,
  runToList,
  stepsFiled,
  type RowReads,
  type RunToList,
  type StepFiled,
} from '../runs/rows.store.ts';
import {
  fileOpened,
  filesRead,
  listingDue,
  productWritten,
  stepFileName,
  type FilesFrom,
  type FilesMet,
  type FileSeen,
  type ListingFacts,
  type ProductRow,
  type ProductState,
  type StraySized,
} from './index.ts';
import { folderMethods, foldersFollowed, foldersForgotten, type FolderMethods } from './folders.store.ts';
import {
  productCalled,
  productsPaged,
  productsRemoving,
  productsSummed,
  type ProductListed,
  type ProductPlace,
  type ProductsAsked,
} from './product-list.store.ts';
import { strayMethods, type StrayMethods } from './strays.store.ts';
import { productRemovalAsked, productRemovalDue } from './product-removal.ts';
import {
  BESIDE_STEP,
  dropFiles,
  emptyWaysRemoved,
  fileFound,
  filesNow,
  fileTaken,
  folderListed,
  namedIn,
  foldersThere,
  folderTop,
  keepBeside,
  stepOfFolder,
} from './paths.store.ts';

/** The most rows one transaction writes, so none holds the thread for long. */
const ROWS_A_WRITE = 500;

/**
 * A file a step left, as its row says it: its path from the step's files folder, its state, and its size and time last seen.
 * @public
 */
export type Product = ProductRow & { readonly path: string };

/** Whether the run's base holds the same bytes at a file's path, and the commit it was compared at. */
export type Compared = { readonly base: string; readonly at: Exclude<AtBase, 'none'> };

/** A file a closeout named as its row says it, with how it compared to the run's base: null where its bytes were not compared yet. */
export type ProductNamed = Product & { readonly compared: Compared | null };

/** What the files of a folder come to: how many, the bytes of those kept, and how many are gone. */
export type ProductTotals = { readonly count: number; readonly size: number; readonly gone: number };

/** A files folder of a run as it stands for a read: where its files are taken from (`filesRead`), and what its rows come to. */
export type FolderStands = ProductTotals & { readonly step: string; readonly from: FilesFrom };

/** A page of a folder's files, in the order of their paths, and the path the next one starts at, null for none. */
export type ProductPage = { readonly items: readonly Product[]; readonly next: string | null };

/** What is said of one file opened, its bytes where it is served, and where its folder's files are taken from. */
export type ProductOpened =
  | { readonly said: 'served'; readonly bytes: Buffer; readonly from: FilesFrom }
  | { readonly said: 'removed' | 'lost' | 'absent'; readonly bytes: null; readonly from: FilesFrom };

/** The artifacts the closeout of a task told the runtime, by the task: none where it told none, or its journal does not read. */
export type Told = (task: string) => Effect.Effect<readonly unknown[], Refusal>;

/** What the door does of the folders of its runs and of the strays, each over tables of its own. */
type BesideProducts = FolderMethods & StrayMethods;

/** The Run door's products: which runs a listing may be due of, the listing of one, what its rows say, and one file opened. */
export type ProductMethods = BesideProducts & {
  /** The runs whose row moved since a listing last looked at them, those at work first. */
  readonly due: () => Effect.Effect<readonly string[], Refusal>;
  /**
   * Follow the folders the run leaves behind, and list each files folder of it that is due, what each signed try's closeout named asked
   * of `told`: whether anything was written.
   */
  readonly list: (id: RunId, told: Told) => Effect.Effect<boolean, Refusal>;
  /**
   * The rows of a run at rest whose files were listed made to agree with what a walk met in its files folders, each difference looked at
   * again first: a kept file that is gone reads as lost, one that is back as kept. Answers the files met that no row names. Nothing is
   * judged of a run that is not so, or that moved since `stamp`.
   */
  readonly agreed: (id: string, stamp: string, met: FilesMet) => Effect.Effect<readonly StraySized[], Refusal>;
  /** Those of the runs `ids` a row says keep a file. */
  readonly keepers: (ids: readonly string[]) => Effect.Effect<readonly string[], Refusal>;
  /** Where each files folder of a step of the run stands, and what its rows come to. */
  readonly standing: (id: RunId) => Effect.Effect<readonly FolderStands[], Refusal>;
  /** Whether the run keeps a file, one of a folder not listed yet counted as kept. */
  readonly keeps: (id: RunId) => Effect.Effect<boolean, Refusal>;
  /** The rows of a step's folder from the path `from`, at most `limit` of them. */
  readonly page: (id: RunId, step: string, from: string, limit: number) => Effect.Effect<ProductPage, Refusal>;
  /** The rows of the paths of a step's folder: one with none, whose files Nemia removed, is said removed. */
  readonly named: (id: RunId, step: string, paths: readonly string[]) => Effect.Effect<readonly ProductNamed[], Refusal>;
  /** What the top of a step's folder holds now, on the disk; undefined where the folder is not there. */
  readonly top: (id: RunId, step: string) => ReturnType<typeof topNow>;
  /** Every file of a step's folder as it is on the disk now, judged against its rows with nothing written, in the order of their paths. */
  readonly now: (id: RunId, step: string, told: Told) => Effect.Effect<readonly Product[], Refusal>;
  /** The files there are on the disk now at the paths of a step's folder, judged against their rows with nothing written. */
  readonly namedNow: (id: RunId, step: string, paths: readonly string[]) => Effect.Effect<readonly ProductNamed[], Refusal>;
  /**
   * One file opened: its bytes, or why there are none, which its row is made to say where it said kept; one with no row whose files Nemia
   * removed is said removed where its closeout named it.
   */
  readonly opened: (opening: Opening) => Effect.Effect<ProductOpened, Refusal>;
  /** How files compared to the run's base kept on their rows, each where its row still is of the file compared. */
  readonly compared: (id: RunId, step: string, files: readonly ProductNamed[]) => Effect.Effect<void, Refusal>;
  /** At most `limit` products of every run that a list asks, those after a place of it (`productsPaged`). */
  readonly paged: (asked: ProductsAsked, after: ProductPlace | null, limit: number) => Effect.Effect<readonly ProductListed[], Refusal>;
  /** What the files the run keeps come to. */
  readonly counted: (id: RunId) => Effect.Effect<ProductsCounted, Refusal>;
  /** What every product a list asks comes to, and how many are after a place of it (`productsSummed`). */
  readonly summed: (asked: ProductsAsked, last: ProductPlace | null) => Effect.Effect<ProductsSummed, Refusal>;
  /** The product by its name, undefined where there is none. */
  readonly called: (name: string) => Effect.Effect<ProductListed | undefined, Refusal>;
  /**
   * Follow the folders of a run that is over and list every files folder of it afresh, due or not, so that what its rows say is what a
   * delete that keeps its files keeps; fails, or dies, where one does not read.
   */
  readonly listWhole: (id: RunId, told: Told) => Effect.Effect<void, Refusal>;
  /**
   * The bytes of the product taken away for good and its row made to say so, as it is then; one gone already is answered as it is. Of a run
   * that is gone the row goes too.
   */
  readonly remove: (name: string) => Effect.Effect<ProductListed, Refusal>;
};

/** What the products of a list come to by state, and how many are after a place of it. */
type ProductsSummed = Effect.Success<ReturnType<typeof productsSummed>>;

/** A file to open, by its path in a step's folder; and whether a folder due a listing was listed first, else nothing is judged gone. */
type Opening = { readonly id: RunId; readonly step: string; readonly path: string; readonly told: Told; readonly listed: boolean };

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

/**
 * A files folder of a run, where its step stands, whether its closeout is of the try it is on, whether one of that try's checks is at work,
 * and its row where it has one.
 */
type Facing = {
  readonly step: string;
  readonly facts: ListingFacts;
  readonly named: boolean;
  readonly checking: boolean;
  readonly row: FolderAt | undefined;
};

/** Whether the folder is due a listing (`listingDue`). */
const isDue = ({ facts, row }: Facing) =>
  listingDue(
    facts,
    row === undefined || row.listedAt === null
      ? null
      : { try: row.try, task: row.task, ended: row.ended === 1, checked: row.checked, removed: row.removed === 1 },
  );

/**
 * Every files folder of the run and where its step stands: each step that filed a task; each other folder there is, which a node that
 * files no task wrote, done once the run is over, whose try is how many tasks the run has filed; each that has a row already; and the
 * folder of what was beside its worktrees, whose try is how many moves it holds. `over` says the run is over whatever its row says.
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
  const facingOf = (step: string, at: Omit<ListingFacts, 'removed'>, named: boolean, checking = false) => {
    const row = byStep.get(step);
    const removed = run.removed === 1 || (row !== undefined && row.removing === at.try);
    return { step, facts: { ...at, removed }, named, checking, row } satisfies Facing;
  };
  const others = new Set([...there.steps, ...byStep.keys()].filter((step) => step !== BESIDE_STEP && !filed.has(step)));
  const moves = Math.max(there.moves, byStep.get(BESIDE_STEP)?.try ?? 0);
  return [
    ...steps.map((s) =>
      facingOf(
        s.step,
        { try: s.try, task: s.task, signed: over || s.signed === 1, ended: s.ended === 1, checked: s.checked },
        s.signed === 1,
        s.checking === 1,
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
const changesWritten = (tx: KeyTxn, id: string, run: Pick<RunToList, 'created'>, changes: readonly Change[]) =>
  Effect.gen(function* () {
    const asJson = (some: readonly Change[]) => JSON.stringify(some.map((c) => [c.step, c.path, c.size, c.writtenMs, c.state]));
    const puts = changes.filter((c) => c.state !== null);
    const drops = changes.filter((c) => c.state === null);
    if (puts.length > 0)
      yield* tx.rows.run(
        `INSERT INTO products (folder, path, size, written_ms, state)
         SELECT f.id, c.value ->> 1, c.value ->> 2, c.value ->> 3, c.value ->> 4
         FROM json_each(?) AS c JOIN product_folders AS f ON f.run = ? AND f.run_created = ? AND f.step = c.value ->> 0 WHERE true
         ON CONFLICT (folder, path) DO UPDATE SET size = excluded.size, written_ms = excluded.written_ms, state = excluded.state,
           base_ref = NULL, at_base = NULL, removing = 0`,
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
const stillAt = (tx: KeyTxn, id: string, run: Pick<RunToList, 'created'> & Partial<RunToList>) =>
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
 * seen is then of before it. A folder listed as removed whose files were still there is not marked so, and is due again. A run whose
 * folders could not be `followed` is not said looked at, so it stays due.
 */
const listingWritten = (
  { inside }: Marking,
  id: string,
  run: RunToList,
  due: readonly Facing[],
  changes: readonly Change[],
  still: ReadonlySet<string>,
  followed: boolean,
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
          if (followed) yield* runLookedAt(tx, id, unmoved ? undefined : run.revision);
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

/** The row of a file of a run that is gone taken away in `tx`, and its folder's with the last of them. */
const rowDropped = (tx: KeyTxn, { folder, path }: ProductPlace) =>
  Effect.gen(function* () {
    yield* tx.rows.run('DELETE FROM products WHERE folder = ? AND path = ?', [folder, path]);
    yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE id = ?', [folder]);
    yield* tx.rows.run('DELETE FROM product_folders WHERE id = ? AND NOT EXISTS (SELECT 1 FROM products WHERE folder = ?)', [
      folder,
      folder,
    ]);
  });

/**
 * A removal asked of a product finished, in one transaction: the run and the file are looked at as they are now (`productRemovalDue`), the
 * file goes where it is still the one asked of, and the row says what became of it, its mark cleared. One cut short after the file went
 * finds it gone, and says it removed. Of a run that is gone the folders left empty go with the file, and its row, since nothing is left to
 * say. Answers why the file stayed, or null.
 */
const removalFinished = (home: string, { inside }: Marking, { run: id, step, path, folder }: ProductListed) =>
  inside((tx) =>
    Effect.gen(function* () {
      const [row] = yield* tx.rows.all<Product & { readonly created: number; readonly gone: number }>(
        `SELECT p.path, p.state, p.size, p.written_ms AS writtenMs, f.run_created AS created, f.run_gone AS gone
         FROM products AS p JOIN product_folders AS f ON f.id = p.folder WHERE p.folder = ? AND p.path = ? AND p.removing = 1`,
        [folder, path],
      );
      if (row === undefined) return null;
      const atRest = row.gone === 1 || (yield* runRests(tx, id));
      const { said, file, why } = yield* Effect.sync(() =>
        fileTaken(home, id, step, path, (seen) => productRemovalDue({ atRest, row, file: seen })),
      );
      const stays = said === 'letGo' || why !== null;
      if (row.gone === 1 && !stays) {
        yield* Effect.sync(() => emptyWaysRemoved(home, id, step, path));
        yield* rowDropped(tx, { folder, path });
        return null;
      }
      const write = productWritten(row, { file: stays ? file : null, named: true, removing: !stays });
      if (write.kind === 'put') yield* changesWritten(tx, id, row, [{ step, path, ...write.row }]);
      yield* tx.rows.run('UPDATE products SET removing = 0 WHERE folder = ? AND path = ?', [folder, path]);
      yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE id = ?', [folder]);
      yield* runPutIfThere(tx, id, 'products');
      if (why !== null) return { is: 'unwritable', why } as const;
      return stays ? ({ is: atRest ? 'changed' : 'inPlay' } as const) : null;
    }),
  );

/** Every removal of the run's files cut short, finished; whether there was one, so the run is to be looked at afresh. */
const removalsFinished = (home: string, marking: Marking, ks: RowReads, id: string) =>
  Effect.gen(function* () {
    const removing = yield* productsRemoving(ks, id);
    for (const one of removing) yield* removalFinished(home, marking, one);
    return removing.length > 0;
  });

/** Why a product of a run in play is not removed, and when it can be. */
const stillInPlay = (id: string) =>
  new Conflict({
    details: { kind: 'Run', name: id, remedies: runInPlayFixes(id) },
    message: `${id} is still in play, and its steps may read this file: it can be removed once the run has finished and is closed.`,
  });

/** Why the file of a product stayed, as the refusal of its removal. */
const stayed = (name: string, id: string, why: NonNullable<Effect.Success<ReturnType<typeof removalFinished>>>) => {
  if (why.is === 'inPlay') return stillInPlay(id);
  const details = { kind: 'Product', name } as const;
  return why.is === 'changed'
    ? new Conflict({
        details,
        message: `${name} was written again since it was listed, and is kept: read it again, then remove it if you still want to.`,
      })
    : new Conflict({
        details,
        message: `${name} could not be removed, and is kept (${why.why}): give Nemia's user the right to write in its folder, then remove it again.`,
      });
};

/**
 * One product removed as a person asks (`productRemovalAsked`): marked first, so a removal cut short is finished by the sweep, then
 * finished (`removalFinished`). One gone already is answered as it is, nothing written, but its row goes where its run is gone too.
 */
const removedAs = (home: string, marking: Marking, name: string) =>
  Effect.gen(function* () {
    const none = new NotFound({
      details: { kind: 'Product', name, remedies: noProductFixes() },
      message: `no file a step left is named ${name}.`,
    });
    if ((yield* marking.held) === undefined) return yield* none;
    const asked = yield* marking.inside((tx) =>
      Effect.gen(function* () {
        const row = yield* productCalled(tx, name);
        if (row === undefined) return undefined;
        const said = productRemovalAsked({ atRest: yield* runRests(tx, row.run), runGone: row.runGone === 1, state: row.state });
        const why = said === 'drop' ? (yield* Effect.sync(() => fileTaken(home, row.run, row.step, row.path, () => 'unlink'))).why : null;
        if (said === 'drop' && why === null) {
          yield* Effect.sync(() => emptyWaysRemoved(home, row.run, row.step, row.path));
          yield* rowDropped(tx, row);
        }
        if (said === 'remove') yield* tx.rows.run('UPDATE products SET removing = 1 WHERE folder = ? AND path = ?', [row.folder, row.path]);
        return { row, said, why };
      }),
    );
    if (asked === undefined) return yield* none;
    if (asked.why !== null) return yield* stayed(name, asked.row.run, { is: 'unwritable', why: asked.why });
    if (asked.said === 'already' || asked.said === 'drop') return asked.row;
    if (asked.said === 'inPlay') return yield* stillInPlay(asked.row.run);
    const why = yield* removalFinished(home, marking, asked.row);
    if (why !== null) return yield* stayed(name, asked.row.run, why);
    const now = yield* Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed(undefined) : productCalled(ks, name)));
    if (now !== undefined) return now;
    return asked.row.runGone === 1 ? { ...asked.row, state: 'removed' as const, removing: 0 } : yield* none;
  });

/** The run said looked at where it moved since and stands as it was read, announced to nobody. */
const lookSaid = (marking: Marking, id: string, run: RunToList) =>
  run.revision > run.seen
    ? marking.inside((tx) => Effect.flatMap(stillAt(tx, id, run), ({ same }) => (same ? runLookedAt(tx, id, run.revision) : Effect.void)))
    : Effect.void;

/**
 * How a look lists: whom it asks what a closeout named, if the run is over whatever its row says, if every folder is listed, due or not,
 * and if its folders were followed.
 */
type Listing = { readonly told: Told; readonly over: boolean; readonly whole: boolean; readonly followed: boolean };

/** Each files folder of a step of the run that is due listed. One look with nothing due is said, announced to nobody. */
const filesListed = (
  home: string,
  marking: Marking,
  ks: Keyspace,
  id: string,
  run: RunToList,
  steps: readonly StepFiled[],
  { told, over, whole, followed }: Listing,
) =>
  Effect.gen(function* () {
    const rows = yield* foldersAt(ks, id, run.created);
    const due = facing(run, steps, rows, yield* read(() => foldersThere(home, id)), over || run.finished === 1).filter(
      (folder) => whole || isDue(folder),
    );
    if (due.length === 0) {
      if (followed) yield* lookSaid(marking, id, run);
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
    return (yield* listingWritten(marking, id, run, due, changes, still, followed)) ? ('listed' as const) : ('overtaken' as const);
  });

/**
 * One look at the run: a removal of a file cut short finished, of a run that is gone too, each folder it leaves behind followed
 * (`foldersFollowed`), then each files folder of a step that is due listed, which alone says the run looked at. `overtaken` where another
 * write came between, to be looked at afresh. Folders that could not be followed, as where a name in a work folder does not read, stop no
 * listing: the files are listed, the run stays due, and the look then fails as they did.
 * `over` says the run is over whatever its row says, as a removal of its files knows. A run with nothing due is said looked at, and
 * announced to nobody.
 */
const lookedAt = (home: string, marking: Marking, id: string, how: Omit<Listing, 'followed'>) =>
  Effect.gen(function* () {
    const ks = yield* marking.held;
    if (ks === undefined) return 'rests' as const;
    if (yield* removalsFinished(home, marking, ks, id)) return 'overtaken' as const;
    const before = yield* runToList(ks, id);
    if (before === undefined) return 'rests' as const;
    const steps = yield* stepsFiled(ks, id);
    const followed = yield* Effect.exit(foldersFollowed(home, marking, ks, id, before, steps));
    if (Exit.isFailure(followed)) {
      const look = yield* filesListed(home, marking, ks, id, before, steps, { ...how, followed: false });
      return look === 'overtaken' ? look : yield* Effect.failCause(followed.cause);
    }
    if (followed.value === 'overtaken') return 'overtaken' as const;
    if (followed.value === 'gone') return 'rests' as const;
    const { revision, wrote } = followed.value;
    const look = yield* filesListed(home, marking, ks, id, { ...before, revision }, steps, { ...how, followed: true });
    return look === 'rests' && wrote ? ('listed' as const) : look;
  });

/**
 * Follow the run's folders and list each files folder of it that is due, whatever pass or verb asks: whether anything was written. A
 * listing another write overtook is taken again, so the last word on a folder is of a walk no write came after.
 */
const listed = (home: string, marking: Marking, id: string, told: Told, { over = false, whole = false } = {}) =>
  Effect.gen(function* () {
    let look = yield* lookedAt(home, marking, id, { told, over, whole });
    while (look === 'overtaken') look = yield* lookedAt(home, marking, id, { told, over, whole });
    return look === 'listed';
  });

/**
 * Where each files folder of the run stands now (`facing`). The folders there are looked for only while one may have no row: a run over
 * that was looked at since it last moved has a row for each, so its read looks at no folder.
 */
const facingNow = (home: string, ks: RowReads, id: string, run: RunToList) =>
  Effect.gen(function* () {
    const seen = run.finished === 1 && run.revision <= run.seen;
    const there = seen ? { steps: [], moves: 0 } : yield* read(() => foldersThere(home, id));
    return facing(run, yield* stepsFiled(ks, id), yield* foldersAt(ks, id, run.created), there, run.finished === 1);
  });

/** Where the folder's files are taken from (`filesRead`). */
const fromOf = (folder: Facing) => {
  const { signed, ended, removed } = folder.facts;
  return filesRead({ signed, ended, removed, checking: folder.checking, due: isDue(folder) });
};

/** Where each files folder of a step stands, and what its rows come to, one read of the rows for the whole run. */
const standingAt = (home: string, ks: RowReads, id: string) =>
  Effect.gen(function* () {
    const run = yield* runToList(ks, id);
    if (run === undefined) return [];
    const totals = new Map(
      (yield* ks.rows.all<ProductTotals & { readonly step: string }>(
        `SELECT f.step, COUNT(p.path) AS count, COALESCE(SUM(p.size) FILTER (WHERE p.state = 'kept'), 0) AS size,
           COUNT(p.path) FILTER (WHERE p.state <> 'kept') AS gone
         FROM product_folders AS f LEFT JOIN products AS p ON p.folder = f.id
         WHERE f.run = ? AND f.run_created = ? GROUP BY f.step`,
        [id, run.created],
      )).map(({ step, count, size, gone }) => [step, { count, size, gone }]),
    );
    return (yield* facingNow(home, ks, id, run))
      .filter(({ step }) => step !== BESIDE_STEP)
      .map((folder) => ({
        step: folder.step,
        from: fromOf(folder),
        ...(totals.get(folder.step) ?? { count: 0, size: 0, gone: 0 }),
      })) satisfies FolderStands[];
  });

/**
 * Whether the run keeps a file: a kept row; or, for a run not over, a folder there is that its rows do not answer yet (a step at work, or
 * one not listed); or, for one over whose files nobody said removed, a folder not listed yet.
 */
const keepsAny = (home: string, ks: RowReads, id: string) =>
  Effect.gen(function* () {
    const run = yield* runToList(ks, id);
    if (run === undefined) return false;
    const [row] = yield* ks.rows.all<{ readonly kept: number; readonly folders: number; readonly unlisted: number }>(
      `SELECT COUNT(*) AS folders, COUNT(*) FILTER (WHERE f.listed_at IS NULL) AS unlisted,
         COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM products AS p WHERE p.folder = f.id AND p.state = 'kept')) AS kept
       FROM product_folders AS f WHERE f.run = ? AND f.run_created = ?`,
      [id, run.created],
    );
    if (row === undefined || row.kept > 0) return row !== undefined;
    if (run.finished === 0) {
      const there = new Set((yield* read(() => foldersThere(home, id))).steps);
      return (yield* facingNow(home, ks, id, run)).some((folder) => there.has(folder.step) && fromOf(folder) !== 'rows');
    }
    return run.removed === 0 && run.filed > 0 && (row.folders === 0 || row.unlisted > 0);
  });

/** The files of a step's folder from the path `from`, one more than `limit` read to say where the next page starts. */
const pageAt = (ks: RowReads, id: string, step: string, from: string, limit: number) =>
  Effect.gen(function* () {
    const run = yield* runRow(ks, id);
    const rows = yield* ks.rows.all<Product>(
      `SELECT p.path, p.state, p.size, p.written_ms AS writtenMs
       FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id
       WHERE f.run = ? AND f.run_created = ? AND f.step = ? AND p.path >= ? ORDER BY p.path LIMIT ?`,
      [id, run?.created ?? null, step, from, limit + 1],
    );
    return { items: rows.slice(0, limit), next: rows[limit]?.path ?? null } satisfies ProductPage;
  });

/** A row of a named file, with how it compared to the base. */
type NamedRow = Product & { readonly base: string | null; readonly atBase: Compared['at'] | null };

/** The rows a step's folder has of `paths`, by path. */
const rowsNamed = (ks: RowReads, id: string, step: string, paths: readonly string[]) =>
  Effect.gen(function* () {
    const run = yield* runRow(ks, id);
    const rows = yield* ks.rows.all<NamedRow>(
      `SELECT p.path, p.state, p.size, p.written_ms AS writtenMs, p.base_ref AS base, p.at_base AS atBase
       FROM product_folders AS f CROSS JOIN json_each(?) AS n CROSS JOIN products AS p ON p.folder = f.id AND p.path = n.value
       WHERE f.run = ? AND f.run_created = ? AND f.step = ?`,
      [JSON.stringify([...new Set(paths)]), id, run?.created ?? null, step],
    );
    return new Map(
      rows.map(({ base, atBase, ...row }) => [
        row.path,
        { ...row, compared: base === null || atBase === null ? null : { base, at: atBase } } satisfies ProductNamed,
      ]),
    );
  });

/** What a read says of a path: its row as `productWritten` would leave it, nothing written; null where it would have none. */
const judgedAs = (path: string, held: ProductNamed | null, seen: Parameters<typeof productWritten>[1]) => {
  const write = productWritten(held, seen);
  if (write.kind === 'none') return held;
  return write.kind === 'drop' ? null : ({ path, ...write.row, compared: null } satisfies ProductNamed);
};

/** Where the folder of `step` stands, undefined where the run has no such folder. */
const facingOf = (home: string, ks: RowReads, id: string, step: string) =>
  Effect.gen(function* () {
    const run = yield* runToList(ks, id);
    const folder = run === undefined ? undefined : (yield* facingNow(home, ks, id, run)).find((one) => one.step === step);
    return run === undefined || folder === undefined ? undefined : { run, folder };
  });

/** The rows of `paths`, a path with none said removed where Nemia removed the folder's files, as a listing would of a named file. */
const namedAt = (home: string, ks: RowReads, id: string, step: string, paths: readonly string[]) =>
  Effect.gen(function* () {
    if (paths.length === 0) return [];
    const rows = yield* rowsNamed(ks, id, step, paths);
    const bare = [...new Set(paths)].filter((path) => !rows.has(path));
    const removed = bare.length > 0 && (yield* facingOf(home, ks, id, step))?.folder.facts.removed === true;
    const said = removed ? bare.flatMap((path) => judgedAs(path, null, { file: null, named: true, removing: true }) ?? []) : [];
    return [...rows.values(), ...said];
  });

/** Two paths in the order SQLite keeps them, by their UTF-8 bytes, so a page read off the disk goes on in the rows. */
const byBytes = (a: Product, b: Product) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path));

/** Every file of a step's folder as it is on the disk now, judged against its rows. */
const nowAt = (home: string, ks: RowReads, id: string, step: string, told: Told) =>
  Effect.gen(function* () {
    const found = yield* facingOf(home, ks, id, step);
    if (found === undefined) return [];
    const { folder } = found;
    const said = yield* toldOf(folder, told);
    const seen = yield* read(() => folderListed(home, id, step, said));
    const rows = new Map((folder.row === undefined ? [] : yield* productsAt(ks, folder.row.id)).map((row) => [row.path, row]));
    const missed = new Set(seen.missed);
    return [...new Set([...rows.keys(), ...seen.files.keys(), ...missed])]
      .flatMap((path) => {
        const held = rows.get(path);
        const file = seen.files.get(path) ?? null;
        const now = judgedAs(path, held === undefined ? null : { ...held, compared: null }, {
          file,
          named: missed.has(path),
          removing: folder.facts.removed,
        });
        return now === null ? [] : [{ path, state: now.state, size: now.size, writtenMs: now.writtenMs } satisfies Product];
      })
      .sort(byBytes);
  });

/** The files there are on the disk now at `paths`, judged against their rows: a path with neither has no entry. */
const namedNowAt = (home: string, ks: RowReads, id: string, step: string, paths: readonly string[]) =>
  Effect.gen(function* () {
    if (paths.length === 0) return [];
    const folder = (yield* facingOf(home, ks, id, step))?.folder;
    const rows = yield* rowsNamed(ks, id, step, paths);
    const seen = yield* read(() => filesNow(home, id, step, paths));
    return [...new Set(paths)].flatMap((path) => {
      const held = rows.get(path) ?? null;
      const file = seen.get(path) ?? null;
      const named = folder?.named === true;
      if (held === null && file === null && !named) return [];
      return judgedAs(path, held, { file, named, removing: folder?.facts.removed === true }) ?? [];
    });
  });

/** What the top of a step's folder holds now. */
const topNow = (home: string, id: string, step: string) => read(() => folderTop(home, id, step));

/** What an opening answers. */
const openedAs = (said: ReturnType<typeof fileOpened>['said'], bytes: Buffer | null, from: ProductOpened['from']) =>
  (said === 'served'
    ? { said, bytes: bytes ?? Buffer.alloc(0), from }
    : { said, bytes: null, from }) satisfies ProductOpened as ProductOpened;

/** Whether Nemia removed a file with no row, which the closeout of its folder's try named. */
const removedUnlisted = (home: string, { id, step, path, told }: Opening, { facts }: Facing) =>
  Effect.gen(function* () {
    if (!facts.removed || facts.task === null) return false;
    const said = yield* told(facts.task);
    return [...(yield* read(() => namedIn(home, id, step, said)))].includes(path);
  });

/**
 * The row of a file found gone made to say so, where its folder is as it was read and its run is, there or `gone`; false where they were
 * overtaken.
 */
const goneWritten = (
  { inside }: Marking,
  { id, step, path }: Opening,
  run: Pick<RunToList, 'created'>,
  folder: FolderAt,
  write: ReturnType<typeof productWritten>,
  gone = false,
) =>
  inside((tx) =>
    Effect.gen(function* () {
      if (!gone && !(yield* stillAt(tx, id, run)).same) return true;
      if ((yield* foldersAt(tx, id, run.created)).find((one) => one.id === folder.id)?.version !== folder.version) return false;
      if (write.kind === 'put') yield* changesWritten(tx, id, run, [{ step, path, ...write.row }]);
      yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE id = ?', [folder.id]);
      yield* runPutIfThere(tx, id, 'products');
      return true;
    }),
  );

/**
 * One file opened of a run that is not there: one its delete kept, its row made to say it lost where nothing is there any more; any other
 * path is of no row. Undefined where another write overtook it.
 */
const openedGone = (marking: Marking, ks: Keyspace, opening: Opening, seen: Awaited<ReturnType<typeof fileFound>>) =>
  Effect.gen(function* () {
    const { found, bytes } = seen;
    const { id, step, path } = opening;
    const [row] = yield* ks.rows.all<Product & { readonly folder: number; readonly created: number; readonly removing: number }>(
      `SELECT p.path, p.state, p.size, p.written_ms AS writtenMs, p.removing, f.id AS folder, f.run_created AS created
       FROM product_folders AS f CROSS JOIN products AS p ON p.folder = f.id WHERE f.run = ? AND f.run_gone = 1 AND f.step = ? AND p.path = ?`,
      [id, step, path],
    );
    const removing = row?.removing === 1;
    const opened = fileOpened({ held: row?.state ?? null, found, removing, working: false });
    if (!opened.write || row === undefined) return openedAs(opened.said, bytes, 'rows');
    const folder = (yield* foldersAt(ks, id, row.created)).find((one) => one.id === row.folder);
    if (folder === undefined) return undefined;
    const write = productWritten(row, { file: null, named: true, removing });
    return (yield* goneWritten(marking, opening, row, folder, write, true)) ? openedAs(opened.said, null, 'rows') : undefined;
  });

/**
 * One file opened, and its row made to say what became of it where it said kept and nothing is there (`fileOpened`): written where the run
 * and its folder are as they were read, and announced under the run; undefined where another write overtook it.
 */
const openedOnce = (home: string, marking: Marking, opening: Opening) =>
  Effect.gen(function* () {
    const { id, step, path } = opening;
    const ks = yield* marking.held;
    const seen = yield* read(() => fileFound(home, id, step, path));
    const { found, bytes } = seen;
    const at = ks === undefined ? undefined : yield* facingOf(home, ks, id, step);
    if (ks === undefined) return openedAs(fileOpened({ held: null, found, removing: false, working: false }).said, bytes, 'rows');
    if (at === undefined) return yield* openedGone(marking, ks, opening, seen);
    const from = fromOf(at.folder);
    if (found === 'nothing' && from === 'list' && !opening.listed) return openedAs('absent', null, from);
    const row = (yield* rowsNamed(ks, id, step, [path])).get(path);
    const asked = found === 'nothing' ? yield* productsRemoving(ks, id) : [];
    const removing = at.folder.facts.removed || asked.some((one) => one.step === step && one.path === path);
    const unlisted = row === undefined && found === 'nothing' && (yield* removedUnlisted(home, opening, at.folder));
    const opened = fileOpened({ held: row?.state ?? (unlisted ? 'removed' : null), found, removing, working: from === 'disk' });
    if (!opened.write || row === undefined || at.folder.row === undefined) return openedAs(opened.said, bytes, from);
    const write = productWritten(row, { file: null, named: true, removing });
    return (yield* goneWritten(marking, opening, at.run, at.folder.row, write)) ? openedAs(opened.said, null, from) : undefined;
  });

/** `openedOnce`, asked again each time another write overtook it. */
const openedAt = (home: string, marking: Marking, opening: Opening) =>
  Effect.gen(function* () {
    let answer = yield* openedOnce(home, marking, opening);
    while (answer === undefined) answer = yield* openedOnce(home, marking, opening);
    return answer;
  });

/** How `files` compared to the base kept on their rows, each whose row still has the size and time of the file compared. */
const comparedAt = ({ held, inside }: Marking, id: string, step: string, files: readonly ProductNamed[]) =>
  Effect.gen(function* () {
    const known = files.flatMap(({ path, size, writtenMs, compared }) =>
      compared === null ? [] : [[path, size, writtenMs, compared.base, compared.at]],
    );
    if (known.length === 0 || (yield* held) === undefined) return;
    yield* inside((tx) =>
      tx.rows.run(
        `UPDATE products SET base_ref = c.value ->> 3, at_base = c.value ->> 4
         FROM json_each(?) AS c, runs AS r, product_folders AS f
         WHERE r.namespace = '' AND r.name = ? AND f.run = r.name AND f.run_created = r.created_revision AND f.step = ?
           AND products.folder = f.id AND products.path = c.value ->> 0 AND products.state = 'kept'
           AND products.size = c.value ->> 1 AND products.written_ms = c.value ->> 2`,
        [JSON.stringify(known), id, step],
      ),
    );
  });

/** A folder of a run and one file of it, null for a folder with none, and whether a removal of either is marked. */
type FiledRow = ProductRow & {
  readonly step: string;
  readonly version: number;
  readonly folderGoing: number;
  readonly path: string | null;
  readonly going: number | null;
};

/** Every files folder of the run and each file in it. */
const filedAt = (tx: RowReads, id: string, created: number) =>
  tx.rows.all<FiledRow>(
    `SELECT f.step, f.version, f.removing IS NOT NULL AS folderGoing, p.path, p.removing AS going, p.state, p.size, p.written_ms AS writtenMs
     FROM product_folders AS f LEFT JOIN products AS p ON p.folder = f.id WHERE f.run = ? AND f.run_created = ?`,
    [id, created],
  );

/** Whether a row says of its file what a walk met of it, or says it gone where the walk met nothing. */
const saysSo = ({ state, size, writtenMs }: ProductRow, met: FileSeen | undefined) =>
  met === undefined ? state !== 'kept' : state === 'kept' && size === met.size && writtenMs === met.writtenMs;

/** A file whose row differs from what a walk met. */
type Differs = { readonly step: string; readonly path: string; readonly row: ProductRow };

/** What the rows of the files `differ` are made to say, each file looked at on the disk again, as `productWritten` judges it. */
const agreeing = (home: string, id: string, differ: readonly Differs[]) =>
  Effect.gen(function* () {
    const changes: Change[] = [];
    for (const step of new Set(differ.map((one) => one.step))) {
      const inIt = differ.filter((one) => one.step === step);
      const now = yield* read(() =>
        filesNow(
          home,
          id,
          step,
          inIt.map((one) => one.path),
        ),
      );
      for (const { path, row } of inIt) {
        const write = productWritten(row, { file: now.get(path) ?? null, named: true, removing: false });
        if (write.kind === 'put') changes.push({ step, path, ...write.row });
      }
    }
    return changes;
  });

/**
 * The rows of the files `differ` of the run written as the disk says, at most `ROWS_A_WRITE` a transaction, each while the run and its
 * folders are as they were read or as the one before left them. It stops where another write came between: the next walk judges afresh.
 */
const differsWritten = (
  home: string,
  { inside }: Marking,
  id: string,
  run: RunToList,
  rows: readonly FiledRow[],
  differ: readonly Differs[],
) =>
  Effect.gen(function* () {
    const versions = new Map(rows.map((row) => [row.step, row.version]));
    let revision = run.revision;
    for (let from = 0; from < differ.length; from += ROWS_A_WRITE) {
      const changes = yield* agreeing(home, id, differ.slice(from, from + ROWS_A_WRITE));
      if (changes.length === 0) continue;
      const steps = [...new Set(changes.map((one) => one.step))];
      const wrote = yield* inside((tx) =>
        Effect.gen(function* () {
          const { same, unmoved } = yield* stillAt(tx, id, { ...run, revision });
          const folders = yield* foldersAt(tx, id, run.created);
          if (!same || !unmoved || folders.some((folder) => versions.get(folder.step) !== folder.version)) return undefined;
          yield* changesWritten(tx, id, run, changes);
          for (const step of steps)
            yield* tx.rows.run('UPDATE product_folders SET version = version + 1 WHERE run = ? AND run_created = ? AND step = ?', [
              id,
              run.created,
              step,
            ]);
          yield* runPutIfThere(tx, id, 'products');
          yield* runLookedAt(tx, id);
          return (yield* runRow(tx, id))?.revision;
        }),
      );
      if (wrote === undefined) return;
      revision = wrote;
      for (const step of steps) versions.set(step, (versions.get(step) ?? 0) + 1);
    }
  });

/** What a walk met in the files folders of the run against its rows (`ProductMethods.agreed`). */
const agreedAt = (home: string, marking: Marking, ks: Keyspace, id: string, stamp: string, met: FilesMet) =>
  Effect.gen(function* () {
    const run = yield* runToList(ks, id);
    if (run === undefined || run.removed === 1 || run.revision > run.seen) return [];
    if (!(yield* runRests(ks, id)) || !(yield* standsAt(ks, id, stamp))) return [];
    const rows = yield* filedAt(ks, id, run.created);
    const going = new Set(rows.filter((row) => row.folderGoing === 1).map((row) => row.step));
    const files = new Map([...met].map(([folder, inIt]) => [stepOfFolder(folder), { folder, inIt }]));
    const named = new Map<string, Set<string | null>>();
    for (const { step, path } of rows) named.set(step, (named.get(step) ?? new Set()).add(path));
    const differ = rows.flatMap((row) =>
      row.path === null || row.going === 1 || going.has(row.step) || saysSo(row, files.get(row.step)?.inIt.get(row.path))
        ? []
        : [{ step: row.step, path: row.path, row } satisfies Differs],
    );
    yield* differsWritten(home, marking, id, run, rows, differ);
    return [...files]
      .filter(([step]) => !going.has(step))
      .flatMap(([step, { folder, inIt }]) =>
        [...inIt].flatMap(([path, { size }]) =>
          named.get(step)?.has(path) === true
            ? []
            : [{ kind: 'step-file', name: stepFileName(id, folder, path), size } satisfies StraySized],
        ),
      );
  });

/** Those of the runs `ids` a row says keep a file. */
const keepersOf = (ks: RowReads, ids: readonly string[]) =>
  Effect.map(
    ks.rows.all<{ readonly run: string }>(
      `SELECT DISTINCT f.run FROM json_each(?) AS n CROSS JOIN product_folders AS f ON f.run = n.value
       WHERE EXISTS (SELECT 1 FROM products AS p WHERE p.folder = f.id AND p.state = 'kept')`,
      [JSON.stringify(ids)],
    ),
    (rows) => rows.map((row) => row.run),
  );

/** The runs a pass of the sweep looks at: those whose row moved, and those of a removal not finished. */
const runsDue = (ks: RowReads) =>
  Effect.gen(function* () {
    return [...new Set([...(yield* productsRemoving(ks)).map((one) => one.run), ...(yield* runsToLookAt(ks))])];
  });

/** What no product comes to. */
const NOTHING: ProductsSummed = {
  totals: { kept: { files: 0, bytes: 0 }, removed: { files: 0, bytes: 0 }, lost: { files: 0, bytes: 0 } },
  remaining: 0,
};

/**
 * The Run door's products, over where to write inside one transaction and where to read.
 * @param home The store's root folder.
 * @param marking Where a write runs inside one transaction, and where a read reads.
 */
export const productMethods = (home: string, marking: Marking) => {
  const from = <A, E>(ask: (ks: Keyspace) => Effect.Effect<A, E>, none: A) =>
    Effect.flatMap(marking.held, (ks) => (ks === undefined ? Effect.succeed(none) : ask(ks)));
  const methods: ProductMethods = {
    ...folderMethods(home, marking),
    ...strayMethods(home, marking),
    agreed: (id, stamp, met) => from<readonly StraySized[], Refusal>((ks) => agreedAt(home, marking, ks, id, stamp, met), []),
    keepers: (ids) => from<readonly string[], never>((ks) => (ids.length === 0 ? Effect.succeed([]) : keepersOf(ks, ids)), []),
    due: () => from<readonly string[], never>(runsDue, []),
    list: (id, told) => listed(home, marking, id, told),
    listWhole: (id, told) => Effect.asVoid(listed(home, marking, id, told, { over: true, whole: true })),
    standing: (id) => from<readonly FolderStands[], never>((ks) => standingAt(home, ks, id), []),
    keeps: (id) => from((ks) => keepsAny(home, ks, id), false),
    page: (id, step, first, limit) => from<ProductPage, never>((ks) => pageAt(ks, id, step, first, limit), { items: [], next: null }),
    named: (id, step, paths) => from<readonly ProductNamed[], never>((ks) => namedAt(home, ks, id, step, paths), []),
    top: (id, step) => topNow(home, id, step),
    now: (id, step, told) => from<readonly Product[], Refusal>((ks) => nowAt(home, ks, id, step, told), []),
    namedNow: (id, step, paths) => from<readonly ProductNamed[], never>((ks) => namedNowAt(home, ks, id, step, paths), []),
    opened: (opening) => openedAt(home, marking, opening),
    compared: (id, step, files) => comparedAt(marking, id, step, files),
    paged: (asked, after, limit) => from<readonly ProductListed[], never>((ks) => productsPaged(ks, asked, after, limit), []),
    summed: (asked, last) => from<ProductsSummed, never>((ks) => productsSummed(ks, asked, last), NOTHING),
    counted: (id) => from<ProductsCounted, never>((ks) => countedOf(ks, 'f.run = ? AND f.run_gone = 0', [id]), { files: 0, bytes: 0 }),
    called: (name) => from<ProductListed | undefined, never>((ks) => productCalled(ks, name), undefined),
    remove: (name) => removedAs(home, marking, name),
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
  Effect.ignoreCause(listed(home, marking, id, () => Effect.succeed([]), { over: true }));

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

/** What some products come to: how many files, and their bytes. */
export type ProductsCounted = { readonly files: number; readonly bytes: number };

/** What the kept files of the folders `clause` names come to. */
const countedOf = (tx: RowReads, clause: string, values: readonly string[]) =>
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
