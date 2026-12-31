/**
 * The files of a run's steps as a read answers them (`runProducts`, `stepProducts`, `namedProducts`, `productOpened`). Each asks the Run
 * door's `products` where a folder stands now: a step at work is read on the disk, a folder due a listing is listed first, and every other
 * is read off its rows. A listing that fails does not fail the read: the folders it left due are read on the disk, and one that does not
 * read says why. A run's own read walks no folder: of a step at work it says the top alone, and the files are walked when a person opens
 * them.
 */
import { Effect } from 'effect';
import { STEP_FILES_PAGE, type StepFiles, type StepProducts } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { whyOf } from '../pace/paced.verb.ts';
import { RunId } from '../record/record.model.ts';
import { fileHeld } from '../step-files/step-files.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { EngineService } from '../runtime-client.ts';
import { artifactsDir } from './paths.store.ts';
import { goneAs } from './index.ts';
import type { FolderStands, Product, ProductNamed } from './products.store.ts';
import { toldTo } from './products.verb.ts';

/** Where the folders of the run stand, those due listed first where `asks` one of them; a listing that fails leaves them due. */
const standing = Effect.fnUntraced(function* (id: RunId, asks: (folder: FolderStands) => boolean = () => true) {
  const { products } = yield* RunDoor;
  const now = yield* products.standing(id);
  if (!now.some((folder) => folder.from === 'list' && asks(folder))) return now;
  yield* Effect.ignoreCause(products.list(id, toldTo(yield* EngineService)));
  return yield* products.standing(id);
});

/** What files come to. */
const totalsOf = (files: readonly Product[]) => {
  const kept = files.filter((file) => goneAs(file.state) === null);
  return { count: files.length, size: kept.reduce((sum, file) => sum + (file.size ?? 0), 0), gone: files.length - kept.length };
};

/** Why a folder did not read, as a step says it. */
const unread = (why: string) => `Its files could not be read (${why}).`;

/** What a folder comes to for its run: its rows' totals, or, of a step at work, what its top holds; undefined where it is not there. */
const saidOf = Effect.fnUntraced(function* (id: RunId, { step, from, count, size, gone }: FolderStands) {
  const { products } = yield* RunDoor;
  if (from === 'rows') return { count, size, gone, deeper: false, error: null } satisfies StepProducts;
  const top = yield* products.top(id, step);
  return top === undefined ? undefined : ({ ...top, gone: 0, error: null } satisfies StepProducts);
});

/**
 * What each step's files folder of the run holds, as totals, by step: a step with no such folder has none. A folder that does not read says
 * why, and the others are whole.
 * @param runId The run's id.
 */
export const runProducts = Effect.fn('runProducts')(function* (runId: string) {
  const id = RunId.read(runId);
  const said = yield* Effect.forEach(yield* standing(id), (folder) =>
    Effect.map(
      Effect.catchCause(saidOf(id, folder), (cause) =>
        Effect.succeed({ count: 0, size: 0, gone: 0, deeper: false, error: unread(whyOf(cause)) } satisfies StepProducts),
      ),
      (products) => [folder.step, products] as const,
    ),
  );
  return new Map(said.flatMap(([step, products]) => (products === undefined ? [] : [[step, products] as const])));
});

/** How many runs of a factory are said to hold the most. */
const LARGEST = 5;

/**
 * What the runs of a factory hold on the disk together, off the rows of their files and folders, and those that hold the most.
 * @param factory The factory's name.
 */
export const factoryStorage = Effect.fn('factoryStorage')(function* (factory: string) {
  return yield* (yield* RunDoor).products.factoryStorage(factory, LARGEST);
});

/** Where a read of a step's files starts and how many it answers. */
type PageAsked = { readonly from?: string; readonly limit?: number };

/**
 * A page of the files a step left, in the order of their paths, with the totals of them all; none for a step with no files folder. A folder
 * that does not read is a defect, which says what the filesystem did.
 * @param runId The run's id.
 * @param step The step's name.
 * @param page The path the page starts at, the first where not given, and how many files it holds.
 */
export const stepProducts = Effect.fn('stepProducts')(function* (
  runId: string,
  step: string,
  { from = '', limit = STEP_FILES_PAGE.byDefault }: PageAsked = {},
) {
  const id = RunId.read(runId);
  const { products } = yield* RunDoor;
  const dir = artifactsDir(yield* StoreRoot, { id }, step);
  const answer = (totals: Omit<StepFiles, 'items' | 'next'>, items: readonly Product[], next: string | null) =>
    ({ ...totals, items: items.map((row) => fileHeld({ id }, step, dir, row)), next }) satisfies StepFiles as StepFiles;
  const stands = (yield* standing(id, (folder) => folder.step === step)).find((folder) => folder.step === step);
  if (stands === undefined) return answer({ count: 0, size: 0, gone: 0 }, [], null);
  if (stands.from === 'rows') {
    const { items, next } = yield* products.page(id, step, from, limit);
    return answer({ count: stands.count, size: stands.size, gone: stands.gone }, items, next);
  }
  const files = yield* products.now(id, step, toldTo(yield* EngineService));
  const first = Buffer.from(from);
  const rest = files.filter((file) => Buffer.compare(Buffer.from(file.path), first) >= 0);
  return answer(totalsOf(files), rest.slice(0, limit), rest[limit]?.path ?? null);
});

/**
 * What is known of the files a step's closeouts named, by path from its files folder; a path nothing is known of has no entry, and where
 * the folder does not read none has.
 * @param runId The run's id.
 * @param step The step's name.
 * @param paths The paths named, from the folder.
 */
export const namedProducts = Effect.fn('namedProducts')(function* (runId: string, step: string, paths: readonly string[]) {
  const id = RunId.read(runId);
  const { products } = yield* RunDoor;
  const byPath = (rows: readonly ProductNamed[]) => new Map(rows.map((row) => [row.path, row]));
  if (paths.length === 0) return byPath([]);
  const stands = (yield* standing(id, (folder) => folder.step === step)).find((folder) => folder.step === step);
  if (stands?.from === 'rows') return byPath(yield* products.named(id, step, paths));
  return byPath(yield* Effect.catchCause(products.namedNow(id, step, paths), () => Effect.succeed([])));
});

/**
 * One file of a step's files folder opened: its bytes, or why there are none, `removed`, `lost` or `absent`, which its row is made to say
 * where it said kept (`fileOpened`). A folder due a listing is listed first where the file is not there, so one
 * its step deleted is not said lost.
 * @param runId The run's id.
 * @param step The step's name.
 * @param path The file's path from the folder.
 */
export const productOpened = Effect.fn('productOpened')(function* (runId: string, step: string, path: string) {
  const id = RunId.read(runId);
  const { products } = yield* RunDoor;
  const opening = { id, step, path, told: toldTo(yield* EngineService) };
  const opened = yield* products.opened({ ...opening, listed: false });
  if (opened.said !== 'absent' || opened.from !== 'list') return opened;
  yield* standing(id, (folder) => folder.step === step);
  return yield* products.opened({ ...opening, listed: true });
});
