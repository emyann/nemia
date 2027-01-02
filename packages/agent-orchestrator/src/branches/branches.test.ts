/**
 * Which branches are a run's result (`resultBranchesOf`): its last steps' own, or, behind a node that runs no session and has none, those
 * of the nearest steps before it; and, past a command that waited on several lines of work, those of the lines its branch does not hold.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { resultBranchesOf, resultSteps } from './branches.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

const step = (name: string, after: string[] = [], kind: StepSpec['kind'] = 'step') => ({ name, kind, after, body: '' }) as StepSpec;

/** A run whose record has each step named with the branch given and the workspace it is checked out in, or neither. */
const ran = (branches: Record<string, string | undefined>) =>
  ({
    steps: Object.fromEntries(
      Object.entries(branches).map(([name, branch]) => [name, { taskId: null, branch, workspace: branch && `/worktrees/${branch}` }]),
    ),
  }) as unknown as Run;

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

describe("a command after several lines of work, its record on the first one's branch", () => {
  const command = (name: string, after: string[]) => ({ ...step(name, after, 'command'), run: 'true' });
  const two = [step('one'), step('two'), command('tidy', ['one', 'two'])];
  const on = { one: 'a', two: 'b', tidy: 'a' };
  for (const [name, more, branches, result] of [
    ['last, it gives the branch of each', [], {}, ['a', 'b']],
    ['so does a wait after it, on its branch', [step('land', ['tidy'], 'wait')], { land: 'a' }, ['a', 'b']],
    ['so does a command after it', [command('more', ['tidy'])], { more: 'a' }, ['a', 'b']],
    ['a session after it holds the first line alone', [step('next', ['tidy'])], { next: 'a' }, ['a', 'b']],
    ['a session that merges both lines after it gives its own', [step('all', ['tidy', 'two'])], { all: 'c' }, ['c']],
    [
      'so does one that merges the other line through a fork of it',
      [step('side', ['two']), step('all', ['tidy', 'side'])],
      { side: 'd', all: 'c' },
      ['c'],
    ],
    [
      'and through a fork of that fork',
      [step('side', ['two']), step('further', ['side']), step('all', ['tidy', 'further'])],
      { side: 'd', further: 'e', all: 'c' },
      ['c'],
    ],
    [
      'and through a fork of it cut behind a wait',
      [step('pause', ['two'], 'wait'), step('side', ['pause']), step('all', ['tidy', 'side'])],
      { pause: 'b', side: 'd', all: 'c' },
      ['c'],
    ],
    [
      'a command on a fork of the other line gives the first line and the fork',
      [step('side', ['two']), command('last', ['side', 'tidy'])],
      { side: 'd', last: 'd' },
      ['d', 'a'],
    ],
    ['a fork never cut holds nothing', [step('side', ['two']), step('all', ['tidy', 'side'])], { all: 'c' }, ['c', 'b']],
    [
      'a fork cut beside a command that works on the other line does not hold what that command wrote',
      [command('late', ['two']), step('side', ['two']), command('both', ['one', 'late']), step('all', ['both', 'side', 'tidy'])],
      { late: 'b', side: 'd', both: 'a', all: 'c' },
      ['c', 'b'],
    ],
    [
      'nor where a wait stands between that command and the next',
      [
        command('late', ['two']),
        step('side', ['two']),
        step('pause', ['two', 'late'], 'wait'),
        command('both', ['one', 'pause']),
        step('all', ['both', 'side', 'tidy']),
      ],
      { late: 'b', side: 'd', pause: 'b', both: 'a', all: 'c' },
      ['c', 'b'],
    ],
  ] as const)
    test(name, () => assert.deepEqual(resultBranchesOf(ran({ ...on, ...branches }), [...two, ...more]), result));
});

test('a wait after two sessions, on the branch of the first, gives that one as before', () =>
  assert.deepEqual(
    resultBranchesOf(ran({ one: 'a', two: 'b', land: 'a' }), [step('one'), step('two'), step('land', ['one', 'two'], 'wait')]),
    ['a'],
  ));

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
