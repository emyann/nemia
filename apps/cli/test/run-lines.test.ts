/**
 * `runLines`: the step line of a run says `needs-human: <words>` for a step whose codes say its session awaits an answer
 * (`reason` `AwaitingAnswer`, `via` `session`, `waitingFor` set), whatever its message says; any other step says its message.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Run } from 'objects';
import { runLines } from '../src/reads/run-lines.ts';

/** A run with one step, its codes and message as given. */
const runWith = (step: Record<string, unknown>) =>
  ({
    metadata: { name: 'r-1', labels: {} },
    spec: { brief: 'Cache the views' },
    status: {
      waitingOnYouWords: [],
      holding: null,
      steps: [
        {
          name: 'build',
          branch: null,
          note: null,
          spent: null,
          denied: null,
          waitingFor: null,
          attempts: { count: 0, latest: null },
          ...step,
        },
      ],
    },
  }) as unknown as Run;

const stepLine = (run: Run) => runLines(run, { showLabels: false, columns: [] } as never).find((line) => line.includes('build')) ?? '';

test('a step at AwaitingAnswer by session says needs-human and what it waits for, though its message does not start so', () => {
  const run = runWith({
    message: 'working',
    reason: 'AwaitingAnswer',
    via: 'session',
    waitingFor: { words: 'a permission', advice: 'answer it' },
  });
  assert.ok(stepLine(run).includes('needs-human: a permission'), stepLine(run));
  assert.ok(!stepLine(run).includes('working'), stepLine(run));
});

test('the same step and waitingFor at Running says its message as it is', () => {
  const run = runWith({
    message: 'working',
    reason: 'Running',
    via: 'session',
    waitingFor: { words: 'a permission', advice: 'answer it' },
  });
  assert.ok(stepLine(run).includes('working'), stepLine(run));
  assert.ok(!stepLine(run).includes('needs-human'), stepLine(run));
});

test('a step whose current try signed off is followed by its sign-off line; one with none prints no such line', () => {
  const asked = { showLabels: false, columns: [] } as never;
  const signed = runLines(runWith({ message: 'done', current: { summary: 'Cut the cache' } }), asked);
  const at = signed.findIndex((line) => line.includes('build'));
  assert.equal(signed[at + 1]?.trim(), 'Cut the cache');
  assert.equal(signed[at + 1]?.indexOf('Cut'), signed[at]?.indexOf('done'), 'it starts under the step word');
  for (const current of [null, { summary: null }]) {
    assert.equal(runLines(runWith({ message: 'done', current }), asked).length, 2, 'the head and the step, nothing more');
  }
});
