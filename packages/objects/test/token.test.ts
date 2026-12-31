/**
 * Standing tokens and actors (`src/token.ts`, `src/commands-rest-tokens.ts`): a token listed decodes with the user it signs in and the
 * roles bound to it, a mint names a user, an actor written before actors were said (none at all) is still read where it is optional, an
 * actor is a user, an agent or a factory, and `nemia token add` refuses a mint with no user and an unreadable expiry before anything is
 * asked.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { Actor, actorWords, Event, expiresAtOf, Token, TOKEN_ADD_WORDS, TokenMint } from 'objects';

test('a token listed decodes with its user and the roles bound to it, and a mint names a user', () => {
  for (const token of [
    {
      name: 'laptop',
      user: 'owner',
      mintedBy: 'owner',
      userRoles: [{ kind: 'ClusterRole', name: 'admin' }],
      createdAt: '2026-11-13T00:00:00.000Z',
      expired: false,
    },
    {
      name: 'ops',
      user: 'operator',
      mintedBy: 'owner',
      userRoles: [{ kind: 'Role', name: 'reader', namespace: 'a' }],
      createdAt: '2026-11-13T00:00:00.000Z',
      expiresAt: '2026-12-13T00:00:00.000Z',
      expired: false,
    },
  ])
    assert.deepEqual(Schema.encodeSync(Token)(Schema.decodeUnknownSync(Token)(token)), token);
  assert.ok(Schema.is(TokenMint)({ name: 'ops', user: 'operator' }));
  assert.ok(!Schema.is(TokenMint)({ name: 'ops' }), 'a mint with no user is refused');
});

test('an actor is optional where it is recorded: an event with none decodes, and each kind of actor reads in words', () => {
  const event = {
    apiVersion: 'nemia/v1',
    kind: 'Event',
    metadata: { name: '0', creationTimestamp: '2026-11-13T00:00:00.000Z', resourceVersion: '100' },
    involved: { kind: 'Run', name: 'r' },
    reason: 'Approved',
    type: 'Normal',
    message: 'approved',
    source: 'person',
  };
  assert.ok(Schema.is(Event)(event), 'a line written before actors were said');
  assert.ok(Schema.is(Event)({ ...event, actor: { kind: 'user', user: 'owner', token: 'laptop' } }));
  assert.ok(!Schema.is(Event)({ ...event, actor: { kind: 'person', token: 'laptop' } }), 'the person kind is retired: a user is named');
  const said = [
    { kind: 'user', user: 'owner' },
    { kind: 'user', user: 'owner', token: 'laptop' },
    { kind: 'user', user: 'operator', token: 'ops' },
    { kind: 'agent', agent: 'review', run: 'r', step: 's' },
    { kind: 'factory', factory: 'acme' },
  ].map((a) => actorWords(Schema.decodeUnknownSync(Actor)(a)));
  assert.equal(new Set(said).size, said.length, 'each kind of actor reads apart');
  assert.deepEqual(said.slice(0, 3), ['owner', 'owner, on laptop', 'operator, on ops']);
  assert.ok(said[3]?.includes('r/s'));
  assert.ok(said[4]?.includes('acme'));
});

test('expiresAtOf reads a person’s choice as an ISO time, and refuses what it cannot read', () => {
  const now = new Date('2026-12-04T10:00:00.000Z');
  assert.equal(expiresAtOf('30d', now), '2027-01-03T10:00:00.000Z');
  assert.equal(expiresAtOf('90d', now), new Date(now.getTime() + 90 * 86_400_000).toISOString());
  assert.equal(expiresAtOf('1d', now), '2026-12-05T10:00:00.000Z');
  assert.equal(expiresAtOf('never', now), null);
  assert.equal(expiresAtOf('2026-12-31', now), new Date(2027, 0, 1).toISOString());
  assert.equal(expiresAtOf('8h', now), new Date(now.getTime() + 8 * 3_600_000).toISOString());
  assert.equal(expiresAtOf('2026-12-31T18:00+02:00', now), '2026-12-31T16:00:00.000Z');
  assert.equal(expiresAtOf('2026-12-31T18:00Z', now), '2026-12-31T18:00:00.000Z');
  assert.equal(expiresAtOf('2026-12-31T18:00', now), new Date(2026, 11, 31, 18).toISOString(), 'no zone is the caller’s own');
  const times = ['0h', '8761h', '2026-12-31T25:00', '2026-02-30T18:00Z', '2026-12-31T18', '2026-12-31T18:00+99:00'];
  for (const bad of ['0d', '3651d', 'soon', '2026-02-30', '', '30', '-5d', ...times]) assert.equal(expiresAtOf(bad, now), undefined, bad);
});

test('REFUSED: nemia token add with no user or an unreadable --expires, before anything is asked', () => {
  const check = TOKEN_ADD_WORDS.check;
  assert.equal(check({ name: 'laptop', user: 'owner' }), null);
  assert.equal(check({ name: 'ops', user: 'operator', expires: '30d' }), null);
  assert.equal(typeof check({ name: 'laptop' }), 'string');
  assert.equal(typeof check({ name: 'ops', user: 'operator', expires: 'soon' }), 'string');
});
