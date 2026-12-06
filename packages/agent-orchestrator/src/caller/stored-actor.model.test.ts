/**
 * The actor of a record written before users (`StoredActor`): the old person reads as the user `owner` under the token it presented,
 * an old agent that presented a standing token as the user named after the agent, an agent's session as it was, and a current actor
 * as it is; and it encodes as objects' `Actor`, so nothing old is written again.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { StoredActor } from './stored-actor.model.ts';

const read = Schema.decodeUnknownSync(StoredActor);

test('an old person reads as the owner, under the token it presented where it presented one', () => {
  assert.deepEqual(read({ kind: 'person', token: 'laptop' }), { kind: 'user', user: 'owner', token: 'laptop' });
  assert.deepEqual(read({ kind: 'person' }), { kind: 'user', user: 'owner' });
});

test('an old agent that presented a standing token reads as the user named after the agent', () => {
  assert.deepEqual(read({ kind: 'agent', agent: 'operator', token: 'ops' }), { kind: 'user', user: 'operator', token: 'ops' });
});

test("an agent's session and a current actor read as they are", () => {
  const session = { kind: 'agent', agent: 'review', run: 'r-1', step: 'plan' };
  assert.deepEqual(read(session), session);
  const user = { kind: 'user', user: 'owner', token: 'laptop' };
  assert.deepEqual(read(user), user);
});

test('REFUSED: an actor of no kind', () => {
  assert.throws(() => read({ kind: 'robot' }));
});
