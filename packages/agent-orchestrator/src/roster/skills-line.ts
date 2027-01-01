/** The `skills:` line of an agent's or a step's file, read as the list it writes. Pure. */
import { frontmatterKey } from '../former/former.ts';

/**
 * The skills the `skills:` line of the file `text` lists, as written, in its order; none where it has no such line.
 * @param text The text of an agent's or a step's file.
 */
export const skillsLineOf = (text: string) =>
  (frontmatterKey(text, 'skills') ?? '')
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
