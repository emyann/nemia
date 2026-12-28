/**
 * Which row a change of a watched table prints (apps/cli, src/objects/get-watch.ts, `rowPrintedOf`), from the change's word, whether its
 * event carries the object's cells, and whether this client holds the row it last had of that object. The api sends an object added or
 * modified with its row. It sends one removed with the row it was last read at where the list is read again, and with the object's
 * metadata and no cells where only the removal's record is left, so the row a person last saw is this client's to keep. The rows
 * themselves, and that one burst prints an object once, are the code's: tests hold those.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What happened to the object: a watch event's type but BOOKMARK and ERROR, which are of no object. */
export type RowChange = 'ADDED' | 'MODIFIED' | 'DELETED';

/** The row a change prints: the one its event carries (`sent`), the one last had of the object (`held`), or no line (`none`). */
export type RowPrinted = 'sent' | 'held' | 'none';

const rowPrintedSpec = spec<(change: RowChange, carried: boolean, held: boolean) => RowPrinted>({
  requires: ({ input: [change, carried] }) => change === 'DELETED' || carried,
  ensures: {
    aChangePrintsTheRowItCarries: {
      description: 'An object added or modified prints the row sent with it, never the one held from before',
      condition: ({ input: [change], output }) => change === 'DELETED' || output === 'sent',
    },
    aRemovalPrintsTheRowLastHeld: {
      description: 'An object removed prints the row last had of it, whatever its event carries',
      condition: ({ input: [change, , held], output }) => change !== 'DELETED' || !held || output === 'held',
    },
    aRemovalNotHeldPrintsTheRowItCarries: {
      description: 'An object removed that this client holds no row of prints the row sent with it',
      condition: ({ input: [change, carried, held], output }) => change !== 'DELETED' || held || !carried || output === 'sent',
    },
    aRemovalWithNoRowPrintsNothing: {
      description: 'An object removed with no cells, that this client holds no row of, prints no line',
      condition: ({ input: [change, carried, held], output }) => change !== 'DELETED' || held || carried || output === 'none',
    },
  },
});

/** `rowPrintedOf`'s type, which src/objects/get-watch.ts takes. */
export type RowPrintedOf = Implementation<typeof rowPrintedSpec>;
