/**
 * Which branches are a run's result (`resultBranchesOf`): its last steps' own, or, behind a node that runs no session and has none, those
 * of the nearest steps before it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { resultBranchesOf, resultSteps } from './branches.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

const step = (name: string, after: string[] = [], kind: StepSpec['kind'] = 'step') => ({ name, kind, after, body: '' }) as StepSpec;

/** A run whose record has each step named with the branch given, or none. */
const ran = (branches: Record<string, string | undefined>) =>
  ({ steps: Object.fromEntries(Object.entries(branches).map(([name, branch]) => [name, { taskId: null, branch }])) }) as unknown as Run;

test("a last step's own branch is the result", () =>
  assert.deepEqual(resultBranchesOf(ran({ work: 'a', review: 'b' }), [step('work'), step('review', ['work'])]), ['b']));

test('a landing behind a card with no branch gives the branch of the work before them', () => {
  const steps = [step('work'), step('review', ['work']), step('cards', ['review'], 'card'), step('land', ['cards'], 'wait')];
  assert.deepEqual(resultBranchesOf(ran({ work: 'a', review: 'a', cards: undefined, land: undefined }), steps), ['a']);
  assert.deepEqual(resultBranchesOf(ran({ work: 'a', review: 'a' }), steps), ['a'], 'before either is on the record too');
});

test('a landing behind two lines of work gives both, each once', () => {
  const steps = [step('one'), step('two'), step('land', ['one', 'two'], 'wait'), step('tell', ['two'], 'card')];
  assert.deepEqual(resultBranchesOf(ran({ one: 'a', two: 'b' }), steps), ['a', 'b']);
});

test('REFUSED: a last session step with no branch yet does not pass for the work before it', () =>
  assert.deepEqual(resultBranchesOf(ran({ work: 'a' }), [step('work'), step('review', ['work'])]), []));

test("a split a join follows is not where its run ends: the last steps are the result, and without the join what the split's condition read", () => {
  const next = { ...step('next', ['review'], 'condition'), consumes: ['work'], routes: { cut: ['ship'] } } as StepSpec;
  const steps = [{ ...step('work'), produces: 'work' }, step('review', ['work']), next, step('ship', ['next'], 'workflow')] as StepSpec[];
  const sent = { steps: { ship: { taskId: null, sent: { runs: [] } } } } as unknown as Run;
  const names = (of: StepSpec[]) => resultSteps(of, sent).map((s) => s.name);
  assert.deepEqual(names(steps), ['work']);
  assert.deepEqual(names([...steps, step('gather', ['ship'], 'join'), step('judge', ['gather'])]), ['judge']);
});
