/**
 * The digest of a factory's carried files, which says whether two factories run the same shared program: the workflow digest's
 * (`frozen/files.store.ts`), read again only where a file's place, size, times or mode moved.
 */
import fs from 'node:fs';
import path from 'node:path';
import { workflowFilesDigest, workflowFilesOf } from '../frozen/files.store.ts';

/** The last digest read of each folder, with what its files looked like then. */
const read = new Map<string, { readonly look: string; readonly digest: string }>();

/** What the entries of `dir` look like without opening one. */
const lookOf = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .sort()
    .map((name) => {
      const { ino, mode, size, mtimeMs, ctimeMs } = fs.lstatSync(path.join(dir, name));
      return [name, ino, mode, size, mtimeMs, ctimeMs].join(' ');
    })
    .join('\n');

/**
 * The files of a carried folder, none where it is absent. Refused (`Invalid`) where it holds a symbolic link, as a run's are.
 * @param dir The carried folder.
 */
export const carriedFilesOf = (dir: string) => (fs.existsSync(dir) ? workflowFilesOf(dir) : []);

/**
 * The digest of a carried folder's files, of no file where it is absent. Refused (`Invalid`) where it holds a symbolic link.
 * @param dir The carried folder.
 */
export const carriedDigest = (dir: string) => {
  if (!fs.existsSync(dir)) return workflowFilesDigest([]);
  const look = lookOf(dir);
  const last = read.get(dir);
  if (last?.look === look) return last.digest;
  const digest = workflowFilesDigest(workflowFilesOf(dir));
  read.set(dir, { look, digest });
  return digest;
};
