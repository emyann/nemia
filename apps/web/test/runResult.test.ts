/**
 * The run's result box (src/lib/runResult.ts): the steps it reads off the run's view, final where nothing comes after them on the graph,
 * and the law of `resultOf` its contract holds out (what is drawn as given is exactly the final steps the run will run: a filter's result,
 * which tsverify 0.9.0 does not prove whole), held here on runs longer than its search side's four steps.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { resultOf, resultStepsOf, runEndOf, standsOf } from '../src/lib/runResult.ts';
import { coded, detail, step } from './run.fixture.ts';

test('resultStepsOf: final where no after or route edge leaves the step, a loop back aside; where it stands; whether its try gave', () => {
  const view = detail({
    holding: null,
    graph: {
      roots: ['implement'],
      edges: [
        { from: 'implement', to: 'review', kind: 'after' },
        { from: 'review', to: 'implement', kind: 'loop', rounds: 3 },
      ],
      nodes: [
        { name: 'implement', kind: 'step' },
        { name: 'review', kind: 'step' },
      ],
    },
    steps: [step(), step({ name: 'review', ...coded('awaiting approval'), closeout: null })],
  });
  assert.deepEqual(resultStepsOf(view), [
    { name: 'implement', final: false, stands: 'yours', gave: true },
    { name: 'review', final: true, stands: 'yours', gave: false },
  ]);
  assert.deepEqual(resultOf(resultStepsOf(view)), { kind: 'stands', why: 'yours', step: 'implement' });
});

test('standsOf: done, skipped, waiting on you, failed, at work, paused, else to come', () => {
  assert.deepEqual(
    (['verified', 'skipped', 'awaiting-approval', 'failed', 'working', 'checking', 'paused', 'failed-check', 'waiting'] as const).map(
      standsOf,
    ),
    ['done', 'skipped', 'yours', 'failed', 'working', 'working', 'paused', 'yours', 'toCome'],
  );
});

test('a run whose only unsettled step is parked by the pause reads as paused, linked to it', () => {
  const steps = [
    { name: 'implement', final: false, stands: 'done', gave: true },
    { name: 'theme', final: true, stands: 'paused', gave: false },
  ] as const;
  assert.deepEqual(resultOf(steps), { kind: 'stands', why: 'paused', step: 'theme' });
});

test('what the box draws as given is exactly the final steps the run will run, in its order, past four steps', () => {
  const steps = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name, i) => ({
    name,
    final: i % 2 === 0,
    stands: i === 2 ? ('skipped' as const) : ('done' as const),
    gave: true,
  }));
  assert.deepEqual(resultOf(steps), { kind: 'gave', steps: ['a', 'e', 'g'] });
});

test('resultStepsOf: a done final step whose closeout said only its summary gave, so the box draws it', () => {
  const view = detail({
    holding: null,
    graph: { roots: ['land'], edges: [], nodes: [{ name: 'land', kind: 'step' }] },
    steps: [
      step({
        name: 'land',
        ...coded('verified ✓'),
        closeout: { ...step().closeout!, summary: 'Merged as 1a2b3c.', output: {}, artifacts: [], values: [] },
      }),
    ],
  });
  assert.deepEqual(
    resultStepsOf(view).map((s) => [s.stands, s.gave]),
    [['done', true]],
  );
  assert.deepEqual(resultOf(resultStepsOf(view)), { kind: 'gave', steps: ['land'] });
});

test('runEndOf: called off by its status or its moment, ended once its status ends a run, else none', () => {
  assert.deepEqual(
    [
      runEndOf({ status: 'cancelled', cancelledAt: null }),
      runEndOf({ status: 'running', cancelledAt: '2026-09-30T06:00:00.000Z' }),
      runEndOf({ status: 'succeeded', cancelledAt: null }),
      runEndOf({ status: 'failed', cancelledAt: null }),
      runEndOf({ status: 'running', cancelledAt: null }),
      runEndOf({ status: 'awaiting approval', cancelledAt: null }),
    ],
    ['calledOff', 'calledOff', 'ended', 'ended', null, null],
  );
});

/** A routed run that ended on its workflow node: plan, then a condition the table answered, then `handoff`, which sent a card. */
const routedRun = () =>
  detail({
    holding: null,
    graph: {
      roots: ['plan'],
      edges: [
        { from: 'plan', to: 'triage', kind: 'after' },
        { from: 'triage', to: 'handoff', kind: 'route', route: 'web' },
      ],
      nodes: [
        { name: 'plan', kind: 'step' },
        { name: 'triage', kind: 'condition' },
        { name: 'handoff', kind: 'workflow', workflow: 'dev' },
      ],
    },
    steps: [
      step({ name: 'plan', ...coded('verified ✓') }),
      step({ name: 'triage', ...coded('succeeded'), message: 'routed: web', closeout: null }),
      step({
        name: 'handoff',
        phase: 'succeeded',
        reason: 'Sent',
        on: null,
        via: null,
        verdict: null,
        message: 'sent → r-1-handoff',
        closeout: null,
      }),
    ],
  });

test('resultStepsOf: a node that runs no session gave what it did, so a routed run ending on its workflow node gave the card it sent', () => {
  assert.deepEqual(
    resultStepsOf(routedRun()).map((s) => [s.name, s.final, s.stands, s.gave]),
    [
      ['plan', false, 'done', true],
      ['triage', false, 'done', true],
      ['handoff', true, 'done', true],
    ],
  );
  assert.deepEqual(resultOf(resultStepsOf(routedRun())), { kind: 'gave', steps: ['handoff'] });
});
