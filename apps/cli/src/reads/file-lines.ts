/**
 * The files a closeout handed on as lines, which `nemia step` and `nemia decide` print alike: each path, with what became of a file whose
 * bytes are gone, then beneath it the sentence its step said and its before.
 */
import type { DecisionFile, StepCloseout } from 'objects';

/** A file a closeout named, as either read gives it. */
type Named = DecisionFile | StepCloseout['artifacts'][number];

/** What became of a file whose bytes are gone, after its path; nothing for any other. */
const goneOf = (file: Named) => ('state' in file && file.state !== undefined && file.state !== 'kept' ? ` (${file.state})` : '');

/**
 * Where a file's before is, in words after its path: nothing more for a file the closeout named too. A path alone made no pair, whether it
 * could not be read or another file has it.
 */
const whereOf = (before: NonNullable<DecisionFile['before']>) => {
  if (!('from' in before)) return ' (not paired)';
  return before.from === 'base' ? " at the run's base" : '';
};

/**
 * A before the closeout named too is printed under its after, by the path its step named it by, with its own sentence and the before its
 * step wrote of it, which made no pair.
 */
function beforeLines(file: Named, files: readonly Named[]) {
  const { before } = file;
  if (before === undefined) return [];
  const named = files.find((f) => f.beforeOf !== undefined && f.beforeOf === file.relativePath);
  return [
    `  before: ${named?.path ?? before.path}${named === undefined ? '' : goneOf(named)}${whereOf(before)}`,
    ...(named?.says === undefined ? [] : [`    ${named.says}`]),
    ...(named?.before === undefined ? [] : [`    before: ${named.before.path}${whereOf(named.before)}`]),
  ];
}

/**
 * The lines of `files`, in their order: a file's path and its state where it is gone, its sentence and its before two spaces under it. A file that is another's before
 * (`beforeOf`) is printed there and not again.
 * @param files The files a closeout named, as the api serves them.
 */
export const fileLines = (files: readonly Named[]) =>
  files
    .filter((file) => file.beforeOf === undefined)
    .flatMap((file) => [
      `${file.path}${goneOf(file)}`,
      ...(file.says === undefined ? [] : [`  ${file.says}`]),
      ...beforeLines(file, files),
    ]);
