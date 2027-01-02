/**
 * What a scan does with each folder it is asked, and what it says becomes of it (agent-orchestrator, src/scan/scan-folder.ts): whether the
 * folder is walked (`scanReach`), and its fate (`scanFate`).
 *
 * A scan sizes what Nemia's work fills outside the store. What is inside the store is sized by the daemon's sweep and counted there; a
 * folder that is a person's home, or holds it, is never walked, whoever mounts it. A folder outside the store is never said to leave:
 * nothing of Nemia removes one. It is the person's to decide only where nothing of theirs or of Nemia's is known to need it written or
 * kept: a volume steps only read, that is no git repository and no folder a tool of Nemia keeps.
 *
 * Every path is absolute, its links followed and with no slash at its end but the root's own, as `realpath` answers one.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StorageFate } from 'objects';

/** What a scan does with a folder: it walks it, leaves it to the store's own reading, or leaves it since a home is in it. */
export type ScanReach = 'Walk' | 'Store' | 'Home';

/** Whether `inner` is `outer` or under it. */
const isIn = (inner: string, outer: string) =>
  inner === outer || outer === '/' || (inner.startsWith(outer) && inner.charAt(outer.length) === '/');

const scanReachSpec = spec<(folder: string, store: string, home: string) => ScanReach>({
  ensures: {
    theStoreIsCountedOnce: {
      description: 'A folder that is the store or is inside it is left to the reading of the store, and no other is',
      condition: ({ input: [folder, store], output }) => (output === 'Store') === isIn(folder, store),
    },
    noHomeIsWalked: {
      description: 'A folder outside the store that is the person’s home, or holds it, is not walked, and is said so',
      condition: ({ input: [folder, store, home], output }) => isIn(folder, store) || !isIn(home, folder) || output === 'Home',
    },
    theRestIsWalked: {
      description: 'Any other folder is walked, one inside the home and one that holds the store among them',
      condition: ({ input: [folder, store, home], output }) => isIn(folder, store) || isIn(home, folder) || output === 'Walk',
    },
  },
});

/** `scanReach`'s type, which `src/scan/scan-folder.ts` takes: what a scan does with a folder it is asked. */
export type ScanReachOf = Implementation<typeof scanReachSpec>;

/** What is known of a folder outside the store. */
export type ScanFolderFacts = {
  /** Whether a tool Nemia runs keeps it: a harness's own folder, the runtime's, the command line's. */
  readonly isKept: boolean;
  /** Whether a factory mounts it writable. */
  readonly isWritten: boolean;
  /** Whether it is itself a git repository, null where that did not read. */
  readonly isRepository: boolean | null;
};

const scanFateSpec = spec<(facts: ScanFolderFacts) => Extract<StorageFate, 'Kept' | 'Yours'>>({
  ensures: {
    onlyReadAndNoRepositoryIsYours: {
      description:
        'A volume every factory only reads, that is no git repository and that no tool of Nemia keeps, is the person’s to decide',
      condition: ({ input: [facts], output }) => facts.isKept || facts.isWritten || facts.isRepository !== false || output === 'Yours',
    },
    theRestIsKept: {
      description:
        'A folder a tool keeps, one a factory writes, a repository, and one that may be a repository for all that was read, is kept',
      condition: ({ input: [facts], output }) => (!facts.isKept && !facts.isWritten && facts.isRepository === false) || output === 'Kept',
    },
  },
});

/** `scanFate`'s type, which `src/scan/scan-folder.ts` takes: what becomes of a folder outside the store. */
export type ScanFateOf = Implementation<typeof scanFateSpec>;
