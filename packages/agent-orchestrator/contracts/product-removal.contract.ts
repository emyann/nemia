/**
 * The removal of one product a person asks for (agent-orchestrator, src/store-files/product-removal.ts): what the ask does
 * (`productRemovalAsked`), and what is done of a removal already asked, by the call that asked it or by a later look at the folder
 * (`productRemovalDue`). A removal is written on the product's row first, then its file goes, then the row says `removed`
 * (`productWritten`): a call cut short is finished by the next look, which reads the row and the folder afresh.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProductState } from 'objects';

/**
 * What the ask reads: whether the product's run is at rest (finished, and no write has reopened it), whether that run was removed since and
 * left the file behind (`runGone`), and the state the product's row says.
 */
export type RemovalAskedOf = { readonly atRest: boolean; readonly runGone: boolean; readonly state: ProductState };

/**
 * What an ask to remove a product does: remove it (`remove`); nothing, its file being gone already (`already`), so a call sent again
 * answers the same; its row dropped alone (`drop`), no file being left and no run to say it of; or it is refused, its run being in play
 * (`inPlay`).
 */
export type RemovalAnswer = 'remove' | 'already' | 'drop' | 'inPlay';

const productRemovalAskedSpec = spec<(asked: RemovalAskedOf) => RemovalAnswer>({
  ensures: {
    onlyAtRest: {
      description: 'A product is removed exactly where its file is kept and its run is at rest or gone',
      condition: ({ input: [{ atRest, runGone, state }], output }) => (output === 'remove') === ((atRest || runGone) && state === 'kept'),
    },
    refusedInPlay: {
      description: 'The ask is refused exactly where the file is kept and its run is there and still in play',
      condition: ({ input: [{ atRest, runGone, state }], output }) => (output === 'inPlay') === (!atRest && !runGone && state === 'kept'),
    },
    noRowWithoutFileOrRun: {
      description: 'A row that says no file is dropped exactly where its run is gone, since nothing is left for it to say',
      condition: ({ input: [{ runGone, state }], output }) => (output === 'drop') === (runGone && state !== 'kept'),
    },
  },
});

/** `productRemovalAsked`'s type, which `src/store-files/product-removal.ts` takes. */
export type ProductRemovalAsked = Implementation<typeof productRemovalAskedSpec>;

/** A file, by its size in bytes and when it was last written, in ms: null where the row never saw it. */
export type FileStamp = { readonly size: number | null; readonly writtenMs: number | null };

/**
 * What a look at an asked removal reads: whether the run is at rest, as one removed since always is, the file as the row says it, and as
 * the folder shows it now.
 */
export type RemovalSeen = { readonly atRest: boolean; readonly row: FileStamp; readonly file: FileStamp | null };

/**
 * What is done of an asked removal: the file is taken away and the row then says removed (`unlink`); the row says removed, the file being
 * gone already (`say`); or the ask is dropped and the file stays (`letGo`).
 */
export type RemovalDue = 'unlink' | 'say' | 'letGo';

const productRemovalDueSpec = spec<(seen: RemovalSeen) => RemovalDue>({
  ensures: {
    onlyTheFileAskedOf: {
      description: 'A file is taken away exactly where its run is still at rest and it is the file the person saw, by size and time',
      condition: ({ input: [{ atRest, row, file }], output }) =>
        (output === 'unlink') === (atRest && file !== null && file.size === row.size && file.writtenMs === row.writtenMs),
    },
    goneIsSaid: {
      description: 'A removal whose file is gone is said, whatever its run does since, so one cut short ends as removed, never as lost',
      condition: ({ input: [{ file }], output }) => (output === 'say') === (file === null),
    },
  },
});

/** `productRemovalDue`'s type, which `src/store-files/product-removal.ts` takes. */
export type ProductRemovalDue = Implementation<typeof productRemovalDueSpec>;
