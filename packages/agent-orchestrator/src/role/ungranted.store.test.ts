/**
 * The Ungranted door and its verbs, over a keyspace in memory: a call recorded once, a run's records gone with it, the old days swept.
 */
import assert from 'node:assert';
import { test } from 'vitest';
import { Effect } from 'effect';
import type { GrantRequest } from '../../contracts/role-grant.contract.ts';
import { ungrantedDoorMemory } from './memory.store.ts';
import { UngrantedDoor } from './ungranted.store.ts';
import { ungrantedOf, ungrantedRecorded, ungrantedSwept, type UngrantedCaller } from './ungranted.verb.ts';

const IN_RUN: UngrantedCaller = { holds: 'agent', name: 'implement', factory: 'acme', run: 'r-1', workflow: 'build', step: 'implement' };
const PROGRAM: UngrantedCaller = { holds: 'program', name: 'land', factory: 'acme', run: null, workflow: null, step: null };
const GET_RUN: GrantRequest = { verb: 'get', resource: 'runs', subresource: null, name: 'r-1', factory: 'acme', run: 'r-1' };
const NOW = new Date('2026-12-03T10:00:00.000Z');

/** `program` run over a fresh Ungranted door in memory. */
const on = <A>(program: Effect.Effect<A, unknown>) => Effect.runPromise(Effect.provide(program, ungrantedDoorMemory()));

test('two records of one call make one key, and a call differing only in name makes two', () =>
  on(
    Effect.gen(function* () {
      assert.equal(yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW), true);
      assert.equal(yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW), false);
      assert.equal((yield* ungrantedOf).length, 1);
      assert.equal(yield* ungrantedRecorded(IN_RUN, { ...GET_RUN, name: 'r-2' }, 'get', NOW), true);
      assert.equal((yield* ungrantedOf).length, 2);
    }),
  ));

test('a call outside a run is kept once a day, and forgetting a run removes that run’s records and no other’s', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW);
      yield* ungrantedRecorded({ ...IN_RUN, run: 'r-2' }, GET_RUN, 'get', NOW);
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', NOW);
      const door = yield* UngrantedDoor;
      assert.equal(yield* door.calls.forgetRun('r-1'), 1);
      const kept = yield* ungrantedOf;
      assert.equal(kept.length, 2);
      assert.deepEqual(
        kept.map((record) => record.run).sort((a, b) => (a ?? '').localeCompare(b ?? '')),
        [null, 'r-2'],
      );
    }),
  ));

test('the sweep removes the days past the kept ones and no newer day', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-10-01T10:00:00.000Z'));
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-11-20T10:00:00.000Z'));
      yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', new Date('2026-10-01T10:00:00.000Z'));
      assert.equal(yield* ungrantedSwept(NOW), 1);
      const kept = yield* ungrantedOf;
      assert.equal(kept.length, 2);
      assert.ok(!kept.some((record) => record.run === null && record.at.startsWith('2026-10-01')));
    }),
  ));

test('the same call outside a run on two days is two records, and one day twice is one', () =>
  on(
    Effect.gen(function* () {
      assert.equal(yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', NOW), true);
      assert.equal(yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-12-03T23:00:00.000Z')), false);
      assert.equal(yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-12-04T01:00:00.000Z')), true);
      assert.equal((yield* ungrantedOf).length, 2);
    }),
  ));

test('the same call in two runs is two records', () =>
  on(
    Effect.gen(function* () {
      assert.equal(yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW), true);
      assert.equal(yield* ungrantedRecorded({ ...IN_RUN, run: 'r-2' }, GET_RUN, 'get', NOW), true);
      assert.equal((yield* ungrantedOf).length, 2);
    }),
  ));

test('the list of a factory answers only the calls whose request reached it', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW);
      yield* ungrantedRecorded(IN_RUN, { ...GET_RUN, factory: 'other' }, 'get', NOW);
      const door = yield* UngrantedDoor;
      assert.deepEqual(
        (yield* door.calls.list('acme')).map((record) => record.request.factory),
        ['acme'],
      );
      assert.equal((yield* door.calls.list()).length, 2);
    }),
  ));
