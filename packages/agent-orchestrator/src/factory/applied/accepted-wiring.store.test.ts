import assert from 'node:assert/strict';
import { test } from 'vitest';
import { acceptedInto } from './accepted-wiring.store.ts';

test('a render of a factory that accepts no start is the render itself, so its digest is what it was', () => {
  const render = { entries: [{ path: 'factory.json', bytes: Buffer.from('{}\n') }] };
  assert.equal(acceptedInto(render, undefined), render);
  assert.equal(acceptedInto(render, []), render);
});
