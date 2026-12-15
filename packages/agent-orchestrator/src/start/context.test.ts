/**
 * The runs a run is handed as context: what a start refuses of them — pure, as data. What a start says of each is the client's
 * (`apps/cli/test/runs-lines.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { contextRefusal } from './context.ts';

const store = new Set(['a-1', 'b-2']);
const exists = (id: string) => store.has(id);

test('a context run the store has, landed or in flight, is taken', () => {
  assert.equal(contextRefusal(['a-1', 'b-2'], [], exists, 'c-3'), null);
});

test('a context run the store does not have is NotFound, naming how to find one', () => {
  const refused = contextRefusal(['x-9'], [], exists);
  assert.equal(refused?._tag, 'NotFound');
  assert.deepEqual(refused.details, { kind: 'Run', name: 'x-9', causes: [{ reason: 'FieldValueNotFound', field: 'payload.context' }] });
  assert.match(refused.message, /nemia get runs/);
});

test('a context run named twice is refused', () => {
  const refused = contextRefusal(['a-1', 'a-1'], [], exists);
  assert.equal(refused?._tag, 'Invalid');
  assert.deepEqual(refused.details, { causes: [{ reason: 'FieldValueDuplicate', field: 'payload.context' }] });
});

test('a context run also waited on is refused, since --after hands its section already', () => {
  const refused = contextRefusal(['a-1'], ['a-1'], exists);
  assert.equal(refused?._tag, 'Invalid');
  assert.deepEqual(refused.details, { causes: [{ reason: 'FieldValueDuplicate', field: 'payload.context' }] });
  assert.match(refused.message, /Drop --from a-1/);
});

test('the run itself is refused as its own context', () => {
  const refused = contextRefusal(['a-1'], [], exists, 'a-1');
  assert.equal(refused?._tag, 'Invalid');
  assert.deepEqual(refused.details, { causes: [{ reason: 'FieldValueInvalid', field: 'payload.context' }] });
});

test('a context id that is not a name is Invalid before the store is asked, so `../x` never reads a file outside runs/', () => {
  const asked: string[] = [];
  const refused = contextRefusal(['../escape'], [], (id) => (asked.push(id), true));
  assert.equal(refused?._tag, 'Invalid');
  assert.deepEqual(refused.details, { causes: [{ reason: 'FieldValueInvalid', field: 'payload.context' }] });
  assert.match(refused.message, /--from add-a-flag-x1y2\.$/);

  assert.equal(asked.length, 0, 'the store is never asked of a path');
});

test("a card's refusal names its from: key", () => {
  assert.match(contextRefusal(['x-9'], [], exists, undefined, 'from:')!.message, /^from: x-9: the store has no run x-9/);
});
