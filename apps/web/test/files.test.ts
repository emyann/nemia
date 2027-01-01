/**
 * What the Files page asks and offers (src/lib/files.ts): its address read, what the api's list is asked for it, the choices of its Factory
 * filter, and a file as the viewer draws one. What may be done to a file is proved (`contracts/file-acts.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Product } from 'objects';
import { factoryChoices, factoryChosen, factoryPicked, fileFactsOf, filesAsked, filesSearch } from '../src/lib/files.ts';

/** A file as the list has it, of the deleted factory `from` where one is given. */
const product = (state: Product['status']['state'], from?: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Product',
    metadata: { name: 'r-1.7.0123456789abcdef', namespace: 'mill', creationTimestamp: '', resourceVersion: '1' },
    spec: { run: 'r-1', step: 'make', path: 'shots/a.png', kind: 'image', ...(from === undefined ? {} : { factory: from }) },
    status: { state, size: 9, owner: 'present' },
  }) satisfies Product;

describe('filesSearch', () => {
  test('keeps each filter it knows', () => {
    const search = { namespace: 'mill', run: 'r-1', state: 'lost', owner: 'removed' };
    assert.deepEqual(filesSearch({ ...search, other: 1 }), search);
  });
  test('REFUSED: a value outside its words, and a name that would write another term of the selector', () => {
    for (const search of [
      { state: 'open' },
      { owner: 'present' },
      { run: 'x,status.state=lost' },
      { run: 'a=b' },
      { from: 'a b' },
      { run: 7 },
    ])
      assert.deepEqual(filesSearch(search), {}, JSON.stringify(search));
  });
  test('a deleted factory wins over one there is', () => {
    assert.deepEqual(filesSearch({ namespace: 'mill', from: 'mill' }), { from: 'mill' });
  });
});

test('filesAsked: a factory there is is the namespace, a deleted one of its name a term, and no filter no selector', () => {
  assert.deepEqual(filesAsked({}), { namespace: null });
  assert.deepEqual(filesAsked({ namespace: 'mill' }), { namespace: 'mill' });
  assert.deepEqual(filesAsked({ from: 'mill' }), { namespace: null, fieldSelector: 'spec.factory=mill' });
  assert.deepEqual(filesAsked({ namespace: 'mill', run: 'r-1', state: 'kept', owner: 'removed' }), {
    namespace: 'mill',
    fieldSelector: 'spec.run=r-1,status.state=kept,status.owner=removed',
  });
});

describe('the Factory filter', () => {
  test('offers a deleted name once, beside the factory of its name there is, and the one the address asks for', () => {
    const files = [product('kept', 'mill'), product('kept', 'mill'), product('kept')];
    const labels = factoryChoices(['default', 'mill'], files, { from: 'yard' }).map(({ label }) => label);
    assert.deepEqual(labels, ['All', 'default', 'mill', 'mill (deleted)', 'yard (deleted)']);
  });
  test('stands on the choice the address asks for, which picks it back', () => {
    for (const search of [{}, { namespace: 'mill' }, { from: 'mill' }]) {
      const chosen = factoryChosen(search);
      assert.ok(factoryChoices(['mill'], [], search).some(({ id }) => id === chosen));
      assert.deepEqual(factoryPicked(chosen), { namespace: undefined, from: undefined, ...search });
    }
  });
});

test('fileFactsOf: a kept file is served from its own address, a gone one says which way it went', () => {
  const kept = fileFactsOf(product('kept'));
  assert.equal('url' in kept && kept.url, '/api/namespaces/mill/products/r-1.7.0123456789abcdef/content');
  const lost = fileFactsOf(product('lost'));
  assert.deepEqual(['url' in lost, 'state' in lost && lost.state, 'size' in lost && lost.size], [false, 'lost', 9]);
});
