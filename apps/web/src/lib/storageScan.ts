/**
 * What the Storage page says of the scan of what is beside the store (`StorageScan`): what it draws and offers by where the scan stands
 * (`scanShown`, proved by `contracts/scan-shown.contract.ts`), the folders a scan sized as blocks of the store's own kind, what is in no
 * sum and why, and its counts in words. No fate is worked out here: a folder's is the read's. Pure.
 */
import type { ScanPhaseWord, ScanResult, ScanUnsized, StorageRow } from 'objects';
import type { ScanShownOf } from '../../contracts/scan-shown.contract.ts';
import { type StorageBlock, storageBlocks } from './storage.ts';

/**
 * What the page draws of the scan: what the last whole one found wherever there is one, the one press there is, and what is said of a scan
 * that runs or did not end whole.
 * @param phase Where the last scan stands.
 * @param hasResult Whether a whole scan was ever read.
 */
export const scanShown: ScanShownOf = (phase: ScanPhaseWord, hasResult: boolean) => ({
  draws: hasResult ? 'Result' : 'Block',
  press: phase === 'Running' ? 'Stop' : hasResult ? 'ScanAgain' : 'Scan',
  says: phase === 'None' || phase === 'Succeeded' ? 'Nothing' : phase,
});

/**
 * Whether a scan runs now, whose figures are read again each second.
 * @param phase Where the last scan stands, undefined while it was not read.
 */
export const isScanning = (phase: ScanPhaseWord | undefined) => phase === 'Running';

/** A folder a scan was asked. */
type ScanFolder = ScanResult['folders'][number];

/** `n` of something, its word in the plural but for one. */
const counted = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/**
 * How many names were not read, in words.
 * @param n How many, above zero.
 */
export const unreadWords = (n: number) => `${counted(n, 'name', 'names')} not read`;

/**
 * How many files and folders a scan has read, in words.
 * @param n How many.
 */
export const readWords = (n: number) => `${counted(n, 'file or folder', 'files and folders')} read`;

/** What a volume is, naming each factory that mounts it once: read-only where none of them writes in it. */
const volumeWords = ({ mounts }: ScanFolder) => {
  const isRead = mounts.length > 0 && mounts.every((mount) => mount.readOnly);
  const factories = [...new Set(mounts.map((mount) => mount.factory))];
  return [isRead ? 'Read-only volume' : 'Volume', ...(factories.length === 0 ? [] : [`of ${factories.join(', ')}`])].join(' ');
};

/** What a folder is called, and what it is: a volume by the name a person gave it, one of Nemia's own by ours. */
const namedOf = (folder: ScanFolder) => {
  if (folder.kind === 'Runtime') return { name: 'Engine store' };
  if (folder.kind === 'Client') return { name: 'CLI cache' };
  return { name: folder.mounts[0]?.volume ?? folder.path, given: true, holds: volumeWords(folder) };
};

/** What else is to say of a folder that has a size: where it is, and what of it is in no byte. */
const notesOf = ({ path, judgedAt, elsewhere, unread }: ScanFolder) => [
  path,
  ...(judgedAt === 'Root' ? ['A repository is further down'] : []),
  ...(elsewhere > 0 ? [`${counted(elsewhere, 'folder', 'folders')} inside not counted`] : []),
  ...(unread > 0 ? [unreadWords(unread)] : []),
];

/**
 * The folders a scan sized, as blocks, the largest first.
 * @param folders The folders of the result; one with no size is in `notCounted` alone.
 */
export const scanBlocks = (folders: readonly ScanFolder[]) =>
  folders
    .filter((folder) => folder.bytes !== null)
    .map(
      (folder) =>
        ({
          id: folder.path,
          ...namedOf(folder),
          notes: notesOf(folder),
          fate: folder.fate,
          bytes: folder.bytes,
        }) satisfies StorageBlock as StorageBlock,
    )
    .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));

/** Why a folder has no size, in words. */
const WHY: Readonly<Record<ScanUnsized, string>> = {
  Home: 'Your home folder',
  Harness: 'In a harness’s own folder',
  Missing: 'Not there',
  Unread: 'Not read',
};

/** Why a folder is on no map and in no list: it has no size, or what it holds takes nothing; undefined where it is on one. */
const leftOut = ({ bytes, unsized, fate }: ScanFolder) => {
  if (bytes === null) return WHY[unsized ?? 'Unread'];
  return bytes === 0 && fate === 'Kept' ? 'Takes no space' : undefined;
};

/** One thing that adds to no sum, and why. */
export type NotCounted = { readonly id: string; readonly name: string; readonly why: string };

/**
 * What adds to no sum of the page, each with why: what Nemia keeps in the store that did not read, which no list names, the folders
 * beside it with no size or that take no space, and the factories whose volumes are not known.
 * @param parts The rows of the store's read.
 * @param last What the last whole scan found, null before any.
 */
export const notCounted = (parts: readonly StorageRow[], last: ScanResult | null) =>
  [
    ...storageBlocks(parts.filter((row) => row.fate === 'Kept' && row.bytes === null)).map(({ id, name }) => ({
      id,
      name,
      why: WHY.Unread,
    })),
    ...(last?.folders ?? []).flatMap((folder) => {
      const why = leftOut(folder);
      const { name, holds } = { holds: undefined, ...namedOf(folder) };
      return why === undefined
        ? []
        : [{ id: folder.path, name, why: [why, holds, folder.path].filter((part) => part !== undefined).join(' · ') }];
    }),
    ...(last?.factoriesUnread ?? []).map((factory) => ({ id: `factory ${factory}`, name: factory, why: 'Its record did not read' })),
  ] satisfies NotCounted[] as NotCounted[];
