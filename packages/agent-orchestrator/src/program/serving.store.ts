/**
 * The folder a shared program's task has while it runs (`<home>/programs/<task>`), which its process is handed as `RUNTIME_DIRECTORY`,
 * systemd's name for a service's: a copy of the carried files it runs from, so no factory's upgrade changes them under it;
 * `factories.json`, the factories it is to serve, which the controller writes; and `serving.json`, those it works for, which it writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Schema } from 'effect';
import { ProgramServing, type ProgramFactories } from 'objects';
import { workflowFilesDigest } from '../frozen/files.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { carriedFilesOf } from './carried.store.ts';

/** The variable a shared program reads its folder's path from. */
export const RUNTIME_DIRECTORY = 'RUNTIME_DIRECTORY';

/** The folder that holds every shared task's. */
const sharedRoot = (home: string) => path.join(home, 'programs');

/**
 * The folder of a shared program's task.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const sharedDir = (home: string, task: string) => path.join(sharedRoot(home), task);

/**
 * The copy of the carried files a shared program's task runs from.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const sharedCarried = (home: string, task: string) => path.join(sharedDir(home, task), 'carried');

/**
 * Puts the task's copy of its carried files in place where it has none, no file of it writable, and answers whether it is there: not where
 * the files read are no longer those of `digest`, which the next beat reads again.
 * @param home The store's root folder.
 * @param task The task's id.
 * @param carried The carried folder of a factory it serves, and the digest it was declared under.
 */
export const carriedPut = (home: string, task: string, carried: { readonly dir: string; readonly digest: string }) => {
  const to = sharedCarried(home, task);
  if (fs.existsSync(to)) return true;
  const files = carriedFilesOf(carried.dir);
  if (workflowFilesDigest(files) !== carried.digest) return false;
  const hidden = path.join(sharedDir(home, task), `.carried.${process.pid}.${randomBytes(4).toString('hex')}`);
  try {
    fs.mkdirSync(hidden, { recursive: true, mode: 0o700 });
    for (const file of files) {
      const at = path.join(hidden, file.path);
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, file.bytes);
      fs.chmodSync(at, file.mode & 0o555);
    }
    fs.renameSync(hidden, to);
  } finally {
    fs.rmSync(hidden, { recursive: true, force: true });
  }
  return true;
};

/**
 * Tells a shared program which factories to serve, where that is not what its file says already.
 * @param home The store's root folder.
 * @param task The task's id.
 * @param told The factories, each with its state folder, and the telling's number.
 */
export const factoriesTold = (home: string, task: string, told: ProgramFactories) => {
  const file = path.join(sharedDir(home, task), 'factories.json');
  const text = `${JSON.stringify(told, null, 2)}\n`;
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) writeWhole(file, text);
};

/** The file a shared program says which factories it works for in. */
const servingFile = (home: string, task: string) => path.join(sharedDir(home, task), 'serving.json');

/**
 * What a shared program says it works for, null where it said nothing that reads.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const servingSaid = (home: string, task: string) => {
  try {
    return Schema.decodeUnknownSync(Schema.fromJsonString(ProgramServing))(fs.readFileSync(servingFile(home, task), 'utf8'));
  } catch {
    return null;
  }
};

/**
 * Forgets what a process that ended said it works for, before the task is filed again: its word answers no later telling.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const servingForgotten = (home: string, task: string) => {
  fs.rmSync(servingFile(home, task), { force: true });
};

/**
 * The tasks that have a folder, whether or not one is kept.
 * @param home The store's root folder.
 */
export const sharedHeld = (home: string) => (fs.existsSync(sharedRoot(home)) ? fs.readdirSync(sharedRoot(home)) : []);

/**
 * Removes the folder of a task that is over.
 * @param home The store's root folder.
 * @param task The task's id.
 */
export const sharedRemoved = (home: string, task: string) => {
  fs.rmSync(sharedDir(home, task), { recursive: true, force: true });
};
