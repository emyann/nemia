/**
 * The latest day an agent was edited on (src/lib/statsAgents.ts): the one law of `editedOnOf` that the contract leaves to this test,
 * since tsverify 0.9 reads no order of two strings.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { editedOnOf } from '../src/lib/statsAgents.ts';

/** A mark of a change to an agent or a skill on a day. */
const mark = (day: string, name: string, kind: 'agent' | 'skill' = 'agent') => ({ day, kind, name, run: 'r', since: 's' }) as const;

test('editedOnOf: the latest day of the agent, whatever the order of the marks', () => {
  assert.equal(
    editedOnOf([mark('2026-12-07', 'interviewer'), mark('2026-12-09', 'interviewer'), mark('2026-12-08', 'interviewer')], 'interviewer'),
    '2026-12-09',
  );
});

test('editedOnOf: the marks of another agent, and of a skill of the same name, are left out', () => {
  assert.equal(
    editedOnOf(
      [mark('2026-12-09', 'implementer'), mark('2026-12-10', 'interviewer', 'skill'), mark('2026-12-07', 'interviewer')],
      'interviewer',
    ),
    '2026-12-07',
  );
});
