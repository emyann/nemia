/**
 * The edits an add-on makes to a step's file: a key read, set or added to, and a section put after its instructions, each other key, its
 * comments and the words as written. Pure, on the file's text.
 */
import { readFrontmatter, withKey, type FrontmatterValue } from '../frontmatter/frontmatter.ts';
import { FRONTMATTER } from '../step/step.ts';

/**
 * The keys of the step file `text`, each by its name as written.
 * @param file The file's name, as a refusal names it.
 * @param text The file's text.
 */
export function keysIn(file: string, text: string) {
  const block = FRONTMATTER.exec(text)?.[1] ?? '';
  return new Map(readFrontmatter(file, block).entries.map(({ key, value }) => [key, value]));
}

/**
 * The names a list key holds: its items, or the words of its comma string. A string with an expression in it is one item, since a comma
 * in it may be the expression's own.
 * @param value The key's value as read, undefined where the file does not write it.
 */
export function namesIn(value: FrontmatterValue | undefined) {
  if (value === undefined) return [];
  if (typeof value !== 'string') return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
  if (value.includes('${{')) return [value];
  return value
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
}

/**
 * The step file `text` with `key` set to `value`, or taken out where `value` is undefined.
 * @param file The file's name, as a refusal names it.
 * @param text The file's text.
 * @param key The key set.
 * @param value The value it is set to, or undefined to take it out.
 */
export function withStepKey(file: string, text: string, key: string, value: FrontmatterValue | undefined) {
  const read = FRONTMATTER.exec(text);
  const body = read ? text.slice(read[0].length) : text;
  return `---\n${withKey(file, read?.[1] ?? '', key, value)}---\n${body}`;
}

/**
 * The value of a list key with `added` after what it holds: a string with an expression in it stays one, the names after it.
 * @param value The key's value as read, undefined where the file does not write it.
 * @param added The names added.
 */
export const withNames = (value: FrontmatterValue | undefined, added: readonly string[]) =>
  (typeof value === 'string' && value.includes('${{')
    ? [value, ...added].join(', ')
    : [...namesIn(value), ...added]) satisfies FrontmatterValue;

/**
 * The step file `text` with `section` after its instructions, a blank line between them.
 * @param text The file's text.
 * @param section The words put after the instructions.
 */
export const withSection = (text: string, section: string) => `${text.trimEnd()}\n\n${section.trim()}\n`;
