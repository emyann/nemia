/**
 * The cause each problem of a workflow folder carries (`parseFolder`): its code, and its field, which names the step (objects'
 * `stepField`) and the key. The words are the refusal's own and are not asserted here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { stepField as written } from 'objects';
import { parseFolder, WorkflowError } from '../src/workflow.ts';
import { stepField } from '../src/step/step.ts';

/** The causes of the refusal `parse` throws, by code and field. */
function causesOf(parse: () => unknown) {
  try {
    parse();
  } catch (e) {
    assert.ok(e instanceof WorkflowError, String(e));
    return e.causes.map(({ reason, field }) => ({ reason, field }));
  }
  return assert.fail('the folder read, and should have been refused');
}

const step = (lines: string) => `---\nkind: step\nplace: git\n${lines}---\nDo it.\n`;

test('a key a step does not take is FieldValueNotSupported, at the step and the key, and each broken step has a cause of its own', () => {
  assert.deepEqual(
    causesOf(() =>
      parseFolder([
        ['a', step('maxAttempts: 3\n')],
        ['b', step('flavour: sweet\n')],
        ['c', step('')],
      ]),
    ),
    [
      { reason: 'FieldValueNotSupported', field: 'steps[a].maxAttempts' },
      { reason: 'FieldValueNotSupported', field: 'steps[b].flavour' },
    ],
  );
});

test('a step name with a dot is kept whole in its field, and a key needed and left out is FieldValueRequired', () => {
  assert.deepEqual(
    causesOf(() => parseFolder([['review.v2', '---\nkind: step\nplace: git\n---\n']])),
    [{ reason: 'FieldValueRequired', field: 'steps[review.v2]' }],
  );
});

test('steps that wait on each other are one cause for each step, at its after', () => {
  assert.deepEqual(
    causesOf(() =>
      parseFolder([
        ['a', step('after: b\n')],
        ['b', step('after: a\n')],
      ]),
    ),
    [
      { reason: 'FieldValueInvalid', field: 'steps[a].after' },
      { reason: 'FieldValueInvalid', field: 'steps[b].after' },
    ],
  );
});

test('the field the orchestrator writes is the one objects spells, which the board reads back', () => {
  for (const [step, key] of [
    ['plan', undefined],
    ['review.v2', 'model'],
    ['a b', 'after'],
  ] as const) {
    assert.equal(stepField(step, key), written(step, key));
  }
});
