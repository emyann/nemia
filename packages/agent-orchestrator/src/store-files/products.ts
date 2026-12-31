/**
 * The state of a product, a file a step left in its files folder, and when a folder is listed: pure decisions, each proved law by law.
 * `productMove` is the machine, read afresh from the row and the folder each time (contracts/product-state.contract.ts); `productWritten`
 * is what a listing writes of one path's row, asked of that machine; `listingDue` says whether a folder is listed now
 * (contracts/listing-due.contract.ts). One store writes the state (`products.store.ts`), and asks `productWritten` before each write.
 * `filesRead` says where a read takes a step's files from, and `fileOpened` what is said of one as it is opened
 * (contracts/products-read.contract.ts).
 * `productDiagram` prints the machine for the package's README, between `diagram:product` markers.
 */
import type { ListingDue } from '../../contracts/listing-due.contract.ts';
import type { ProductEvent, ProductMoved, ProductPlace, ProductState, ProductWritten } from '../../contracts/product-state.contract.ts';
import type { FileOpenedOf, FilesRead } from '../../contracts/products-read.contract.ts';

export type { ListingFacts } from '../../contracts/listing-due.contract.ts';
export type { FileSeen, ProductRow, ProductState } from '../../contracts/product-state.contract.ts';
export type { FileOpened, FilesFrom, FoundAt } from '../../contracts/products-read.contract.ts';

/** What moves a product, in words, as the diagram says it. */
const PRODUCT_EVENTS: Readonly<Record<ProductEvent, string>> = {
  found: 'its file is there',
  missed: 'its closeout names it and it is not there',
  gone: 'its step or a check took it away',
  removed: 'Nemia removed the files',
};

/** Where a path of a files folder can be, in the order the diagram names them. */
const PRODUCT_PLACES: readonly ProductPlace[] = ['none', 'kept', 'removed', 'lost'];

/** Where each event leaves a product whose row says neither `removed` nor `lost`. */
const LEAVES: Readonly<Record<ProductEvent, ProductPlace>> = { found: 'kept', missed: 'lost', gone: 'none', removed: 'removed' };

/**
 * What an event does to a product (contracts/product-state.contract.ts): what Nemia removed stays removed until a file is there again, and
 * what was lost before Nemia removed the files stays lost.
 * @param from Where the product is, read from its row now.
 * @param event What the listing found of its file.
 */
export const productMove: ProductMoved = (from, event) => {
  const stays = event !== 'found' && (from === 'removed' || (from === 'lost' && event === 'removed'));
  const to = stays ? from : LEAVES[event];
  return to === from ? { kind: 'stays' } : { kind: 'edge', to };
};

/**
 * What a listing writes of one path's row (contracts/product-state.contract.ts): nothing where the row says already what is there.
 * @param held The path's row, or null where it has none.
 * @param seen What the listing found of the path.
 */
export const productWritten: ProductWritten = (held, seen) => {
  const from: ProductPlace = held === null ? 'none' : held.state;
  const event: ProductEvent = seen.file !== null ? 'found' : seen.removing ? 'removed' : seen.named ? 'missed' : 'gone';
  const move = productMove(from, event);
  const state = move.kind === 'edge' ? move.to : from;
  if (state === 'none') return held === null ? { kind: 'none' } : { kind: 'drop' };
  const { size, writtenMs } = seen.file ?? held ?? { size: null, writtenMs: null };
  if (held !== null && held.state === state && held.size === size && held.writtenMs === writtenMs) return { kind: 'none' };
  return { kind: 'put', row: { state, size, writtenMs } };
};

/**
 * Whether a files folder is listed now (contracts/listing-due.contract.ts).
 * @param facts Where the step whose folder it is stands, as the store's rows say.
 * @param listed What its last listing was taken at, or null for a folder never listed.
 */
export const listingDue: ListingDue = (facts, listed) => {
  if (!facts.signed && !facts.ended && !facts.removed) return false;
  if (listed === null || listed.try !== facts.try || listed.task !== facts.task || listed.checked !== facts.checked) return true;
  return (facts.ended && !listed.ended) || (facts.removed && !listed.removed);
};

/**
 * Where a read takes a step's files from (contracts/products-read.contract.ts): the disk while somebody may still write there, else the
 * rows, the folder listed first where it is due.
 * @param folder Where the files folder stands now.
 */
export const filesRead: FilesRead = (folder) => {
  const { signed, ended, checking, removed, due } = folder;
  if (!removed && (checking || (!signed && !ended))) return 'disk';
  return due ? 'list' : 'rows';
};

/**
 * The state of a product whose bytes are gone; null for one that is there.
 * @param state The state its row says.
 */
export const goneAs = (state: ProductState) => (state === 'kept' ? null : state);

/**
 * What is said of one file as it is opened (contracts/products-read.contract.ts), and whether its row is written to say so.
 * @param file The state its row says, what was found at its path, and how its folder stands.
 */
export const fileOpened: FileOpenedOf = (file) => {
  const { held, found, removing, working } = file;
  if (found === 'read') return { said: 'served', write: false };
  if (found === 'unread' || held === null || (held === 'kept' && working)) return { said: 'absent', write: false };
  if (held !== 'kept') return { said: held, write: false };
  return { said: removing ? 'removed' : 'lost', write: true };
};

/**
 * A product's state as a Mermaid state diagram: every move `productMove` makes, by the fact that makes it.
 * @public
 */
export const productDiagram = () => {
  const edges = PRODUCT_PLACES.flatMap((from) =>
    (Object.keys(PRODUCT_EVENTS) as ProductEvent[]).flatMap((event) => {
      const move = productMove(from, event);
      return move.kind === 'edge' ? [`  ${from} --> ${move.to}: ${PRODUCT_EVENTS[event]}`] : [];
    }),
  );
  return ['stateDiagram-v2', '  [*] --> none', ...edges].join('\n');
};
