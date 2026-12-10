/**
 * Who the users are (`usersOf`), as Kubernetes has them: no record of a user is kept. A user is a name a standing token signs in or a
 * binding names; each is listed once, with its standing tokens and the roles bound to it, one for each binding that names it. Its laws are
 * `contracts/users.contract.ts`'s, proved through the functions it is built from, each with a contract of its own. Pure.
 */
import type {
  Appended,
  Dedupe,
  DistinctNames,
  NamesNamed,
  NamesOfBound,
  RolesOfUser,
  TokensOfUser,
  UniqueNames,
  UserFolded,
  UsersGranted,
  UsersNamed,
  UsersOf,
} from '../../contracts/users.contract.ts';

/**
 * The names given, each once, in the order first met.
 * @param names The names, with repeats.
 * @public
 */
export const dedupe: Dedupe = (names) => {
  const unique: string[] = [];
  for (const name of names) if (!unique.includes(name)) unique.push(name);
  return unique;
};

/**
 * The names given, each once, in the order first met, and no other: the names `dedupe` lists that are among those given, which is each.
 * @param names The names, with repeats.
 * @public
 */
export const uniqueNames: UniqueNames = (names) => dedupe(names).filter((name) => names.includes(name));

/**
 * The standing tokens that sign in the user `name`.
 * @param name The user's name.
 * @param tokens The standing tokens kept.
 * @public
 */
export const tokensOfUser: TokensOfUser = (name, tokens) => tokens.filter((token) => token.user === name);

/**
 * The roles bound to the user `name`, one for each binding that names it.
 * @param name The user's name.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const rolesOfUser: RolesOfUser = (name, bound) =>
  bound.filter((binding) => binding.users.includes(name)).map((binding) => binding.role);

/**
 * The names, then the names to add after them.
 * @param names The names listed.
 * @param more The names to add.
 * @public
 */
export const appended: Appended = (names, more) => [...names, ...more];

/**
 * The users the bindings name, with repeats.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const namesOfBound: NamesOfBound = (bound) => {
  let names: readonly string[] = [];
  for (const binding of bound) names = appended(names, binding.users);
  return names;
};

/**
 * The names the standing tokens sign in and the bindings name, with repeats.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const namesNamed: NamesNamed = (tokens, bound) => [...tokens.map((token) => token.user), ...namesOfBound(bound)];

/**
 * A user for each name, with the standing tokens that sign it in and the roles bound to it.
 * @param names The names.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const usersNamed: UsersNamed = (names, tokens, bound) =>
  names.map((name) => ({ name, tokens: tokensOfUser(name, tokens), roles: rolesOfUser(name, bound) }) satisfies UserFolded);

/**
 * The users the standing tokens and the bindings name, each once, in the order first met.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const distinctNames: DistinctNames = (tokens, bound) => uniqueNames(namesNamed(tokens, bound));

/**
 * A user for each name, as `usersNamed` lists them.
 * @param names The names.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 * @public
 */
export const usersGranted: UsersGranted = (names, tokens, bound) => usersNamed(names, tokens, bound);

/**
 * The users the standing tokens and the bindings name, each once, in the order first met, with the tokens that sign it in and the roles
 * bound to it.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 */
export const usersOf: UsersOf = (tokens, bound) => usersGranted(distinctNames(tokens, bound), tokens, bound);
