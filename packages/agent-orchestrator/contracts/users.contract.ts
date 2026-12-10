/**
 * Who the users are (agent-orchestrator, src/token/user-list.ts, `usersOf`), as Kubernetes has them: no record of a user is kept, and a
 * user is a name that a standing token signs in or a binding names as a `User` subject. Each user is listed once, with the standing tokens
 * that sign it in and the roles the bindings that name it grant: the built-in `system:owner` among the bindings, so `owner` is always one.
 * Nothing is listed that no token and no binding names. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { UserRole } from 'objects';

/** A standing token as the users read it: its name, the user it signs in, when it was minted and expires, and whether it has. */
export type UserTokenHeld = {
  readonly name: string;
  readonly user: string;
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly expired: boolean;
};

/** A binding as the users read it: the role it grants (a ClusterRole, or a Role of its factory), and the users it names. */
export type UserBound = { readonly role: UserRole; readonly users: readonly string[] };

/** One user: its name, the standing tokens that sign it in, and the roles bound to it. */
export type UserFolded = { readonly name: string; readonly tokens: readonly UserTokenHeld[]; readonly roles: readonly UserRole[] };

/** Whether two roles are the same role: the same kind, name and factory. */
const sameRole = (a: UserRole, b: UserRole) => a.kind === b.kind && a.name === b.name && a.namespace === b.namespace;

/** Whether `token` is `held`: the same token, signing in the same user. */
const sameToken = (token: UserTokenHeld, held: UserTokenHeld) =>
  token.name === held.name && token.user === held.user && token.expired === held.expired;

const usersOfSpec = spec<(tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => readonly UserFolded[]>({
  ensures: {
    tokenHoldersAreUsers: {
      description: 'Every user a standing token signs in is listed, with that token among its own',
      condition: ({ input: [tokens], output }) =>
        tokens.every((t) => output.some((u) => u.name === t.user && u.tokens.some((k) => sameToken(k, t)))),
    },
    boundUsersAreUsers: {
      description: 'Every user a binding names is listed, with the role that binding grants among its roles',
      condition: ({ input: [, bound], output }) =>
        bound.every((b) => b.users.every((n) => output.some((u) => u.name === n && u.roles.some((r) => sameRole(r, b.role))))),
    },
    noUserFromNothing: {
      description: 'A user is listed only where a standing token signs it in or a binding names it: no record of users is kept',
      condition: ({ input: [tokens, bound], output }) =>
        output.every((u) => tokens.some((t) => t.user === u.name) || bound.some((b) => b.users.includes(u.name))),
    },
    eachUserOnce: {
      description: 'No two users listed share a name',
      condition: ({ output }) => output.every((u, i) => output.every((v, j) => i === j || u.name !== v.name)),
    },
    tokensAreTheUsers: {
      description: 'Every token listed under a user is a standing token that signs in that user',
      condition: ({ input: [tokens], output }) =>
        output.every((u) => u.tokens.every((k) => tokens.some((t) => sameToken(k, t) && t.user === u.name))),
    },
    rolesAreBound: {
      description: 'Every role listed under a user is granted by a binding that names that user',
      condition: ({ input: [, bound], output }) =>
        output.every((u) => u.roles.every((r) => bound.some((b) => b.users.includes(u.name) && sameRole(b.role, r)))),
    },
  },
});

/** `usersOf`'s type, which `src/token/user-list.ts` takes: the users, each with its standing tokens and the roles bound to it. */
export type UsersOf = Implementation<typeof usersOfSpec>;
