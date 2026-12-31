/**
 * How a step's files are read for a person (agent-orchestrator, src/store-files/products.ts; no code yet): where a read of a step's files
 * folder takes them from (`filesRead`), and what is said of one file as it is opened (`fileOpened`). Both are decided from what the store's
 * rows say and what is on the disk at that moment, never from an event, so a run of before the rows, one just signed off and one whose
 * listing was cut short are answered the same way: listed first, and never shown as empty.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ProductState } from './product-state.contract.ts';

/** Where a files folder stands as it is read. */
export type FolderStanding = {
  /** The run collected what the step's current try named, or the run is over. */
  readonly signed: boolean;
  /** The try's session ended. */
  readonly ended: boolean;
  /** One of the try's checks is at work: it is given the same folder, and may write there. */
  readonly checking: boolean;
  /** Nemia removed the run's files, or is removing them. */
  readonly removed: boolean;
  /** The folder is due a listing (`listingDue`, contracts/listing-due.contract.ts). */
  readonly due: boolean;
};

/** Where the files are taken from: the `disk` as it is now, the `rows`, or the rows once the folder was listed (`list`). */
export type FilesFrom = 'disk' | 'list' | 'rows';

/** Whether somebody may still write in the folder: its step's session or one of its checks, its files not removed. */
const atWork = (f: FolderStanding) => !f.removed && (f.checking || (!f.signed && !f.ended));

const filesReadSpec = spec<(folder: FolderStanding) => FilesFrom>({
  ensures: {
    aStepAtWorkIsReadOnTheDisk: {
      description: 'The disk is read exactly while the step or one of its checks may still write in the folder',
      condition: ({ input: [f], output }) => (output === 'disk') === atWork(f),
    },
    whatIsDueIsListedFirst: {
      description: 'A folder nobody works in that is due a listing is listed before it is answered, so none reads as empty for want of one',
      condition: ({ input: [f], output }) => (output === 'list') === (!atWork(f) && f.due),
    },
  },
});
export type FilesRead = Implementation<typeof filesReadSpec>;

/** What was found where a file is opened: its bytes (`read`); something that is no plain file, or does not read (`unread`); or nothing. */
export type FoundAt = 'read' | 'unread' | 'nothing';

/** One file as it is opened: the state its row says, null where it has none, and how its folder stands. */
export type FileOpening = {
  readonly held: ProductState | null;
  readonly found: FoundAt;
  /** Nemia removed the run's files, or is removing them. */
  readonly removing: boolean;
  /** The folder is read on the disk (`filesRead`): its step or a check is at work in it. */
  readonly working: boolean;
};

/** What a person is told of the file, and whether its row is written to say so. */
export type FileOpened = { readonly said: 'served' | 'removed' | 'lost' | 'absent'; readonly write: boolean };

const fileOpenedSpec = spec<(file: FileOpening) => FileOpened>({
  ensures: {
    bytesThereAreServed: {
      description: 'A file is served exactly where its bytes were read, whatever its row says',
      condition: ({ input: [f], output }) => (output.said === 'served') === (f.found === 'read'),
    },
    whatWentSaysWhich: {
      description: 'A file whose row says removed or lost, and which is not there, is said to be so',
      condition: ({ input: [f], output }) =>
        f.found !== 'nothing' || f.held === null || f.held === 'kept' || output.said === f.held,
    },
    aKeptFileFoundGoneIsLost: {
      description: 'A file kept by its row with nothing at its path is lost, or removed where Nemia removes the files, once nobody works there',
      condition: ({ input: [f], output }) =>
        f.found !== 'nothing' || f.held !== 'kept' || f.working || output.said === (f.removing ? 'removed' : 'lost'),
    },
    theRestIsAbsent: {
      description: 'A path with no row, one that does not read, and one a step at work took away are said not to be there, and no more',
      condition: ({ input: [f], output }) =>
        !(f.found === 'unread' || (f.found === 'nothing' && (f.held === null || (f.held === 'kept' && f.working)))) ||
        output.said === 'absent',
    },
    aRowIsWrittenOnce: {
      description: 'A row is written exactly where it says kept and the file is said to be removed or lost',
      condition: ({ input: [f], output }) =>
        output.write === (f.held === 'kept' && (output.said === 'removed' || output.said === 'lost')),
    },
  },
});
export type FileOpenedOf = Implementation<typeof fileOpenedSpec>;
