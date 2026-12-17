/**
 * What contracts/step-edit.contract.ts leaves to a test: the sort `problemsPlaced` leans on, held on real problems (`brokenOn`), and the
 * law the solver runs out of work on (each problem drawn once, none twice), held on an example with two problems of one line.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { brokenOn } from '@emyann/tsverify';
import { byLineOf, type Problem } from '../contracts/step-edit.contract.ts';
import { byLine } from '../src/lib/byLine.ts';
import { problemOf, problemsPlaced } from '../src/lib/stepEdit.ts';

const problem = (step: string | null, line: number | null, message: string) =>
  ({ step, key: null, line, column: null, reason: 'FieldValueInvalid', message }) satisfies Problem;

describe('the problems of a check on the file', () => {
  test('the sort holds what the contract assumes of it', () => {
    const problems = [problem('a', 9, 'x'), problem('a', 2, 'y'), problem('a', 2, 'z'), problem('a', null, 'w')];
    assert.deepEqual(brokenOn(byLineOf, [[problems]]), []);
    assert.deepEqual(
      byLine(problems).map((p) => p.message),
      ['w', 'y', 'z', 'x'],
    );
  });

  test('every problem is drawn once, two of one line and one of another step among them', () => {
    const problems = [problem('a', 3, 'x'), problem('a', 3, 'y'), problem('b', 3, 'z'), problem('a', 40, 'far')];
    const { placed, above } = problemsPlaced(problems, 'a', 10);
    assert.equal(placed.length + above.length, problems.length);
    assert.deepEqual(
      placed.map((p) => p.message),
      ['x', 'y'],
    );
  });

  test("a cause with no field is the edited step's, and one of another step names it", () => {
    assert.equal(problemOf({ reason: 'FieldValueInvalid', message: 'm', line: 2 }, 'a').step, 'a');
    assert.equal(problemOf({ reason: 'FieldValueInvalid', field: 'steps[b].retry' }, 'a').step, 'b');
    assert.equal(problemOf({ reason: 'FieldValueInvalid', field: 'steps[b].retry' }, 'a').key, 'retry');
  });
});
