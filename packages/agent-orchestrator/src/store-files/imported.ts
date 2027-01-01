/**
 * The folder of old files earlier releases moved aside as they imported them, `imported/` under the store's root: what a sweep of the disk
 * does with it (`importedFate`) and the words it is said in. Pure.
 */
import { bytesWords } from 'objects';
import type { ImportedAnnounced, ImportedFateOf, ImportedSeen } from '../../contracts/imported-folder.contract.ts';

export type { ImportedSeen } from '../../contracts/imported-folder.contract.ts';

/** The file whose being in `imported/` keeps the folder: a person's to make. */
export const KEEP = 'keep';

/**
 * What a sweep does with the folder `imported/`.
 * @param seen Whether the folder is there, and whether a person asks that it be kept.
 * @param announced When the feed said it and whether its removal has begun; null where nothing was said of it.
 * @param now The time now, in milliseconds.
 * @param keptFor How long it stays after the feed said it, in milliseconds.
 */
export const importedFate: ImportedFateOf = (seen: ImportedSeen, announced: ImportedAnnounced | null, now, keptFor) => {
  if (!seen.there || seen.kept) {
    if (announced === null) return 'none';
    return announced.removing && !seen.there ? 'say' : 'forget';
  }
  if (announced === null) return 'announce';
  return now - announced.at >= keptFor ? 'remove' : 'wait';
};

/** A time in milliseconds as its words, to the minute, in UTC. */
const timeWords = (at: number) => `${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/**
 * What is said of the folder while its notice runs: what it is, its size, when it goes and how to keep it.
 * @param bytes What it takes, in bytes.
 * @param goesMs When it goes, in milliseconds.
 */
export const importedNote = (bytes: number, goesMs: number) =>
  `imported/, ${bytesWords(bytes)}: the files earlier releases left when they moved their records to the database, which nothing reads. It is removed from ${timeWords(goesMs)}. To keep it, make an empty file named ${KEEP} in it (touch imported/${KEEP} in the store's folder), or move it out of the store.`;

/**
 * What is said of the folder while a person keeps it.
 * @param journals Whether the runtime's old journals are in it, which the upgrade that ended their import moved there.
 */
export const importedKeptNote = (journals: boolean) =>
  `imported/ holds files earlier releases left, which nothing reads, and is kept by the file imported/${KEEP}: remove that file to let it go 7 days later${journals ? '. Its folder imported/engine/, the runtime’s old journals, is kept too and can hold old secret values' : ''}`;

/**
 * What is said of the copy of the runtime's old journals the upgrade could not move to `imported/`.
 * @param at Where it is.
 */
export const importedJournalsNote = (at: string) =>
  `${at} holds the runtime’s old journals, which nothing reads and which can hold old secret values. Nemia could not move them to imported/ and does not remove them: remove them by hand (rm -r '${at}')`;

/** What is said of the folder before a sweep has said when it goes. */
export const IMPORTED_FOUND_NOTE = `imported/ holds files earlier releases left, which nothing reads: the feed says within minutes when it is removed, at least 7 days ahead. To keep it, make an empty file named ${KEEP} in it`;

/** The name of the mark, among the `conversions`, of the old files of the daemon's own state the upgrade left where they are. */
export const STATE_LEFT = 'state';

/** An old file of the daemon's own state the upgrade left where it is, by its path from the store's root, and why. */
export type StateFileLeft = { readonly at: string; readonly why: string };

/**
 * What the feed says of the old files the upgrade left where they are.
 * @param files The files, each with why it was left.
 */
export const stateLeftNote = (files: readonly StateFileLeft[]) =>
  `the upgrade left ${files.length === 1 ? 'an old file' : `${files.length} old files`} of the daemon's state in the store's folder: ${files.map(({ at, why }) => `${at} (${why})`).join('; ')}. What read of them is in the database, nothing reads the files any more, and Nemia does not remove them: remove each once you have taken what you want from it.`;

/**
 * What the feed says once the folder is removed.
 * @param bytes What it took, in bytes, as it was said.
 */
export const importedGoneNote = (bytes: number) => `imported/, ${bytesWords(bytes)}: the files earlier releases left`;
