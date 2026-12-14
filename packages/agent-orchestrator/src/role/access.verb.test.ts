/**
 * A factory's access mode (`accessModeOf`, `accessSet`), over the Factory, Role and Ungranted doors in memory: a mode absent reads
 * record, a write reads back and counts the factory's generation; the dry run lists the calls a factory at refuse would refuse now, from
 * the Ungranted records, and writes nothing.
 */
import assert from 'node:assert';
import { test } from 'vitest';
import { Effect, Layer } from 'effect';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { factoryDoorMemory } from '../factory/door/memory.store.ts';
import { FactoryName, isDefaultFactory } from '../factory/factory.model.ts';
import { aFactory } from '../../test/factory-walks.ts';
import { accessModeOf, accessSet } from './access.verb.ts';
import type { GrantRequest } from './grant.ts';
import { roleDoorMemory, ungrantedDoorMemory } from './memory.store.ts';
import { RoleDoor } from './role.store.ts';
import { ungrantedRecorded, type UngrantedCaller } from './ungranted.verb.ts';

const IN_ACME: UngrantedCaller = { holds: 'agent', name: 'implement', factory: 'acme', run: null, workflow: null, step: null };
const IN_OTHER: UngrantedCaller = { holds: 'agent', name: 'visitor', factory: 'other', run: null, workflow: null, step: null };
const LIST_RUNS: GrantRequest = { verb: 'list', resource: 'runs', subresource: null, name: null, factory: 'acme', run: null };
const LIST_ELSEWHERE: GrantRequest = { ...LIST_RUNS, factory: 'other' };
/** The generation of a factory read from the door: the first where it names none. */
const generationAt = (record: Parameters<typeof isDefaultFactory>[0]) => (isDefaultFactory(record) ? 1 : (record.generation ?? 1));
const SINCE = '2026-12-03T00:00:00.000Z';

/** `program` run over the three doors in memory, with the factories acme and other filed. */
const on = <A>(program: Effect.Effect<A, unknown>) =>
  Effect.runPromise(
    Effect.provide(
      Effect.gen(function* () {
        const door = yield* FactoryDoor;
        yield* door.factories.create(aFactory('acme'));
        yield* door.factories.create(aFactory('other'));
        return yield* program;
      }),
      Layer.mergeAll(factoryDoorMemory(), roleDoorMemory(), ungrantedDoorMemory()),
    ),
  );

test('a factory with no mode reads record, one written refuse reads back, and the generation counts the change', () =>
  on(
    Effect.gen(function* () {
      const door = yield* FactoryDoor;
      assert.equal(yield* accessModeOf('acme'), 'record');
      assert.equal(yield* accessModeOf(null), 'record');
      assert.equal(yield* accessModeOf('no-such'), 'record');
      const before = generationAt(yield* door.factories.read(FactoryName.read('acme')));
      yield* accessSet('acme', 'refuse', false);
      assert.equal(yield* accessModeOf('acme'), 'refuse');
      assert.equal(yield* accessModeOf('other'), 'record');
      const after = generationAt(yield* door.factories.read(FactoryName.read('acme')));
      assert.equal(after, before + 1);
      yield* accessSet('acme', 'record', false);
      assert.equal(yield* accessModeOf('acme'), 'record');
    }),
  ));

test('the default factory has a mode too', () =>
  on(
    Effect.gen(function* () {
      yield* accessSet('default', 'refuse', false);
      assert.equal(yield* accessModeOf('default'), 'refuse');
    }),
  ));

test('a dry run lists what a refuse would refuse and writes nothing; a factory the store does not list is NotFound', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(IN_ACME, LIST_RUNS, 'get');
      yield* ungrantedRecorded(IN_OTHER, LIST_ELSEWHERE, 'get');
      const preview = yield* accessSet('acme', 'refuse', true);
      assert.equal(preview.dryRun, true);
      assert.deepEqual(
        preview.refused.map((row) => [row.subject.name, row.request.resource]),
        [['implement', 'runs']],
      );
      assert.equal(yield* accessModeOf('acme'), 'record');
      assert.deepEqual((yield* accessSet('acme', 'record', true)).refused, []);
      const missing = yield* Effect.flip(accessSet('nowhere', 'refuse', false));
      assert.equal((missing as { _tag: string })._tag, 'NotFound');
    }),
  ));

test('a dry run lists a call into the factory by a caller of another factory, and drops one a binding now grants', () =>
  on(
    Effect.gen(function* () {
      yield* ungrantedRecorded(IN_OTHER, LIST_RUNS, 'get');
      yield* ungrantedRecorded(IN_ACME, LIST_RUNS, 'get');
      const door = yield* RoleDoor;
      yield* door.clusterBindings.write({
        namespace: null,
        name: 'implementers',
        since: SINCE,
        spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implement' }] },
      });
      const preview = yield* accessSet('acme', 'refuse', true);
      assert.deepEqual(
        preview.refused.map((row) => row.subject.name),
        ['visitor'],
      );
    }),
  ));
