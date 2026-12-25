/**
 * Which file is the before of a picture a closeout named: pure, its laws in `contracts/file-before.contract.ts`. `beforeBy` says by what
 * one file has a before, `beforesTaken` which of the befores claimed in one closeout make pairs, and `beforeNameOf` which name an
 * `x-after` goes with. The facts are read by `file-before.store.ts`.
 */
import type { BeforeByOf, BeforeClaim, BeforesTakenOf } from '../../contracts/file-before.contract.ts';

/**
 * By what a named file has a before: what its step said, else its own path at the base where the two differ, else its name.
 * @param file The file as its before is looked for: whether it is a picture the run has, and how each of the three ways stands.
 */
export const beforeBy: BeforeByOf = (file) => {
  if (!file.picture || file.said === 'unread') return 'none';
  if (file.said === 'read') return 'said';
  if (file.atBase === 'differs') return 'base';
  return file.named ? 'name' : 'none';
};

/** Whether a claim is of a closeout's file as its own before. */
const isOwn = (c: BeforeClaim) => c.from === 'closeout' && c.before === c.after;

/** Whether two claims cannot both be pairs: one after, one before, or a file that would be a before and an after. */
const clash = (a: BeforeClaim, b: BeforeClaim) =>
  a.after === b.after ||
  (a.before === b.before && a.from === b.from) ||
  (a.from === 'closeout' && a.before === b.after) ||
  (b.from === 'closeout' && b.before === a.after);

/**
 * The claims that make pairs: each that is of no file as its own before and stands beside every one claimed before it, kept or not.
 * @param claims Every before claimed in one closeout, in the rule's order: those a step said, then those at the base, then those by name.
 */
export const beforesTaken: BeforesTakenOf = (claims) =>
  claims.filter((c, i) => !isOwn(c) && !claims.some((d, j) => j < i && !isOwn(d) && clash(d, c)));

/**
 * The name an `x-after` picture's before has, `x-before` in the same folder with the same extension; undefined for any other name.
 * @param name The picture's path from its step's folder.
 */
export const beforeNameOf = (name: string) => {
  const [, stem, extension] = /^(.*)-after(\.[^./]+)$/.exec(name) ?? [];
  return stem === undefined || extension === undefined ? undefined : `${stem}-before${extension}`;
};
