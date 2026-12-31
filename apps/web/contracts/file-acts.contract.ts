/**
 * What a person may do to a file of the Files page (`fileActs`, apps/web, src/lib/files.ts), read by its row and by the viewer's sheet:
 * open it, which its download goes with, and take it away. It is chosen from what the list says of the file. Whether its run is still in
 * play is not among it: the api refuses that removal, and the page says its words. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProductOwner, ProductState } from 'objects';

/** What the list says of a file: whether its bytes are there, and whether the run that left it is. */
export type FileStand = { readonly state: ProductState; readonly owner: ProductOwner };

/**
 * What is offered: whether it `opens`, and how it is taken away: its bytes removed for good (`remove`), its line alone cleared from the
 * list, no byte being left (`clear`), or not at all, null.
 */
export type FileActs = { readonly opens: boolean; readonly away: 'remove' | 'clear' | null };

const fileActsSpec = spec<(file: FileStand) => FileActs>({
  ensures: {
    opensWhatIsThere: {
      description: 'A file opens, and downloads, exactly where its bytes are there',
      condition: ({ input: [file], output }) => output.opens === (file.state === 'kept'),
    },
    removesWhatIsThere: {
      description: 'Its bytes may be removed exactly where they are there, whether or not its run is',
      condition: ({ input: [file], output }) => (output.away === 'remove') === (file.state === 'kept'),
    },
    clearsWhatNothingHolds: {
      description:
        'A line is cleared exactly where both the bytes and the run are gone: while the run is there, it says what became of its file',
      condition: ({ input: [file], output }) => (output.away === 'clear') === (file.state !== 'kept' && file.owner === 'removed'),
    },
  },
});

/** `fileActs`'s type, which src/lib/files.ts takes. */
export type FileActsOf = Implementation<typeof fileActsSpec>;
