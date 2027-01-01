/**
 * A factory's home read off its tree for who owns each of its files (`home.ts`), and one file of it removed: a link or any
 * other entry is a file here, since what nobody owns may be anything. The Factory's revision carries the text of those
 * (`unownedHomeTexts`), so a proposal that removes one is stale once it changed.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { textIn } from '../../folder/folder.ts';
import { HOME_FOLDER } from '../../step/step.ts';
import { unownedAmong } from './home.ts';

/** Every entry of `dir` that is no folder, at any depth, by its path from it; none where it is not there. */
function entriesUnder(dir: string, rel = '') {
  const files: string[] = [];
  if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() !== true) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = rel === '' ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) files.push(...entriesUnder(path.join(dir, entry.name), at));
    else files.push(at);
  }
  return files.sort();
}

/**
 * Every file of the home of a factory's tree, by its path in the home; undefined where the tree holds no home.
 * @param tree The factory's tree, or undefined for a factory made by hand.
 */
export const homeFileNames = (tree: string | undefined) => {
  const dir = tree === undefined ? undefined : path.join(tree, HOME_FOLDER);
  return dir !== undefined && fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() === true ? entriesUnder(dir) : undefined;
};

/**
 * The files of a factory's home nobody owns; undefined where its tree holds no home.
 * @param tree The factory's tree, or undefined for a factory made by hand.
 */
export const unownedHomeFiles = (tree: string | undefined) => {
  const files = homeFileNames(tree);
  return files === undefined ? undefined : unownedAmong(files);
};

/** The bytes of the entry `at`: a file's own, and for a link where it points, since it is the link a removal takes. */
const bytesOf = (at: string) => {
  const stat = fs.lstatSync(at);
  if (stat.isSymbolicLink()) return Buffer.from(fs.readlinkSync(at));
  return stat.isFile() ? fs.readFileSync(at) : Buffer.from('');
};

/** A file that is not text, said by what it is: its size and its digest. */
const bytesSaid = (bytes: Buffer) => `(not text: ${bytes.length} bytes, sha256 ${createHash('sha256').update(bytes).digest('hex')})\n`;

/**
 * The text of each file of a home nobody owns, by its path in the home: a file that is not text as a line with its size and its digest,
 * and a link as where it points.
 * @param tree The factory's tree, or undefined for a factory made by hand.
 */
export const unownedHomeTexts = (tree: string | undefined) => {
  const unowned = unownedHomeFiles(tree);
  if (tree === undefined || unowned === undefined) return {};
  return Object.fromEntries(
    unowned.map((file) => {
      const at = path.join(tree, HOME_FOLDER, file);
      const bytes = bytesOf(at);
      if (fs.lstatSync(at).isSymbolicLink()) return [file, `(a link to ${bytes.toString('utf8')})\n`];
      return [file, textIn(bytes) ?? bytesSaid(bytes)];
    }),
  );
};

/**
 * Removes the file `file` of a factory's home, a link itself and never what it points at, and each folder it empties, up to the home.
 * Answers whether it was there.
 * @param tree The factory's tree.
 * @param file The file's path in the home, one `homeFileNames` names.
 */
export function homeFileRemoved(tree: string, file: string) {
  if (homeFileNames(tree)?.includes(file) !== true) return false;
  const home = path.join(tree, HOME_FOLDER);
  fs.rmSync(path.join(home, file));
  for (let dir = path.dirname(path.join(home, file)); dir !== home && fs.readdirSync(dir).length === 0; dir = path.dirname(dir))
    fs.rmdirSync(dir);
  return true;
}
