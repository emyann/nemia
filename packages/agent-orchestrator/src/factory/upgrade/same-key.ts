/**
 * Whether two versions of a top-level frontmatter key say the same (`sameKey`, `contracts/same-key.contract.ts`), and a version read for it
 * (`keyVersion`): what an upgrade's merge compares a key by (`merge.ts`), so that quotes alone are no change. Pure.
 */
import { commentsPlaced, frontmatterValues, readFrontmatter } from '../../frontmatter/frontmatter.ts';
import type { KeyVersion, SameKey } from '../../../contracts/same-key.contract.ts';

/** A value as one string, a map's keys in the same order whatever order they were written in. */
const written = (value: unknown) =>
  JSON.stringify(value, (_key, held: unknown) =>
    typeof held === 'object' && held !== null && !Array.isArray(held)
      ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)))
      : held,
  );

/**
 * A version of a key read both ways, with its comments; not read where either reader refuses it.
 * @param path The file it is in, as the reader names it.
 * @param text The key's lines as the file writes them, or undefined where the file has no such key.
 */
export function keyVersion(path: string, text: string | undefined) {
  if (text === undefined) return undefined;
  try {
    const words = readFrontmatter(path, text).entries.map(({ key, value }) => [key, value]);
    const read = { values: written(frontmatterValues(text)), words: written(words), comments: written(commentsPlaced(text)) };
    return { text, read } satisfies KeyVersion;
  } catch {
    return { text, read: undefined } satisfies KeyVersion;
  }
}

/**
 * Whether two versions of a key say the same: one text, or two that parse to the same values, words and comments.
 * @param a One version, or undefined where its side has no such key.
 * @param b The other, or undefined where its side has no such key.
 */
export const sameKey: SameKey = (a, b) => {
  if (a === undefined || b === undefined) return a === undefined && b === undefined;
  if (a.text === b.text) return true;
  if (a.read === undefined || b.read === undefined) return false;
  return a.read.values === b.read.values && a.read.words === b.read.words && a.read.comments === b.read.comments;
};
