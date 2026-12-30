/**
 * The Audit door over a keyspace in memory: entries of several days are read newest first, a page and its `continue` skip and repeat none
 * across a day, an edit made outside Nemia among them by when it was noticed and never in a user's read; `since` and `user` narrow the
 * read, and the sweep removes the days before the kept ones and keeps the boundary day.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import type { OutsideEdit } from 'objects';
import type { AuditEventRecord } from './audit.model.ts';
import { auditDoorMemory } from './memory.store.ts';
import { auditRecords, AuditDoor } from './audit.store.ts';
import { keyspaceAt } from '../keyspace/keyspace.store.ts';
import { auditRead, auditSwept } from './audit.verb.ts';

const entry = (auditID: string, at: string, username = 'alice') =>
  ({
    auditID,
    requestReceivedTimestamp: at,
    stageTimestamp: at,
    requestURI: '/api/x',
    verb: 'create',
    endpoint: 'runs.labels',
    user: { username, groups: ['system:authenticated'] },
    responseStatus: { code: 200, status: 'Success' },
  }) satisfies AuditEventRecord;

const THREE = [
  entry('a', '2026-12-01T10:00:00.000Z'),
  entry('b', '2026-12-02T10:00:00.000Z', 'bob'),
  entry('c', '2026-12-02T11:00:00.000Z'),
  entry('d', '2026-12-03T09:00:00.000Z'),
];

const on = <A>(program: Effect.Effect<A, unknown>) =>
  Effect.runPromise(
    Effect.provide(
      Effect.gen(function* () {
        for (const e of THREE) yield* (yield* AuditDoor).events.record(e);
        return yield* program;
      }),
      auditDoorMemory(),
    ),
  );

test('the entries of three days are read newest first, and a page and its continue skip and repeat none', async () => {
  const [all, first, second] = await on(
    Effect.gen(function* () {
      const everything = yield* auditRead({ limit: null });
      const one = yield* auditRead({ limit: 3 });
      const two = yield* auditRead({ limit: 3, continue: one.metadata.continue });
      return [everything, one, two] as const;
    }),
  );
  assert.deepEqual(
    all.items.map((e) => e.auditID),
    ['d', 'c', 'b', 'a'],
  );
  assert.deepEqual(
    [...first.items, ...second.items].map((e) => e.auditID),
    ['d', 'c', 'b', 'a'],
  );
  assert.equal(second.metadata.continue, undefined);
});

test('a user and a time narrow the read, a time that is none is refused', async () => {
  const [mine, since] = await on(
    Effect.gen(function* () {
      return [yield* auditRead({ user: 'alice', limit: null }), yield* auditRead({ since: '2026-12-02T10:30:00Z', limit: null })] as const;
    }),
  );
  assert.deepEqual(
    mine.items.map((e) => e.auditID),
    ['d', 'c', 'a'],
  );
  assert.deepEqual(
    since.items.map((e) => e.auditID),
    ['d', 'c'],
  );
  const refused = await on(Effect.flip(auditRead({ since: 'yesterday', limit: null })));
  assert.equal(refused._tag, 'Invalid');
});

test('the sweep removes the days before the kept ones and keeps the boundary day', async () => {
  const swept = await on(
    Effect.gen(function* () {
      const removed = yield* auditSwept(new Date('2026-12-02T00:00:00.000Z'));
      return { removed, left: yield* auditRead({ limit: null }) };
    }),
  );
  assert.equal(swept.removed, 0);
  assert.equal(swept.left.items.length, 4);
  const later = await on(
    Effect.gen(function* () {
      const removed = yield* auditSwept(new Date('2027-01-01T12:00:00.000Z'));
      return { removed, left: yield* auditRead({ limit: null }) };
    }),
  );
  assert.equal(later.removed, 1);
  assert.deepEqual(
    later.left.items.map((e) => e.auditID),
    ['d', 'c', 'b'],
  );
});

test('an entry recorded twice is one row, and its table keeps no revision and no change log', async () => {
  const ks = await Effect.runPromise(keyspaceAt(':memory:'));
  const door = auditRecords(Effect.succeed(ks));
  const head = await Effect.runPromise(ks.head);
  await Effect.runPromise(door.events.record(THREE[0] ?? entry('x', '2026-12-01T10:00:00.000Z')));
  await Effect.runPromise(door.events.record(THREE[0] ?? entry('x', '2026-12-01T10:00:00.000Z')));
  const [counted] = await Effect.runPromise(ks.rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM audit_events', []));
  assert.equal(counted?.n, 1);
  assert.equal((await Effect.runPromise(ks.rows.all('SELECT revision FROM changes', []))).length, 0);
  assert.equal(await Effect.runPromise(ks.head), head, 'the store moved no revision');
});

test('the read of a day and a user is answered by the rows, the entries of another user left out', async () => {
  const mine = await on(Effect.flatMap(AuditDoor, (door) => door.events.since('2026-12-02', 'bob')));
  assert.deepEqual(
    mine.map((e) => e.auditID),
    ['b'],
  );
});

test('the read of a day alone is answered by every entry of that day and after, oldest first', async () => {
  const from = await on(Effect.flatMap(AuditDoor, (door) => door.events.since('2026-12-02', null)));
  assert.deepEqual(
    from.map((e) => e.auditID),
    ['b', 'c', 'd'],
  );
});

test('an edit made outside Nemia is ordered and paged by when it was noticed, and a read that names a user, none among them, leaves it out', async () => {
  const outside = {
    auditID: 'o',
    noticedTimestamp: '2026-12-02T10:30:00.000Z',
    origin: 'outside',
    objectRef: { resource: 'workflows', name: 'dev', namespace: 'team' },
    files: [{ path: 'tree/workflows/dev/plan.md', change: 'removed' }],
  } satisfies OutsideEdit;
  const read = await on(
    Effect.gen(function* () {
      yield* (yield* AuditDoor).events.record(outside);
      const first = yield* auditRead({ limit: 3 });
      return {
        first,
        second: yield* auditRead({ limit: 3, continue: first.metadata.continue }),
        bob: yield* auditRead({ user: 'bob', limit: null }),
        nobody: yield* auditRead({ user: '', limit: null }),
      };
    }),
  );
  assert.deepEqual(
    [read.first, read.second, read.bob, read.nobody].map((page) => page.items.map((e) => e.auditID)),
    [['d', 'c', 'o'], ['b', 'a'], ['b'], []],
  );
  assert.deepEqual(read.first.items[2], outside);
});
