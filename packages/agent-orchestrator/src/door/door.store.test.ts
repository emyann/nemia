/**
 * `brokenBy`'s rows: what a write breaks, read off its first refused place by its tag, a fragment of its words each, never a sentence;
 * and a rooted door's refusal, which holds nothing of the program that built the door.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Schema } from 'effect';
import { Effect, Exit, Cause } from 'effect';
import { brokenBy, checked, doorOf, rootedDoor } from './door.store.ts';

v8.setFlagsFromString('--expose-gc');
const collect = vm.runInNewContext('gc') as () => void;

const Named = Schema.Struct({
  name: Schema.String,
  tag: Schema.optional(Schema.String.check(Schema.makeFilter((s: string) => s.length > 0 || 'is empty'))),
});

describe('brokenBy: a value its schema refuses, said by the place it breaks', () => {
  test('a value that decodes breaks nothing', () => {
    assert.equal(brokenBy(Named, { name: 'a' }), null);
  });

  test('a missing key is said missing, at its path', () => {
    assert.ok(brokenBy(Named, {})?.startsWith('its `name` is missing'));
  });

  test('a value of the wrong type is quoted, with the type the schema takes', () => {
    const said = brokenBy(Named, { name: 5 }) ?? '';
    assert.ok(said.startsWith('its `name` is 5, where'), said);
    assert.ok(said.endsWith('takes string'), said);
  });

  test("a check's declared message is said as it was declared", () => {
    const said = brokenBy(Named, { name: 'a', tag: '' }) ?? '';
    assert.ok(said.startsWith('its `tag` is empty'), said);
    assert.ok(!said.includes('where'), said);
  });
});

describe('checked: the write check of a door, a refusal that names its object and its key', () => {
  const refusedBy = (value: unknown) => {
    const exit = Effect.runSyncExit(checked(Named, () => ({ words: 'the thing', kind: 'Agent', name: 'a', field: 'spec' }))(value));
    assert.ok(Exit.isFailure(exit));
    const failure = exit.cause.reasons.find(Cause.isFailReason)?.error;
    return { _tag: failure?._tag, details: failure?.details };
  };

  test('a value that decodes is given back', () => {
    assert.deepEqual(Effect.runSync(checked(Named, () => ({ words: 'the thing' }))({ name: 'a' })), { name: 'a' });
  });

  test("a missing key is FieldValueRequired, at the subject's field joined to its path", () => {
    assert.deepEqual(refusedBy({}), {
      _tag: 'Invalid',
      details: { kind: 'Agent', name: 'a', causes: [{ reason: 'FieldValueRequired', field: 'spec.name' }] },
    });
  });

  test('a wrong value is FieldValueInvalid at its path', () => {
    assert.deepEqual(refusedBy({ name: 5 }), {
      _tag: 'Invalid',
      details: { kind: 'Agent', name: 'a', causes: [{ reason: 'FieldValueInvalid', field: 'spec.name' }] },
    });
  });
});

describe('rootedDoor: a door given no store root', () => {
  const doored = () => rootedDoor(() => doorOf({ things: { read: () => 'read' } }), 'Thing door');

  test('it is refused as Invalid, naming StoreRoot', () => {
    const exit = Effect.runSyncExit(doored().things.read());
    assert.ok(Exit.isFailure(exit));
    const failure = exit.cause.reasons.find(Cause.isFailReason)?.error;
    assert.deepEqual([failure?._tag, failure?.details?.causes], ['Invalid', [{ reason: 'FieldValueRequired', field: 'StoreRoot' }]]);
  });

  test('it holds no fiber of the program that built it', async () => {
    const built = await Effect.runPromise(
      Effect.withFiber((fiber) => Effect.sync(() => ({ door: doored(), fiber: new WeakRef(fiber) }))),
    );
    await new Promise((resolve) => setImmediate(resolve));
    collect();
    assert.ok(built.fiber.deref() === undefined, 'the fiber is collected');
    assert.ok(Effect.isEffect(built.door.things.read()), 'the door is still held');
  });
});
