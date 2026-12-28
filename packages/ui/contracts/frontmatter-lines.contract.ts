/**
 * How many of a file's first lines are its frontmatter (`frontmatterLines`, src/facts/fileLines.ts), both `---` fences counted, so the file
 * reader's Source mutes exactly those: none where the first line is no fence or no fence closes it, else up to the first fence after the
 * opening one. The lines are the file's text split on its line breaks, one a line, with no break left in any.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The line that opens and closes a frontmatter. */
const FENCE = '---';

/** Whether the file's first line opens a frontmatter. */
const opens = (lines: readonly string[]) => lines.at(0) === FENCE;

/** Whether a fence follows the first line anywhere. */
const closes = (lines: readonly string[]) => lines.some((line, i) => i > 0 && line === FENCE);

const frontmatterLinesSpec = spec<(lines: readonly string[]) => number>({
  ensures: {
    withinTheFile: {
      description: 'The frontmatter is none, or some of the lines the file has',
      condition: ({ input: [lines], output }) => Number.isInteger(output) && output >= 0 && output <= lines.length,
    },
    noneUnopened: {
      description: 'A file whose first line is no fence has no frontmatter',
      condition: ({ input: [lines], output }) => opens(lines) || output === 0,
    },
    noneUnclosed: {
      description: 'A file opened by a fence that no later fence closes has no frontmatter',
      condition: ({ input: [lines], output }) => !opens(lines) || closes(lines) || output === 0,
    },
    endsOnAFence: {
      description: 'A file opened and closed by fences has a frontmatter of both fences and what is between, ending on a fence',
      condition: ({ input: [lines], output }) => !opens(lines) || !closes(lines) || (output >= 2 && lines.at(output - 1) === FENCE),
    },
    theFirstClosing: {
      description: 'The frontmatter ends on the first fence after the opening one: none stands between them',
      condition: ({ input: [lines], output }) => lines.every((line, i) => i === 0 || i >= output - 1 || line !== FENCE),
    },
  },
});

/** `frontmatterLines`'s type, which src/facts/fileLines.ts takes. */
export type FrontmatterLines = Implementation<typeof frontmatterLinesSpec>;
