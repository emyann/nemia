/**
 * Which steps an ask that waits is laid on (`asksLaid`). Whether it waits is proved (contracts/pending-ask.contract.ts); the rows it is
 * read from are the api's story (apps/api/src/asks/pending.test.ts).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { RunStepStatus } from 'objects';
import { asksLaid, type AskRead } from './pending-ask.ts';

const step = (name: string, over: object = {}) => {
  const made = { name, phase: 'waiting', reason: 'AwaitingAnswer', gate: null, current: { try: 1, round: 1 }, ...over };
  return made as unknown as RunStepStatus;
};

/** A loop out of rounds at `review`, the step it goes back to done, a failed step that sends back to it, a gate, and one beside them. */
const steps = [
  step('build', { phase: 'succeeded', reason: 'Completed' }),
  step('review', { phase: 'failed', reason: 'AwaitingRound' }),
  step('land', {
    phase: 'failed',
    reason: 'CheckFailed',
    check: { blocker: { remedies: [{ acts: [{ command: 'refresh', args: { step: { value: 'review' } } }] }] } },
  }),
  step('gate', { reason: 'AwaitingApproval', gate: { awaiting: true, approval: null } }),
  step('beside'),
];

const ask = (name: string, over: Partial<AskRead> = {}) =>
  ({ name, spent: 0, at: '2026-12-25T10:00:00.000Z', loop: null, gate: null, ...over }) satisfies AskRead;

const rows: { of: string; asks: AskRead[]; laid: Record<string, string> }[] = [
  { of: 'a try is laid on its step alone', asks: [ask('retry-beside-2')], laid: { beside: 'retry' } },
  { of: 'an acceptance, on the loop out of rounds', asks: [ask('accept-review-1')], laid: { review: 'approve' } },
  {
    of: 'a round, on the loop and the step that sends back to it',
    asks: [ask('round-review-2')],
    laid: { review: 'round', land: 'round' },
  },
  {
    of: 'a merge, on the loop, what sends back to it and the gate it answers, and not on the step done it goes to',
    asks: [ask('merge-build-2', { loop: 'review', gate: 'gate' })],
    laid: { review: 'merge', land: 'merge', gate: 'merge' },
  },
  {
    of: 'the last asked of two',
    asks: [ask('retry-land-2', { at: '2026-12-25T10:01:00.000Z' }), ask('round-review-2')],
    laid: { review: 'round', land: 'retry' },
  },
  { of: 'a row that says no time, which no pass honours, on none', asks: [ask('retry-beside-2', { at: null })], laid: {} },
  { of: 'an ask of a step the run has not, or of no act, on none', asks: [ask('retry-gone-2'), ask('route-gate-2')], laid: {} },
];

test.each(rows)('$of', ({ asks, laid }) => {
  const read = asksLaid(steps, { asks, filed: {} });
  assert.deepEqual(Object.fromEntries(read.flatMap((s) => (s.pendingAsk === undefined ? [] : [[s.name, s.pendingAsk.act]]))), laid);
});
