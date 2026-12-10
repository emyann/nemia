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
export const sameRole = (a: UserRole, b: UserRole) => a.kind === b.kind && a.name === b.name && a.namespace === b.namespace;

/** Whether `token` is `held`: the same token, signing in the same user. */
export const sameToken = (token: UserTokenHeld, held: UserTokenHeld) =>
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

const uniqueNamesSpec = spec<(names: readonly string[]) => readonly string[]>({
  ensures: {
    keepsEvery: {
      description: 'Every name given is listed',
      condition: ({ input: [names], output }) => names.every((n) => output.includes(n)),
    },
    addsNone: {
      description: 'Only a name given is listed',
      condition: ({ input: [names], output }) => output.every((n) => names.includes(n)),
    },
    eachOnce: {
      description: 'No name is listed twice',
      condition: ({ output }) => output.every((n, i) => output.every((m, j) => i === j || n !== m)),
    },
  },
});

/** `uniqueNames`'s type, which `src/token/user-list.ts` takes: the names given, each once. */
export type UniqueNames = Implementation<typeof uniqueNamesSpec>;

const tokensOfUserSpec = spec<(name: string, tokens: readonly UserTokenHeld[]) => readonly UserTokenHeld[]>({
  ensures: {
    onlyTheirs: {
      description: 'Every token listed is a standing token that signs in the user',
      condition: ({ input: [name, tokens], output }) => output.every((k) => tokens.some((t) => sameToken(k, t) && t.user === name)),
    },
    allTheirs: {
      description: 'Every standing token that signs in the user is listed',
      condition: ({ input: [name, tokens], output }) => tokens.every((t) => t.user !== name || output.some((k) => sameToken(k, t))),
    },
  },
});

/** `tokensOfUser`'s type, which `src/token/user-list.ts` takes: the standing tokens that sign in one user. */
export type TokensOfUser = Implementation<typeof tokensOfUserSpec>;

const rolesOfUserSpec = spec<(name: string, bound: readonly UserBound[]) => readonly UserRole[]>({
  ensures: {
    onlyBound: {
      description: 'Every role listed is granted by a binding that names the user',
      condition: ({ input: [name, bound], output }) =>
        output.every((r) => bound.some((b) => b.users.includes(name) && sameRole(b.role, r))),
    },
    allBound: {
      description: 'The role of every binding that names the user is listed',
      condition: ({ input: [name, bound], output }) =>
        bound.every((b) => !b.users.includes(name) || output.some((r) => sameRole(r, b.role))),
    },
  },
});

/** `rolesOfUser`'s type, which `src/token/user-list.ts` takes: the roles bound to one user. */
export type RolesOfUser = Implementation<typeof rolesOfUserSpec>;

