/** The refusal of a place no library writer takes: `Invalid`, naming the kind of the folder, and the field the caller gave. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Invalid } from '../refusal/refusal.ts';
import { yoursOrRefused } from './yours.ts';

/** The details of the refusal `act` throws. */
const detailsOf = (act: () => unknown) => {
  try {
    act();
  } catch (err) {
    assert.ok(err instanceof Invalid, String(err));
    return err.details;
  }
  return assert.fail('no refusal');
};

test('REFUSED: a place that is none names the kind of the folder and the field `from`; a user place with a factory names `factory`', () => {
  assert.deepEqual(
    detailsOf(() => yoursOrRefused('nemia apply', 'agents', 'elsewhere', 'scout', '/repo', '/home')),
    {
      kind: 'Agent',
      name: 'scout',
      causes: [{ reason: 'FieldValueNotSupported', field: 'from' }],
    },
  );
  assert.deepEqual(
    detailsOf(() => yoursOrRefused('nemia apply', 'skills', 'elsewhere', null, '/repo', '/home')),
    {
      kind: 'Skill',
      causes: [{ reason: 'FieldValueNotSupported', field: 'from' }],
    },
  );
  const target = { factory: 'dev', treeOf: () => '/tree' };
  assert.deepEqual(detailsOf(() => yoursOrRefused('nemia apply', 'workflows', 'user', 'flow', '/repo', '/home', target))?.causes, [
    { reason: 'FieldValueNotSupported', field: 'factory' },
  ]);
});
