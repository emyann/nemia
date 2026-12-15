/**
 * A file's text as the file reader's Source draws it: its lines, and how many of them are its frontmatter (`frontmatterLines`, proved by
 * `contracts/frontmatter-lines.contract.ts`). Pure.
 */
import type { FrontmatterLines } from '../../contracts/frontmatter-lines.contract.ts';

/**
 * A text split on its line breaks, one a line, with no empty line after a final break: `a\nb\n` is two lines, and an empty text none.
 * @param text The file's text, as written.
 */
export const fileLines = (text: string) => {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
};

/**
 * How many of the first lines are frontmatter: both `---` fences and what is between them, none where the first line is no fence or no
 * fence closes it.
 * @public tsverify proves it through this export.
 * @param lines The file's lines.
 */
export const frontmatterLines: FrontmatterLines = (lines) => {
  if (lines.at(0) !== '---') return 0;
  const closing = lines.findIndex((line, i) => i > 0 && line === '---');
  return closing === -1 ? 0 : closing + 1;
};
