/** What a failed page shows of what its servers printed (`shownOf`, e2e/served.ts). */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { shownOf } from './e2e/served.ts';

const answered = (count: number) => Array.from({ length: count }, (_, at) => `12:27:30  GET /api/daemon 200 ${at}ms`);

test('a request answered 500 is shown with the lines about it, however much was printed after', () => {
  const lines = [...answered(40), 'Error: the run was removed', '12:27:31  GET /api/runs 500 3ms', ...answered(60)];
  const shown = shownOf(lines);
  assert.ok(shown.includes('Error: the run was removed'));
  assert.ok(shown.includes('12:27:31  GET /api/runs 500 3ms'));
  assert.equal(shown.filter((line) => line === '…').length, 1);
  assert.deepEqual(shown.slice(-15), lines.slice(-15));
});

test('a time of 500 ms is no failure: the last lines alone are shown', () => {
  assert.deepEqual(shownOf([...answered(30), '12:27:31  GET /api/runs 200 500ms', ...answered(30)]), answered(30).slice(-15));
});
