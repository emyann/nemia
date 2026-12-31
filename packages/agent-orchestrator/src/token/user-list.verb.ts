/**
 * The users as objects (`usersList`, `userGet`), which the api serves at `GET /api/users`: each name a standing token signs in or a
 * binding names, with its tokens and the roles bound to it, folded from the Token door and the Role door (`usersOf`). No record of a user
 * is kept. The bindings are read once for every reader of them (`userBindings`). A verb over the Token door and the Role door alone.
 */
import { Clock, Effect } from 'effect';
import { API_VERSION, type RoleBindingSpec, type RoleSubject, standingSubjects, type User } from 'objects';
import type { UserBound, UserTokenHeld } from '../../contracts/users.contract.ts';
import { valueVersion } from '../digest/digest.ts';
import { NotFound } from '../refusal/refusal.ts';
import { builtinClusterRoleBindings } from '../role/index.ts';
import { RoleDoor } from '../role/role.store.ts';
import { tokenExpired } from './token.ts';
import { TokenDoor, standingOf, type StandingTokenFiled } from './token.store.ts';
import { usersOf } from './user-list.ts';

/** The epoch, which the creation time of a user that no token signs in reads as. */
const EPOCH = new Date(0).toISOString();

/** The names a binding's subjects give, of those that are users whose hold stands at `now`. */
const usersNamed = (subjects: readonly RoleSubject[], now: number) =>
  standingSubjects(subjects, now).flatMap((s) => (s.kind === 'User' ? [s.name] : []));

/**
 * The bindings that name a user, read through the subject index: the built-in ClusterRoleBindings (`system:owner` for `owner`), the
 * written ClusterRoleBindings and the RoleBindings of every factory, each with the role it grants and the users it names,
 * but those whose hold has ended. No binding that names no user, or not `user`, is read.
 * @param user The user asked for; left out, every binding that names any user.
 */
export const userBindings = Effect.fnUntraced(function* (user?: string) {
  const door = yield* RoleDoor;
  const now = yield* Clock.currentTimeMillis;
  const { bindings, clusterBindings } = yield* door.subjects.naming('User', user ?? null);
  const clusterBound = (b: { readonly spec: Pick<RoleBindingSpec, 'roleRef' | 'subjects'> }) =>
    ({ role: { kind: 'ClusterRole', name: b.spec.roleRef.name }, users: usersNamed(b.spec.subjects, now) }) satisfies UserBound;
  const builtin = builtinClusterRoleBindings(EPOCH).map(clusterBound);
  return [
    ...(user === undefined ? builtin : builtin.filter((b) => b.users.includes(user))),
    ...clusterBindings.map(clusterBound),
    ...bindings.map(
      (b) =>
        ({
          role: {
            kind: b.spec.roleRef.kind === 'Role' ? 'Role' : 'ClusterRole',
            name: b.spec.roleRef.name,
            ...(b.namespace === null ? {} : { namespace: b.namespace }),
          },
          users: usersNamed(b.spec.subjects, now),
        }) satisfies UserBound,
    ),
  ];
});

/**
 * The users as objects that the tokens `kept` and the bindings `bound` give, in the order the fold gives: each one's tokens by name,
 * never a token or its digest, and its roles.
 * @param kept The standing tokens read.
 * @param bound The bindings read.
 */
const usersFrom = (kept: readonly StandingTokenFiled[], bound: readonly UserBound[]) => {
  const now = Date.now();
  const tokens = kept.map(
    (record) =>
      ({
        name: record.name,
        user: record.user,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt ?? null,
        expired: tokenExpired(standingOf(record).expiresAt, now),
      }) satisfies UserTokenHeld,
  );
  return usersOf(tokens, bound).map((user) => {
    const status = {
      tokens: user.tokens.map((t) => ({
        name: t.name,
        createdAt: t.createdAt,
        ...(t.expiresAt === null ? {} : { expiresAt: t.expiresAt }),
        expired: t.expired,
      })),
      roles: [...user.roles],
    };
    const created = user.tokens.map((t) => t.createdAt).sort()[0] ?? EPOCH;
    return {
      apiVersion: API_VERSION,
      kind: 'User',
      metadata: { name: user.name, creationTimestamp: created, resourceVersion: valueVersion({ status }) },
      status,
    } satisfies User;
  });
};

/** Every user, as an object, in the order the fold gives: its tokens by name, never a token or its digest, and its roles. */
export const usersList = Effect.gen(function* () {
  const kept = yield* (yield* TokenDoor).standing.list();
  return usersFrom(kept, yield* userBindings());
});

/**
 * The user `name` as an object; `NotFound`, naming `nemia get users`, where no token signs it in and no binding names it.
 * @param name The user's name.
 */
export const userGet = (name: string) =>
  Effect.gen(function* () {
    const kept = yield* (yield* TokenDoor).standing.list(name);
    const found = usersFrom(kept, yield* userBindings(name)).find((user) => user.metadata.name === name);
    if (found === undefined)
      return yield* new NotFound({
        message: `no token signs in a user ${name} and no binding names it: list the users with nemia get users.`,
        details: { kind: 'User', name },
      });
    return found;
  });
