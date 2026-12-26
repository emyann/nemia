/**
 * A call asked about in every factory (`callReviewed`, `everywhere`), over the Factory and Role doors in memory: a session that works in
 * one factory at record is told yes of a read only where no factory refuses, and never of a write.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { factoryDoorMemory } from '../factory/door/memory.store.ts';
import { aFactory } from '../../test/factory-walks.ts';
import { accessSet } from './access.verb.ts';
import type { GrantCaller, GrantRequest } from './grant.ts';
import { roleDoorMemory, ungrantedDoorMemory } from './memory.store.ts';
import { callReviewed } from './review.verb.ts';

const IN_ACME: GrantCaller = { kind: 'subject', holds: 'agent', name: 'implement', factory: 'acme', run: null, step: null, workflow: null };
const READ: GrantRequest = { verb: 'get', resource: 'cards', subresource: null, name: 'mine', factory: null, run: null };

test('a read of every factory is refused once one of them refuses, and a write of every factory at any mode', () =>
  Effect.runPromise(
    Effect.provide(
      Effect.gen(function* () {
        const door = yield* FactoryDoor;
        yield* door.factories.create(aFactory('acme'));
        yield* door.factories.create(aFactory('other'));
        const reason = (request: GrantRequest, everywhere: boolean) =>
          Effect.map(callReviewed(request, IN_ACME, false, everywhere), (decision) => decision.reason);
        const write = { ...READ, verb: 'create', name: null } satisfies GrantRequest;
        assert.equal(yield* reason(READ, true), 'FactoryRecords');
        assert.equal(yield* reason(write, true), 'OutsideFactory');
        yield* accessSet('other', 'refuse', false);
        assert.equal(yield* reason(READ, true), 'FactoryRefuses');
        assert.equal(yield* reason({ ...READ, factory: 'acme' }, false), 'FactoryRecords');
        yield* accessSet('other', 'record', false);
        yield* accessSet('acme', 'refuse', false);
        assert.equal(yield* reason(READ, true), 'FactoryRefuses');
      }),
      Layer.mergeAll(factoryDoorMemory(), roleDoorMemory(), ungrantedDoorMemory()),
    ),
  ));
