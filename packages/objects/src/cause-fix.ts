/**
 * What a cause's `fix` and `hint` mean to a client: the word of the file a fix takes the place of (`wordAt`), and the one line a
 * terminal or a coding agent reads them on (`suggestionLine`). Pure.
 */
import type { StatusCause } from './api-errors.ts';

/** What ends a word of a step's frontmatter: a space, or a character YAML writes a map or a list with. */
const WORD = /^[^\s:,[\]{}]+/;

/**
 * The word a cause's `column` starts on its line, which its `fix` takes the place of: up to the next space, colon, comma or bracket.
 * Empty where none starts there.
 * @param line The text of the line.
 * @param column Where the word starts on it, counted from 1.
 */
export const wordAt = (line: string, column: number) => WORD.exec(line.slice(column - 1))?.[0] ?? '';

/**
 * What a cause suggests, on one line: the place and the word to write there, or its hint, after its place where it has one. Undefined for
 * a cause that suggests nothing.
 * @param cause The cause, as the api answers it.
 */
export const suggestionLine = (cause: Pick<StatusCause, 'line' | 'column' | 'fix' | 'hint'>) => {
  const said = cause.fix === undefined ? cause.hint : `write \`${cause.fix}\``;
  if (said === undefined) return undefined;
  const at = [cause.line === undefined ? [] : [`line ${cause.line}`], cause.column === undefined ? [] : [`column ${cause.column}`]].flat();
  return at.length === 0 ? said : `${at.join(', ')}: ${said}`;
};
