/**
 * A read narrowed to some of its keys (`src/keys-asked.ts`), past what `contracts/key-standing.contract.ts` proves of one key: the walk
 * of an answer through its lists, the names kept beside a row, a key judged against the Schemas of a run and of a step, and one judged
 * against the answer where its names are their writer's.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { keysPicked, keysWith, keyUnheld, keyUnknown } from '../src/keys-asked.ts';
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

describe('a key judged against the answer, under a record whose names are its writer’s', () => {
  const read = {
    tries: [
      { closeout: null },
      { closeout: { output: { goal: 'Ask.', open: [{ title: 'How?' }], parts: [] } } },
      { closeout: { output: { plan: null } } },
    ],
  };
  const run = { metadata: { name: 'r-1', labels: { 'team.example/stage': 'build' } } };
  test('taken: a name one of the tries holds, a path through a list, under an empty list or under null, a name with dots, and a key the Schema says', () => {
    for (const key of ['goal', 'plan', 'open.title', 'parts.name', 'plan.step'])
      assert.equal(keyUnheld(StepRead, read, `tries.closeout.output.${key}`), undefined, key);
    for (const key of ['metadata.labels.team.example/stage', 'metadata.labels', 'status.reason'])
      assert.equal(keyUnheld(Run, run, key), undefined, key);
    assert.equal(keyUnheld(StepRead, { tries: [{ closeout: null }] }, 'tries.closeout.output.goal'), undefined, 'no closeout to judge by');
  });
  test('REFUSED: a name none of the tries holds, one beneath a name they do, one under a text, and an absent label, each naming those held', () => {
    const output = 'tries.closeout.output';
    assert.deepEqual(keyUnheld(StepRead, read, `${output}.questions`), { above: output, takes: ['goal', 'open', 'parts', 'plan'] });
    assert.deepEqual(keyUnheld(StepRead, read, `${output}.open.name`), { above: `${output}.open`, takes: ['title'] });
    assert.deepEqual(keyUnheld(StepRead, read, `${output}.goal.first`), { above: `${output}.goal`, takes: [] });
    assert.deepEqual(keyUnheld(Run, run, 'metadata.labels.team'), { above: 'metadata.labels', takes: ['team.example/stage'] });
  });
});
