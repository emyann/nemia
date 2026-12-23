/**
 * A read narrowed to some of its keys (`src/keys-asked.ts`), past what `contracts/key-standing.contract.ts` proves of one key: the walk
 * of an answer through its lists, the names kept beside a row, and a key judged against the Schemas of a run and of a step.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { keysPicked, keysWith, keyUnknown } from '../src/keys-asked.ts';
import { Run } from '../src/run.ts';
import { StepRead } from '../src/step-api.ts';

const ANSWER = {
  metadata: { name: 'r-1' },
  status: {
    phase: 'running',
    steps: [
      { name: 'build', check: { state: 'passed' }, cost: 2 },
      { name: 'land', check: null, cost: 0 },
    ],
  },
};

describe('an answer cut to the keys asked', () => {
  test('a key is picked through a list, each row with its name beside it', () => {
    assert.deepEqual(keysPicked(ANSWER, keysWith(['status.steps.check'], ['status.steps.name', 'metadata.name'])), {
      status: {
        steps: [
          { name: 'build', check: { state: 'passed' } },
          { name: 'land', check: null },
        ],
      },
    });
  });
  test('a key asked is kept with all it holds, and one the answer has not is left out', () => {
    assert.deepEqual(keysPicked(ANSWER, keysWith(['metadata', 'status.reason'], [])), { metadata: { name: 'r-1' }, status: {} });
  });
});

describe('a key judged against the Schema of its answer', () => {
  test('a key of a run and of a step is one, through a list, a union with null, a record and a value of any shape', () => {
    for (const key of ['status.phase', 'status.steps.check.verdict', 'spec.steps.name', 'metadata.labels.team.example/stage'])
      assert.equal(keyUnknown(Run, key), undefined, key);
    for (const key of ['tries.checks', 'tries.closeout.summary', 'tries.closeout.output.plan', 'tries.closeout.raw.body'])
      assert.equal(keyUnknown(StepRead, key), undefined, key);
  });
  test('REFUSED: a key misspelled, one under a text, an empty part, and a name every object inherits, each saying where it left', () => {
    assert.equal(keyUnknown(Run, 'status.fase')?.above, 'status');
    assert.ok(keyUnknown(Run, 'status.fase')?.takes.includes('steps'), 'the keys of that level');
    assert.deepEqual(keyUnknown(Run, 'metadata.name.first'), { above: 'metadata.name', takes: [] });
    assert.equal(keyUnknown(StepRead, 'tries..check')?.above, 'tries');
    assert.equal(keyUnknown(StepRead, 'constructor')?.above, '');
  });
});
