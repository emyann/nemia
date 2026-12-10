/**
 * Who the users are (`usersOf`), as Kubernetes has them: no record of a user is kept. A user is a name a standing token signs in or a
 * binding names; each is listed once, with its standing tokens and the roles bound to it, one for each binding that names it. Its laws are
 * `contracts/users.contract.ts`'s. Pure.
 */
import type { UserBound, UserFolded, UserTokenHeld, UsersOf } from '../../contracts/users.contract.ts';

/**
 * The user `name`: the tokens that sign it in and the roles of the bindings that name it.
 * @param name The user's name.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 */
const userNamed = (name: string, tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => {
  const held: UserTokenHeld[] = [];
  for (const token of tokens) if (token.user === name) held.push(token);
  const roles: UserFolded['roles'][number][] = [];
  for (const binding of bound) if (binding.users.includes(name)) roles.push(binding.role);
  return { name, tokens: held, roles } satisfies UserFolded;
};

/**
 * The users the standing tokens and the bindings name, each once, in the order first met, with the tokens that sign it in and the roles
 * bound to it.
 * @param tokens The standing tokens kept.
 * @param bound The roles bound, each with the users it names.
 */
export const usersOf: UsersOf = (tokens, bound) => {
  const names: string[] = [];
  for (const token of tokens) if (!names.includes(token.user)) names.push(token.user);
  for (const binding of bound) for (const name of binding.users) if (!names.includes(name)) names.push(name);
  const users: UserFolded[] = [];
  for (const name of names) users.push(userNamed(name, tokens, bound));
  return users;
};
