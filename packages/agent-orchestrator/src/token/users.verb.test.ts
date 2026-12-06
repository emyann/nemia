/**
 * The move of the standing tokens of before users (`usersMoved`): old records are planted raw, as the store held them, and the move reads
 * each as a user with the bindings its roles become. A token with no holder or the person's signs in `owner`; an agent's, in a user named
 * after the agent, bound by a ClusterRoleBinding where it was store-wide and a RoleBinding in its factory otherwise; two tokens of one
 * agent
 * that differ in factory or roles each sign in `<agent>.<token>`, so none widens. Level-triggered: a second run moves nothing and writes
 * nothing, and the owner's tokens, however they are named, still sign in as the owner.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { scratch } from 'test-kit/scratch';
import { OWNER_USER } from 'objects';
import { plantKey } from '../../testing.ts';
import { RoleDoor } from '../role/role.store.ts';
import { roleDoorMemory } from '../role/memory.store.ts';
import { callerOf } from './token.ts';
import { standingOf, tokenDigest, TokenDoor, tokenDoorAt } from './token.store.ts';
import { usersMoved } from './users.verb.ts';

const ROOT = scratch('wf-users-moved-');

/** A store of its own under the scratch root. */
const aStore = () => fs.mkdtempSync(path.join(ROOT, 'store-'));

const AT = '2026-11-01T00:00:00.000Z';

/** Plants the record of an old standing token `name`, with whatever else `more` says (a holder). */
const plant = (home: string, name: string, more: object = {}) =>
  plantKey(home, `/registry/persontokens/${tokenDigest(name)}`, JSON.stringify({ name, createdAt: AT, ...more }));

/** An agent's old holder. */
const agent = (name: string, factory: string | null, rest: object) => ({ holder: { kind: 'agent', agent: name, factory, ...rest } });

/** `program` over the token door of `home` and a Role door of its own in memory. */
const over = <A>(home: string, program: Effect.Effect<A, unknown>) =>
  Effect.runPromise(Effect.provide(program, Layer.merge(tokenDoorAt(home), roleDoorMemory())));

/** What each standing token signs in, by name, and every binding written. */
const state = Effect.gen(function* () {
  const tokens = yield* TokenDoor;
  const roles = yield* RoleDoor;
  const users = Object.fromEntries((yield* tokens.standing.list()).map((t) => [t.name, t.user]));
  const cluster = (yield* roles.clusterBindings.list(null)).map((b) => [b.name, b.spec.roleRef.name]);
  const scoped = (yield* roles.bindings.list('f')).map((b) => [b.name, b.spec.roleRef.kind, b.spec.roleRef.name]);
  return {
    users,
    cluster: cluster.sort((a, b) => a.join().localeCompare(b.join())),
    scoped: scoped.sort((a, b) => a.join().localeCompare(b.join())),
  };
});

test('the old tokens move to users and bindings, and a second run moves nothing', async () => {
  const home = aStore();
  plant(home, 'bare');
  plant(home, 'person', { holder: { kind: 'person' } });
  plant(home, 'reads', agent('reader', null, { narrowed: 'read' }));
  plant(home, 'acts', agent('actor', null, { narrowed: 'act' }));
  plant(home, 'wide', agent('viewer', null, { roles: [{ kind: 'ClusterRole', name: 'view' }] }));
  plant(home, 'scoped', agent('scribe', 'f', { roles: [{ kind: 'Role', name: 'r' }] }));
  plant(home, 'x-one', agent('x', null, { roles: [{ kind: 'ClusterRole', name: 'view' }] }));
  plant(home, 'x-two', agent('x', 'f', { roles: [{ kind: 'Role', name: 'r' }] }));
  plant(home, 'own', agent(OWNER_USER, null, { roles: [{ kind: 'ClusterRole', name: 'view' }] }));
  const run = await over(
    home,
    Effect.gen(function* () {
      const first = yield* usersMoved();
      const after = yield* state;
      const again = yield* usersMoved();
      return { first, after, again, final: yield* state };
    }),
  );
  assert.equal(run.first.length, 9);
  assert.deepEqual(run.after.users, {
    bare: OWNER_USER,
    person: OWNER_USER,
    reads: 'reader',
    acts: 'actor',
    wide: 'viewer',
    scoped: 'scribe',
    'x-one': 'x.x-one',
    'x-two': 'x.x-two',
    own: `${OWNER_USER}.own`,
  });
  assert.deepEqual(run.after.cluster, [
    ['user-actor-edit', 'edit'],
    ['user-owner.own-view', 'view'],
    ['user-reader-view', 'view'],
    ['user-viewer-view', 'view'],
    ['user-x.x-one-view', 'view'],
  ]);
  assert.deepEqual(run.after.scoped, [
    ['user-scribe-r', 'Role', 'r'],
    ['user-x.x-two-r', 'Role', 'r'],
  ]);
  assert.deepEqual(run.again, [], 'nothing of the old shape is left to move');
  assert.deepEqual(run.final, run.after, 'a second run writes nothing');
});

test('the owner’s tokens survive the move: five of them, one named operator, still sign in as the owner, and a record already moved is left as it is', async () => {
  const home = aStore();
  for (const name of ['laptop', 'phone', 'board', 'operator', 'ci']) plant(home, name, name === 'ci' ? { holder: { kind: 'person' } } : {});
  plantKey(
    home,
    `/registry/persontokens/${tokenDigest('moved')}`,
    JSON.stringify({ name: 'moved', createdAt: AT, user: 'operator', mintedBy: OWNER_USER }),
  );
  const signedIn = await over(
    home,
    Effect.gen(function* () {
      yield* usersMoved();
      const tokens = yield* TokenDoor;
      const now = Date.now();
      const who: Record<string, unknown> = {};
      for (const name of ['laptop', 'phone', 'board', 'operator', 'ci', 'moved']) {
        const record = yield* tokens.standing.read(tokenDigest(name));
        who[name] = record === null ? null : callerOf(true, 'standing', standingOf(record), null, false, now);
      }
      return who;
    }),
  );
  for (const name of ['laptop', 'phone', 'board', 'operator', 'ci'])
    assert.deepEqual(signedIn[name], { kind: 'user', name: OWNER_USER, token: name }, name);
  assert.deepEqual(signedIn.moved, { kind: 'user', name: 'operator', token: 'moved' }, 'a moved record keeps its user');
});
