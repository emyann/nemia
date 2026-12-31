/**
 * The one pattern written twice: a pure reader loads no module of objects, so the name a reference takes is held equal to a Secret's
 * own.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { SECRET_NAME } from 'objects';
import { REFERENCE_NAME } from './reference.ts';

test('a reference takes the names a Secret and its keys have', () => {
  assert.equal(REFERENCE_NAME.source, SECRET_NAME.source);
  assert.equal(REFERENCE_NAME.flags, SECRET_NAME.flags);
});
