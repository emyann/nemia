/**
 * How a refusal of a view says the names it is about (`quoted`, `namesSaid`): a view read from disk may hold thousands, each as long as
 * its file, so a refusal says the first few of a list (`fewOf`, proved by `contracts/view-few.contract.ts`) and the start of a long name.
 * Pure.
 */
import type { FewOf } from '../../contracts/view-few.contract.ts';

/** The most names of a list a refusal says. */
const FEW = 5;

/** The most characters of a name a refusal says. */
const NAME_MOST = 80;

/**
 * The first few of `names`, and how many more there are.
 * @param names The names, in the order they are said.
 */
export const fewOf: FewOf = (names) => ({
  said: names.slice(0, FEW),
  more: names.length > FEW ? names.length - FEW : 0,
});

/**
 * `name` in backquotes, its start alone where it is long.
 * @param name A name an author wrote: a node's key, a prop, a path, a part or a field.
 */
export const quoted = (name: string) => `\`${name.length > NAME_MOST ? `${name.slice(0, NAME_MOST)}…` : name}\``;

/**
 * `names` in words: the first few, each `quoted`, and how many more there are.
 * @param names The names, in the order they are said.
 */
export const namesSaid = (names: readonly string[]) => {
  const { said, more } = fewOf(names);
  return `${said.map(quoted).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};
