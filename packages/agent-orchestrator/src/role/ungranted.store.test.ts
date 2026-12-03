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
const on = <A>(program: Effect.Effect<A, unknown, UngrantedDoor>) => Effect.runPromise(Effect.provide(program, ungrantedDoorMemory()));

const keysOf = Effect.map(ungrantedOf, (kept) => kept.map((one) => one.key));

test('two records of one call make one key, and a call differing only in name makes two', () =>
  on(
    Effect.gen(function* () {
      assert.equal(yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW), true);
      assert.equal(yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW), false);
      assert.equal((yield* keysOf).length, 1);
      assert.equal(yield* ungrantedRecorded(IN_RUN, { ...GET_RUN, name: 'r-2' }, 'get', NOW), true);
      assert.equal((yield* keysOf).length, 2);
    }),
  ));

test('a call outside a run is kept under its day, and forgetting a run removes that run’s records and no other’s', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', NOW);
      yield* ungrantedRecorded({ ...IN_RUN, run: 'r-2' }, GET_RUN, 'get', NOW);
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', NOW);
      const door = yield* UngrantedDoor;
      assert.equal(yield* door.calls.forgetRun('r-1'), 1);
      const kept = yield* keysOf;
      assert.equal(kept.length, 2);
      assert.ok(kept.some((key) => key.includes('/days/2026-12-03/')));
      assert.ok(kept.some((key) => key.includes('/runs/r-2/')));
    }),
  ));

test('the sweep removes the days past the kept ones and no newer day', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-10-01T10:00:00.000Z'));
      yield* ungrantedRecorded(PROGRAM, GET_RUN, 'get', new Date('2026-11-20T10:00:00.000Z'));
      yield* ungrantedRecorded(IN_RUN, GET_RUN, 'get', new Date('2026-10-01T10:00:00.000Z'));
      assert.equal(yield* ungrantedSwept(NOW), 1);
      const kept = yield* keysOf;
      assert.equal(kept.length, 2);
      assert.ok(!kept.some((key) => key.includes('/days/2026-10-01/')));
    }),
  ));
