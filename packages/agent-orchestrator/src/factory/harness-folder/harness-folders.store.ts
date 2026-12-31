/**
 * The harness folders of this store's factories, by the names on the disk (`harnessFoldersAt`). A store: it lists folders and reads no
 * record, so the folder a deleted factory left is one of them. The layout is `harness-folder.ts`'s.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FACTORIES_FOLDER, harnessFolderOf } from './harness-folder.ts';

/**
 * The harness folders of `harness` that are there, one for each named factory that has one, with the name of the factory's folder. Throws
 * what the filesystem said where one does not read, so a folder that is not answered is not there.
 * @param home The store's root.
 * @param harness The harness's name.
 */
export const harnessFoldersAt = (home: string, harness: string) => {
  const factories = path.join(home, FACTORIES_FOLDER);
  if (fs.statSync(factories, { throwIfNoEntry: false }) === undefined) return [];
  return fs
    .readdirSync(factories, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({ factory: entry.name, folder: harnessFolderOf(home, entry.name, harness) }))
    .filter(({ folder }) => fs.statSync(folder, { throwIfNoEntry: false }) !== undefined);
};
