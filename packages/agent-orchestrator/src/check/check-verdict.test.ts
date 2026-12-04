/**
 * A check's verdict reads one way everywhere: over every way its task settles, with and without an exit code, `nemia get runs`' listing,
 * `nemia stats` and the meter (`checkEndingOfView`) and the tick (`refusedCheck`) agree.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { refusedCheck } from '../record/record.ts';
import { phaseOfView } from '../views/views-words.ts';
import { attemptVerdict, checkEnding, checkEndingOfView, checkVerdictOf } from './check.ts';
import { listing, run, step } from '../../test/assessed.ts';

type Settle = 'succeeded' | 'failed' | 'stopped' | null;
type Attempt = { exitCode?: number | null; reason: 'harness' | 'operator' | 'deadline' };

const SETTLES: readonly Settle[] = ['succeeded', 'failed', 'stopped', null];
const ATTEMPTS: readonly (Attempt | undefined)[] = [
  undefined,
  { exitCode: 0, reason: 'harness' },
  { exitCode: 1, reason: 'harness' },
  { exitCode: 1, reason: 'operator' },
  { exitCode: 1, reason: 'deadline' },
  { exitCode: null, reason: 'harness' },
];

const viewOf = (settled: Settle, attempt: Attempt | undefined) => ({
  phase: settled ?? ('working' as const),
  state: {
    brief: 'npm test',
    settled,
    attempts: attempt
      ? [
          {
            startedAt: '2026-10-06T10:00:00.000Z',
            spawnedAt: '2026-10-06T10:00:00.000Z',
            endedAt: '2026-10-06T10:01:00.000Z',
            usage: { inputTokens: 0, outputTokens: 0 },
            ended: settled,
            ...attempt,
          },
        ]
      : [],
  },
});

describe("a check's verdict: one table for the listing, the stats, the meter and the tick", () => {
  test('every settle of its task, with and without an exit code, reads the same everywhere', () => {
    for (const settled of SETTLES) {
      for (const attempt of ATTEMPTS) {
        const where = `${settled} / ${JSON.stringify(attempt)}`;
        const view = viewOf(settled, attempt);
        const phase = phaseOfView(view);
        const verdict = attemptVerdict(attempt);
        const table = checkVerdictOf(phase, verdict);
        const ending = checkEndingOfView(view);
        const ticks = refusedCheck(phase, verdict);

        assert.equal(ending, checkEnding(phase, verdict), where);
        assert.equal(table.result === 'failed', ticks, `failed exactly when the tick refuses it: ${where}`);
        assert.equal(ending === 'refused', ticks, `the stats and the meter say refused exactly then: ${where}`);
        assert.equal(ending === 'passed', table.result === 'passed', where);
        if (table.result !== 'failed' && table.result !== 'passed') assert.equal(table.exit, null, where);
        if (table.result === 'failed') assert.equal(table.exit, verdict, where);

        if (settled === null) continue;
        const l = listing({
          steps: [{ ...step('implement'), check: 'npm test' }],
          run: run({}, { steps: { implement: { taskId: 't1', check: { taskId: 'c1' } } } }),
          phaseOf: (id) => (id === 't1' ? 'succeeded' : phase),
          closeoutOf: () => ({ outcome: 'done', summary: 'done', artifacts: [] }),
          askedCloseout: () => false,
          verdictOf: () => verdict,
        });
        assert.deepEqual(l.steps[0].verdict, table, `the listing reads the table: ${where}`);
      }
    }
  });
  test('a check stopped with an exit code is no verdict on the work, as the tick reads it', () => {
    assert.deepEqual(checkVerdictOf('stopped', 1), { result: 'unfinished', exit: null });
    assert.equal(checkEnding('stopped', 0), 'unfinished');
    assert.equal(refusedCheck('stopped', 1), false);
  });
  test('a check that ran to its end with a code refused, and one that gave none did not finish', () => {
    assert.deepEqual(checkVerdictOf('failed', 2), { result: 'failed', exit: 2 });
    assert.equal(checkEnding('failed', 2), 'refused');
    assert.equal(checkEnding('failed', 'unfinished'), 'unfinished');
    assert.equal(checkEnding('succeeded', 'unfinished'), 'passed');
  });
});
