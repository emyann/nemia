/** The shape of a remedy as it is written (`src/remedy.ts`): what its Schema refuses, so that none is kept that is no way out. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { Remedies, remediesTyped } from 'objects';

const ACT = { command: 'retry', args: { runId: { value: 'r-1' }, step: { value: 'a' } } };
const taken = (remedy: unknown) => Schema.is(Remedies)([remedy]);

test('a remedy is commands or a hint, whole, and never both', () => {
  assert.equal(taken({ name: 'Try again', acts: [ACT] }), true);
  assert.equal(taken({ name: 'Free the disk', hint: 'Delete what is not needed.', link: 'https://example.com/disk' }), true);
  const refused: Readonly<Record<string, unknown>> = {
    'no command': { name: 'Try again', acts: [] },
    both: { name: 'Try again', acts: [ACT], hint: 'Try again.' },
    neither: { name: 'Try again' },
    'a name of two lines': { name: 'Try\nagain', acts: [ACT] },
    'an empty choice': { name: 'Try again', acts: [{ ...ACT, args: { step: { choice: [] } } }] },
    'an argument of two kinds': { name: 'Try again', acts: [{ ...ACT, args: { step: { value: 'a', open: 'step' } } }] },
    'an open word with a bracket': { name: 'Try again', acts: [{ ...ACT, args: { step: { open: '<step>' } } }] },
    'a bracket ahead of an open word': { name: 'Try again', acts: [{ ...ACT, args: { step: { open: 'step', before: '<a>=' } } }] },
    'a link that runs': { name: 'Look', hint: 'Look.', link: 'javascript:alert(1)' },
  };
  for (const [name, remedy] of Object.entries(refused)) assert.equal(taken(remedy), false, name);
});

test('remedies typed as JSON are read whole, or not at all', () => {
  assert.deepEqual(remediesTyped(JSON.stringify([{ name: 'Try again', acts: [ACT] }])), [{ name: 'Try again', acts: [ACT] }]);
  for (const text of ['[]', '{', '"a"', '[{"name":"x"}]']) assert.equal(remediesTyped(text), undefined, text);
});
