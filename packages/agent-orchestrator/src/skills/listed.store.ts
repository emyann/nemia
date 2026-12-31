/**
 * The skills a harness lists of a folder a session starts in or beside: a workspace, a volume, or a run's home, which the layer hands it
 * (`store-files/frozen-files.store.ts`). At the bottom of the store's tree.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ADDED_FOLDER_READS } from 'agent-runtime/vocabulary';

/**
 * The names of the skills a harness lists of a folder, each folder of its skills folder (`ADDED_FOLDER_READS`' `skills`) that holds a
 * `SKILL.md`, sorted, once each; none where it has none or cannot be read.
 * @param folder The folder.
 */
export const projectSkillsIn = (folder: string) => [...projectSkillFilesIn(folder).keys()].sort();

/**
 * Each skill a harness lists of a folder, by name, to its `SKILL.md`: each folder of a harness's skills folder (`ADDED_FOLDER_READS`'
 * `skills`) that holds one, the first harness holding a name winning; none where it has none or cannot be read.
 * @param folder The folder.
 */
export const projectSkillFilesIn = (folder: string) => {
  const files = new Map<string, string>();
  for (const reads of Object.values(ADDED_FOLDER_READS)) {
    const dir = path.join(folder, ...reads.skills);
    try {
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name, 'SKILL.md');
        if (!files.has(name) && fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true) files.set(name, file);
      }
    } catch {
      continue;
    }
  }
  return files;
};
