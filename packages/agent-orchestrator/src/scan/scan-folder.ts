/**
 * What a scan does with each folder it comes to (`scanReach`), and what it says becomes of one it was asked (`scanFate`), each proved by
 * `contracts/scan-folder.contract.ts`; whether a folder's names are those of a git repository; and what the daemon and the scan's own
 * thread say to each other (`ScanAsked`, `ScanSaid`). Pure, and loaded by that thread (`scan-worker.verb.ts`), so it imports nothing but
 * types.
 */
import type { ScanKind, ScanResult } from 'objects';
import type { ScanFateOf, ScanReachOf } from '../../contracts/scan-folder.contract.ts';

/** A folder of a scan's result, as it is served. */
export type ScannedFolder = ScanResult['folders'][number];

/** A folder a scan is asked, as the store names it: its links are followed on the scan's own thread. */
export type FolderAsked = Pick<ScannedFolder, 'path' | 'mounts'> & { readonly kind: ScanKind };

/** What a scan's thread is handed: the folders, and the store's root, the home and each harness's own folder, which bound it. */
export type ScanAsked = {
  readonly folders: readonly FolderAsked[];
  readonly store: string;
  readonly home: string;
  readonly harnesses: readonly string[];
};

/** How far a scan is: the names it has read, and the folders it is done with, of those it has. */
export type ScanCounts = { readonly names: number; readonly folders: { readonly read: number; readonly total: number } };

/** What a scan's thread says: how far it is, at most once a second, and last what it found. */
export type ScanSaid = { readonly counts: ScanCounts; readonly found?: readonly ScannedFolder[] };

/**
 * Whether `inner` is `outer` or under it, each an absolute path its links followed.
 * @param inner The path that may be inside.
 * @param outer The folder it may be inside of.
 */
export const isIn = (inner: string, outer: string) =>
  inner === outer || outer === '/' || (inner.startsWith(outer) && inner.charAt(outer.length) === '/');

/**
 * What a scan does with a folder it comes to: one it is asked, or one it meets inside.
 * @param folder The folder, its links followed.
 * @param store The store's root, its links followed.
 * @param home The home of the machine's user, its links followed.
 * @param harnesses Each harness's own folder, its links followed.
 * @param mounted The volume the folder was come to from, itself where it is one; null where no person mounted it.
 */
export const scanReach: ScanReachOf = (folder, store, home, harnesses, mounted) => {
  if (isIn(folder, store)) return 'Store';
  if (isIn(home, folder)) return 'Home';
  return harnesses.some((harness) => isIn(folder, harness) && (mounted === null || !isIn(mounted, harness))) ? 'Harness' : 'Walk';
};

/**
 * What becomes of a folder outside the store.
 * @param facts Whether a tool of Nemia keeps it, a factory writes it, and it is a git repository.
 */
export const scanFate: ScanFateOf = (facts) => (!facts.isKept && !facts.isWritten && facts.isRepository === false ? 'Yours' : 'Kept');

/**
 * Whether a folder that holds `names` is a git repository: a checkout, by its `.git`, or a bare one.
 * @param names The names directly in the folder.
 */
export const isRepositoryOf = (names: readonly string[]) =>
  names.includes('.git') || (names.includes('HEAD') && names.includes('objects') && names.includes('refs'));
