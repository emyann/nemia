/**
 * The state of a product, a file a step left in its files folder (agent-orchestrator, src/store-files/products.ts; no code yet): where it
 * is and what moves it (`productMove`), and what a listing of the folder writes of one file's row (`productWritten`). The state is written
 * on the product's row by those moves alone, by one store (`src/store-files/products.store.ts`), read afresh from the row and the folder
 * each time, so a listing cut short is finished by the next and one taken again writes nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where a product is: its bytes are there (`kept`), Nemia removed them (`removed`), or they are gone and Nemia did not (`lost`). */
export type ProductState = 'kept' | 'removed' | 'lost';

/** Where a path of a files folder is: it has no row (`none`), or its row's state. */
export type ProductPlace = 'none' | ProductState;

/**
 * What moves a product: its file is in the folder (`found`); the step's closeout names it and it is not there (`missed`); it is not there,
 * no closeout names it, and the step or its checks worked in the folder since it was listed (`gone`); or Nemia removed the run's files and
 * it is not there (`removed`).
 */
export type ProductEvent = 'found' | 'missed' | 'gone' | 'removed';

/** What an event does: move the product, `none` for a row taken away, or leave it as it is. */
export type ProductMove = { readonly kind: 'edge'; readonly to: ProductPlace } | { readonly kind: 'stays' };

/** Where `move` leaves a product that was at `from`. */
const after = (from: ProductPlace, move: ProductMove) => (move.kind === 'edge' ? move.to : from);

const productMoveSpec = spec<(from: ProductPlace, event: ProductEvent) => ProductMove>({
  ensures: {
    aFileThereIsKept: {
      description: 'A file found in the folder is kept, whatever was said of it before',
      condition: ({ input: [from, event], output }) => event !== 'found' || after(from, output) === 'kept',
    },
    aNamedFileNotThereIsLost: {
      description: 'A file a closeout names that is not there is lost, unless Nemia removed it',
      condition: ({ input: [from, event], output }) =>
        event !== 'missed' || after(from, output) === (from === 'removed' ? 'removed' : 'lost'),
    },
    whatTheStepTookAwayIsNoProduct: {
      description: 'A file nobody names that its own step or checks took away has no row left, unless Nemia removed it',
      condition: ({ input: [from, event], output }) =>
        event !== 'gone' || after(from, output) === (from === 'removed' ? 'removed' : 'none'),
    },
    whatNemiaRemovedSaysSo: {
      description: 'A file gone as Nemia removes the files is removed, but one already lost stays lost',
      condition: ({ input: [from, event], output }) =>
        event !== 'removed' || after(from, output) === (from === 'lost' ? 'lost' : 'removed'),
    },
    anEdgeMoves: {
      description: 'A move to where the product already is is no move',
      condition: ({ input: [from], output }) => output.kind !== 'edge' || output.to !== from,
    },
  },
});
export type ProductMoved = Implementation<typeof productMoveSpec>;

/** A file as the folder shows it: its size in bytes and when it was last written, in ms. */
export type FileSeen = { readonly size: number; readonly writtenMs: number };

/** A product's row: its state, with the size and the time last seen of its file, each null where it was never seen there. */
export type ProductRow = { readonly state: ProductState; readonly size: number | null; readonly writtenMs: number | null };

/**
 * What a listing reads of one path: its file where it is there, whether the step's closeout names it, and whether Nemia removed the files.
 * A path is asked about only where something says it: a row, a file there, or a closeout.
 */
export type ProductSeen = { readonly file: FileSeen | null; readonly named: boolean; readonly removing: boolean };

/** What a listing writes of a path's row: nothing, the row as given, or the row taken away. */
export type ProductWrite = { readonly kind: 'none' } | { readonly kind: 'put'; readonly row: ProductRow } | { readonly kind: 'drop' };

/** Whether `n` is a whole number well inside what a double holds exactly. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

const productWrittenSpec = spec<(held: ProductRow | null, seen: ProductSeen) => ProductWrite>({
  requires: ({ input: [held, seen] }) =>
    (held !== null || seen.file !== null || seen.named) &&
    (seen.file === null || (whole(seen.file.size) && whole(seen.file.writtenMs))) &&
    (held === null || ((held.size === null || whole(held.size)) && (held.writtenMs === null || whole(held.writtenMs)))),
  ensures: {
    aFileThereIsHeldAsItIs: {
      description:
        'A file that is there has a row that says kept, with its size and time; nothing is written where the row says so already',
      condition: ({ input: [held, { file }], output }) => {
        if (file === null) return true;
        const same = held !== null && held.state === 'kept' && held.size === file.size && held.writtenMs === file.writtenMs;
        if (same) return output.kind === 'none';
        return (
          output.kind === 'put' && output.row.state === 'kept' && output.row.size === file.size && output.row.writtenMs === file.writtenMs
        );
      },
    },
    aFileNotThereIsNeverKept: {
      description: 'No row is left saying kept of a file that is not there',
      condition: ({ input: [held, { file }], output }) =>
        file !== null ||
        (output.kind === 'put' ? output.row.state !== 'kept' : output.kind === 'drop' || held === null || held.state !== 'kept'),
    },
    removedIsSaidOfWhatNemiaRemoved: {
      description:
        'A row is made to say removed exactly for a file not there as Nemia removes the files, whose row does not say removed or lost',
      condition: ({ input: [held, seen], output }) =>
        (output.kind === 'put' && output.row.state === 'removed') ===
        (seen.file === null && seen.removing && (held === null || held.state === 'kept')),
    },
    lostIsSaidOfWhatACloseoutNames: {
      description: 'A row is made to say lost exactly for a named file not there that Nemia did not remove, whose row does not say so yet',
      condition: ({ input: [held, seen], output }) =>
        (output.kind === 'put' && output.row.state === 'lost') ===
        (seen.file === null && !seen.removing && seen.named && (held === null || held.state === 'kept')),
    },
    aRowGoesOnlyWithAFileNobodyNames: {
      description: 'A row is taken away exactly where its file is not there, nobody names it, and Nemia removed nothing',
      condition: ({ input: [held, seen], output }) =>
        (output.kind === 'drop') === (held !== null && held.state !== 'removed' && seen.file === null && !seen.named && !seen.removing),
    },
    whatWasSeenIsKept: {
      description: 'A row that comes to say removed or lost keeps the size and time last seen of its file, none where it was never seen',
      condition: ({ input: [held, { file }], output }) =>
        file !== null ||
        output.kind !== 'put' ||
        (output.row.size === (held === null ? null : held.size) && output.row.writtenMs === (held === null ? null : held.writtenMs)),
    },
  },
});
export type ProductWritten = Implementation<typeof productWrittenSpec>;
