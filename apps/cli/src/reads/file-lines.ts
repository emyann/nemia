/**
 * The files a closeout handed on as lines, which `nemia step` and `nemia decide` print alike: each path, then beneath it the sentence its
 * step said and its before.
 */
import type { DecisionFile } from 'objects';

/** Where a file's before is, in words after its path: nothing more for a file the closeout named too. */
const whereOf = (before: NonNullable<DecisionFile['before']>) => {
  if (!('from' in before)) return ' (not found)';
  return before.from === 'base' ? " at the run's base" : '';
};

/** A before the closeout named too is printed under its after, by the path its step named it by and with its own sentence. */
function beforeLines(file: DecisionFile, files: readonly DecisionFile[]) {
  const { before } = file;
  if (before === undefined) return [];
  const named = files.find((f) => f.beforeOf !== undefined && f.beforeOf === file.relativePath);
  return [`  before: ${named?.path ?? before.path}${whereOf(before)}`, ...(named?.says === undefined ? [] : [`    ${named.says}`])];
}

/**
 * The lines of `files`, in their order: a file's path, its sentence and its before two spaces under it. A file that is another's before
 * (`beforeOf`) is printed there and not again.
 * @param files The files a closeout named, as the api serves them.
 */
export const fileLines = (files: readonly DecisionFile[]) =>
  files
    .filter((file) => file.beforeOf === undefined)
    .flatMap((file) => [file.path, ...(file.says === undefined ? [] : [`  ${file.says}`]), ...beforeLines(file, files)]);