const namesNamedSpec = spec<(tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => readonly string[]>({
  ensures: {
    tokenUsers: {
      description: 'The user of every standing token is among the names',
      condition: ({ input: [tokens], output }) => tokens.every((t) => output.includes(t.user)),
    },
    boundUsers: {
      description: 'Every user a binding names is among the names',
      condition: ({ input: [, bound], output }) => bound.every((b) => b.users.every((n) => output.includes(n))),
    },
    onlyNamed: {
      description: 'A name is listed only where a standing token signs it in or a binding names it',
      condition: ({ input: [tokens, bound], output }) =>
        output.every((n) => tokens.some((t) => t.user === n) || bound.some((b) => b.users.includes(n))),
    },
  },
});

/** `namesNamed`'s type, which `src/token/user-list.ts` takes: the names the tokens and the bindings give, with repeats. */
export type NamesNamed = Implementation<typeof namesNamedSpec>;

const usersNamedSpec = spec<
  (names: readonly string[], tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => readonly UserFolded[]
>({
  ensures: {
    tokensHeld: {
      description: 'Each user listed has every standing token that signs it in',
      condition: ({ input: [, tokens], output }) =>
        output.every((u) => tokens.every((t) => t.user !== u.name || u.tokens.some((k) => sameToken(k, t)))),
    },
    rolesHeld: {
      description: 'Each user listed has the role of every binding that names it',
      condition: ({ input: [, , bound], output }) =>
        output.every((u) => bound.every((b) => !b.users.includes(u.name) || u.roles.some((r) => sameRole(r, b.role)))),
    },
    listsEach: {
      description: 'Each name given is a user listed',
      condition: ({ input: [names], output }) => names.every((n) => output.some((u) => u.name === n)),
    },
    followsNames: {
      description: 'The users listed are the names given, one for each and in their order',
      condition: ({ input: [names], output }) => output.length === names.length && output.every((u, i) => u.name === names[i]),
    },
    tokensAreTheirs: {
      description: 'Every token listed under a user is a standing token that signs in that user',
      condition: ({ input: [, tokens], output }) =>
        output.every((u) => u.tokens.every((k) => tokens.some((t) => sameToken(k, t) && t.user === u.name))),
    },
    rolesAreBoundTo: {
      description: 'Every role listed under a user is granted by a binding that names that user',
      condition: ({ input: [, , bound], output }) =>
        output.every((u) => u.roles.every((r) => bound.some((b) => b.users.includes(u.name) && sameRole(b.role, r)))),
    },
  },
});

/** `usersNamed`'s type, which `src/token/user-list.ts` takes: a user for each name, with its standing tokens and its roles. */
export type UsersNamed = Implementation<typeof usersNamedSpec>;

const namesOfBoundSpec = spec<(bound: readonly UserBound[]) => readonly string[]>({
  ensures: {
    allNamed: {
      description: 'Every user a binding names is among the names',
      condition: ({ input: [bound], output }) => bound.every((b) => b.users.every((n) => output.includes(n))),
    },
    onlyNamed: {
      description: 'A name is listed only where a binding names it',
      condition: ({ input: [bound], output }) => output.every((n) => bound.some((b) => b.users.includes(n))),
    },
  },
});

/** `namesOfBound`'s type, which `src/token/user-list.ts` takes: the users the bindings name, with repeats. */
export type NamesOfBound = Implementation<typeof namesOfBoundSpec>;

const distinctNamesSpec = spec<(tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => readonly string[]>({
  ensures: {
    tokenUsersNamed: {
      description: 'The user of every standing token is among the names',
      condition: ({ input: [tokens], output }) => tokens.every((t) => output.includes(t.user)),
    },
    boundUsersNamed: {
      description: 'Every user a binding names is among the names',
      condition: ({ input: [, bound], output }) => bound.every((b) => b.users.every((n) => output.includes(n))),
    },
    onlyNamedOnce: {
      description: 'A name is listed only where a standing token signs it in or a binding names it',
      condition: ({ input: [tokens, bound], output }) =>
        output.every((n) => tokens.some((t) => t.user === n) || bound.some((b) => b.users.includes(n))),
    },
    eachNameOnce: {
      description: 'No name is listed twice',
      condition: ({ output }) => output.every((n, i) => output.every((m, j) => i === j || n !== m)),
    },
  },
});

/** `distinctNames`'s type, which `src/token/user-list.ts` takes: the users the tokens and the bindings name, each once. */
export type DistinctNames = Implementation<typeof distinctNamesSpec>;

const usersGrantedSpec = spec<
  (names: readonly string[], tokens: readonly UserTokenHeld[], bound: readonly UserBound[]) => readonly UserFolded[]
>({
  ensures: {
    tokensHeld: {
      description: 'Each user listed has every standing token that signs it in',
      condition: ({ input: [, tokens], output }) =>
        output.every((u) => tokens.every((t) => t.user !== u.name || u.tokens.some((k) => sameToken(k, t)))),
    },
    rolesGranted: {
      description: "Each place of a name a binding names holds a user with the binding's role",
      condition: ({ input: [names, , bound], output }) =>
        bound.every((b) =>
          b.users.every((n) => names.every((m, i) => m !== n || (output.at(i)?.roles ?? []).some((r) => sameRole(r, b.role)))),
        ),
    },
    listsEach: {
      description: 'Each name given is a user listed',
      condition: ({ input: [names], output }) => names.every((n) => output.some((u) => u.name === n)),
    },
    followsNames: {
      description: 'The users listed are the names given, one for each and in their order',
      condition: ({ input: [names], output }) => output.length === names.length && output.every((u, i) => u.name === names[i]),
    },
    tokensAreTheirs: {
      description: 'Every token listed under a user is a standing token that signs in that user',
      condition: ({ input: [, tokens], output }) =>
        output.every((u) => u.tokens.every((k) => tokens.some((t) => sameToken(k, t) && t.user === u.name))),
    },
    rolesAreBoundTo: {
      description: 'Every role listed under a user is granted by a binding that names that user',
      condition: ({ input: [, , bound], output }) =>
        output.every((u) => u.roles.every((r) => bound.some((b) => b.users.includes(u.name) && sameRole(b.role, r)))),
    },
  },
});

/** `usersGranted`'s type, which `src/token/user-list.ts` takes: `usersNamed`'s users, with the roles said by the place of each name. */
export type UsersGranted = Implementation<typeof usersGrantedSpec>;

const dedupeSpec = spec<(names: readonly string[]) => readonly string[]>({
  ensures: {
    keepsEvery: {
      description: 'Every name given is listed',
      condition: ({ input: [names], output }) => names.every((n) => output.includes(n)),
    },
    eachOnce: {
      description: 'No name is listed twice',
      condition: ({ output }) => output.every((n, i) => output.every((m, j) => i === j || n !== m)),
    },
  },
});

/** `dedupe`'s type, which `src/token/user-list.ts` takes: the names given, each once. */
export type Dedupe = Implementation<typeof dedupeSpec>;

const appendedSpec = spec<(names: readonly string[], more: readonly string[]) => readonly string[]>({
  ensures: {
    keepsOld: {
      description: 'Every name already listed stays listed',
      condition: ({ input: [names], output }) => names.every((n) => output.includes(n)),
    },
    addsNew: {
      description: 'Every name given to add is listed',
      condition: ({ input: [, more], output }) => more.every((n) => output.includes(n)),
    },
    addsNothingElse: {
      description: 'Only a name already listed or given to add is listed',
      condition: ({ input: [names, more], output }) => output.every((n) => names.includes(n) || more.includes(n)),
    },
  },
});

/** `appended`'s type, which `src/token/user-list.ts` takes: the names, then the names to add after them. */
export type Appended = Implementation<typeof appendedSpec>;
