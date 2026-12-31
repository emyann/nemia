/**
 * Where a run on a repository looks for its steps' agents and skills, beside its folder's own, and the workflow folders a place holds: a
 * store file, since it names the store and lists a folder.
 */
import path from 'node:path';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { AGENTS_FOLDER, CARRIED_FOLDER, SKILLS_FOLDER } from '../step/step.ts';
import type { LibraryAdded, PlacedVolume } from '../skills/read.store.ts';

/**
 * Where a run on `repo` looks for its steps' agents and skills beside its folder's own (`lookupRoots`): the repository, then the store at
 * `home`, whose library is read for the names the run's factory has added.
 * @param home The store's root folder.
 * @param repo The repository the run is on, or undefined for a run on none.
 * @param added The names the run's factory has added from the library (`addedOf`); undefined reads the library whole.
 * @param volumes The factory's volumes (`placedVolumes`), whose skills are looked for too; undefined for a factory with none or no factory.
 */
export const placesOf = (home: string, repo: string | undefined, added?: LibraryAdded, volumes?: readonly PlacedVolume[]) => ({
  ...(repo ? { repo } : {}),
  home,
  ...(added !== undefined && { added }),
  ...(volumes?.length ? { volumes } : {}),
});

/**
 * The folders directly in `dir`, sorted, a link to one included. None when `dir` is not there. A hidden folder is not a
 * workflow — `.git`, where a person keeps their workflows in git, or an editor's `.vscode` — so it is not listed, and no start
 * can name it; nor is `agents/`, whose files are the agents the workflows beside it name, nor `skills/`, the skills those agents give.
 * @param dir The folder to list.
 */
export function foldersIn(dir: string) {
  let names: string[];
  try {
    names = fileReads.readdirSync(dir);
  } catch (err) {
    if (['ENOENT', 'ENOTDIR'].includes((err as NodeJS.ErrnoException).code ?? '')) return [];
    throw new Error(
      `${dir} could not be listed (${err instanceof Error ? err.message : String(err)}), so no workflow in it is shown. Check its permissions.`,
      {
        cause: err,
      },
    );
  }
  return names
    .filter((name) => {
      if (name.startsWith('.') || name === AGENTS_FOLDER || name === SKILLS_FOLDER || name === CARRIED_FOLDER) return false;
      try {
        return fileReads.statSync(path.join(dir, name)).isDirectory();
      } catch {
        return false;
      }
    })
    .sort();
}
