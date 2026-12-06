/**
 * A standing token in the board's words, as the Tokens page lists it (`TokenTable`): the roles bound to its user. Pure.
 */
import type { Token } from 'objects';

/**
 * The roles bound to a token's user, in the board's words: their names (with the factory of a Role in one), or `none` where nothing
 * binds the user.
 * @param token The token: the roles bound to its user.
 */
export const rolesWord = (token: Pick<Token, 'userRoles'>) =>
  token.userRoles.length === 0
    ? 'none'
    : token.userRoles.map((role) => (role.namespace === undefined ? role.name : `${role.name} in ${role.namespace}`)).join(', ');
