/**
 * A standing token in the board's words, as the Tokens page lists it (`TokenTable`): the roles bound to its user. Pure.
 */
import type { Token } from 'objects';
import type { TokenColumnsOf } from '../../contracts/token-columns.contract.ts';

/**
 * The roles bound to a token's user, in the board's words: their names (with the factory of a Role in one), or `none` where nothing
 * binds the user.
 * @param token The token: the roles bound to its user.
 */
export const rolesWord = (token: Pick<Token, 'userRoles'>) =>
  token.userRoles.length === 0
    ? 'none'
    : token.userRoles.map((role) => (role.namespace === undefined ? role.name : `${role.name} in ${role.namespace}`)).join(', ');

/**
 * Which columns the Tokens table draws in a frame `width` pixels wide: the name and Expires always, then the user, the roles and when
 * it was minted, each only where the frame holds it whole beside the columns before it (448, 592 and 744 pixels); a frame not drawn
 * yet (0) draws every column. Proved by `contracts/token-columns.contract.ts`.
 * @param width The table frame's width in CSS pixels, 0 while it is unread.
 */
export const tokenColumnsOf: TokenColumnsOf = (width) => ({
  user: width === 0 || width >= 448,
  roles: width === 0 || width >= 592,
  minted: width === 0 || width >= 744,
});
