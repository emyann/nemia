/**
 * `nemia token add`, `nemia token ls` and `nemia token rm`, entries of the command table: the standing tokens, minted under a
 * name for a user (`--user`), by a caller that holds every permission the user does, printed once, listed by name with the
 * roles bound to each user, and retired by name, a request presenting
 * one refused as unknown from then on. Served by the api's `tokens` group, whose handlers judge the caller's roles and the
 * escalation rule (`mintJudged`, `retireJudged`)
 * before they call these; out of an agent's reach (class `none`) but for the list, a read of names. The in-process CLI serves none of
 * them: a token is minted through the api, where the caller is judged.
 */
import { Clock, Effect } from 'effect';
import {
  AUTH_WHOAMI_WORDS,
  OWNER_USER,
  TOKEN_ADD_WORDS,
  TOKEN_LS_WORDS,
  TOKEN_RM_WORDS,
  type RoleSubject,
  type SelfSubjectReview,
  type Token,
  type TokenList,
  type TokenMinted,
  type UserRole,
} from 'objects';
import type { Args } from '../command/command.ts';
import { OWNER } from '../caller/index.ts';
import type { Served } from '../command/entry.verb.ts';
import { Invalid } from '../refusal/refusal.ts';
import { builtinClusterRoleBindings } from '../role/index.ts';
import { RoleDoor } from '../role/role.store.ts';
import { reviewOf } from './review.ts';
import { tokenExpired } from './token.ts';
import { TokenDoor, standingOf, type StandingTokenFiled } from './token.store.ts';

/** A text argument, or undefined where it was not given. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : undefined);

/** A user's roles, by the user's name: each role a binding that names the user binds, with the factory of a RoleBinding. */
type RolesOfUsers = (user: string) => readonly UserRole[];

/**
 * Reads the bindings once, to answer each user's roles: the built-in ClusterRoleBindings (`system:owner` for `owner`), the written
 * ClusterRoleBindings and the RoleBindings of every factory, each that names the user as a `User` subject.
 */
const rolesOfUsers = Effect.fnUntraced(function* () {
  const door = yield* RoleDoor;
  const namesUser = (subjects: readonly RoleSubject[], user: string) => subjects.some((s) => s.kind === 'User' && s.name === user);
  const built = builtinClusterRoleBindings(new Date(0).toISOString());
  const cluster = yield* door.clusterBindings.every();
  const namespaced = yield* door.bindings.every();
  return ((user) => [
    ...built
      .filter((b) => namesUser(b.spec.subjects, user))
      .map((b) => ({ kind: 'ClusterRole', name: b.spec.roleRef.name }) satisfies UserRole),
    ...cluster
      .filter((b) => namesUser(b.spec.subjects, user))
      .map((b) => ({ kind: 'ClusterRole', name: b.spec.roleRef.name }) satisfies UserRole),
    ...namespaced
      .filter((b) => namesUser(b.spec.subjects, user))
      .map(
        (b) =>
          ({
            kind: b.spec.roleRef.kind === 'Role' ? 'Role' : 'ClusterRole',
            name: b.spec.roleRef.name,
            ...(b.namespace === null ? {} : { namespace: b.namespace }),
          }) satisfies UserRole,
      ),
  ]) satisfies RolesOfUsers;
});

/**
 * The token `record` is, as the api lists it: its name, the user it signs in, who minted it, the roles bound to that user, when it was
 * minted, when it expires and whether it has by `now`; never the token, nor its digest.
 * @param record The standing token as the store files it.
 * @param now The time the list is read at, in milliseconds.
 * @param roles Each user's roles, read once for the list.
 */
function tokenOf(record: StandingTokenFiled, now: number, roles: RolesOfUsers) {
  return {
    name: record.name,
    user: record.user,
    mintedBy: record.mintedBy,
    userRoles: roles(record.user),
    createdAt: record.createdAt,
    ...(record.expiresAt === undefined ? {} : { expiresAt: record.expiresAt }),
    expired: tokenExpired(standingOf(record).expiresAt, now),
  } satisfies Token;
}

/**
 * `nemia token add <name> --user <user> [--expires <when>]`: a standing token minted for a user, answered once; `expiresAt` (an ISO time
 * after now) is what `--expires` came to, and `mintedBy` (the user who calls, handed by the api) is who minted it, `owner` for a program.
 */
export const TOKEN_ADD: Served<TokenMinted> = {
  ...TOKEN_ADD_WORDS,
  handler: (args: Args) =>
    Effect.gen(function* () {
      const name = String(args.name ?? '');
      const now = yield* Clock.currentTimeMillis;
      const expiresAt = textOf(args, 'expiresAt');
      if (expiresAt !== undefined && !(Date.parse(expiresAt) > now))
        return yield* new Invalid({
          message: `expiresAt is not a time after now: send an ISO 8601 time in the future, or leave it out for a token that never expires.`,
        });
      const user = textOf(args, 'user');
      if (user === undefined)
        return yield* new Invalid({
          message:
            'a token signs in a user, and this one names none: nemia token add <name> --user <user>, as nemia token add laptop --user owner.',
        });
      const mintedBy = textOf(args, 'mintedBy') ?? OWNER_USER;
      const door = yield* TokenDoor;
      const roles = yield* rolesOfUsers();
      const token = yield* door.standing.mint(name, user, mintedBy, new Date(now), expiresAt);
      const kept = (yield* door.standing.list()).find((t) => t.name === name);
      return {
        ...tokenOf(
          kept ?? { name, createdAt: new Date(now).toISOString(), user, mintedBy, ...(expiresAt === undefined ? {} : { expiresAt }) },
          now,
          roles,
        ),
        token,
      };
    }),
};

/** `nemia token ls`: the standing tokens the store keeps, each its name, user, roles and when it was minted, never a token or its
 * digest. */
export const TOKEN_LS: Served<TokenList> = {
  ...TOKEN_LS_WORDS,
  handler: () =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const kept = yield* (yield* TokenDoor).standing.list();
      const roles = yield* rolesOfUsers();
      return { tokens: kept.map((record) => tokenOf(record, now, roles)) };
    }),
};

/** `nemia token rm <name>`: the token named retired, a request presenting it refused as unknown from then on. */
export const TOKEN_RM: Served<Token> = {
  ...TOKEN_RM_WORDS,
  handler: (args: Args) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const revoked = yield* (yield* TokenDoor).standing.revoke(String(args.name ?? ''));
      const roles = yield* rolesOfUsers().pipe(Effect.orElseSucceed(() => (() => []) satisfies RolesOfUsers));
      return tokenOf(revoked, now, roles);
    }),
};

/** `nemia auth whoami`: who the caller is. In process, the program is the owner; the api answers it for the caller it judged. */
const AUTH_WHOAMI: Served<SelfSubjectReview> = {
  ...AUTH_WHOAMI_WORDS,
  handler: () => Effect.succeed(reviewOf(OWNER)),
};

/** The token commands, and who-am-I beside them, in the order `nemia`'s help lists them. */
export const TOKEN_COMMANDS: readonly Served[] = [TOKEN_ADD, TOKEN_LS, TOKEN_RM, AUTH_WHOAMI] as readonly Served[];
