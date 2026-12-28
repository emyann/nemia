/** The wiring of a view's context (`viewContextOf`): which facts of a run and a step it is told by, beside the laws of `viewStandOf`. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CHOICE, CHOICE_GRAPH, choiceAt } from '../.storybook/fixtures/nodes.ts';
import { conditionCheck } from '../.storybook/fixtures/steps.ts';
import { atGate, closeoutSaying, threeTries } from './markup.fixture.ts';
import { conditionsShownOf, routeShownOf } from '../src/lib/nodeFacts.ts';
import type { RunDetail, StepView } from '../src/lib/runView.ts';
import { viewContextOf } from '../src/lib/viewContext.ts';

const GATE = {
  awaiting: true,
  approval: { try: 2, at: '2026-09-13T00:00:00.000Z', message: null },
  budgets: { from: 'approved', steps: [], said: '', spent: { usd: 0, said: '' }, rest: { usd: 0, uncapped: [] } },
  changes: [],
} satisfies NonNullable<StepView['gate']>;

/** A run whose one step is at its gate, `over` and `run` as its story has them. */
const heldAt = (over: Partial<StepView> = {}, run: Partial<RunDetail> = {}) =>
  atGate({ closeout: closeoutSaying('Done.'), gate: GATE, stepAsks: [], ...over }, run);

/** The context of that step. */
const contextOf = (over: Partial<StepView> = {}, run: Partial<RunDetail> = {}, holder: 'yes' | 'no' = 'yes') => {
  const at = heldAt(over, run);
  return viewContextOf({ run: at, step: at.steps[0], holder, taken: false, draft: {}, onDraft: () => {}, readAll: null });
};

test("a closeout is open while its gate waits on the person, and only its gate's holder may answer it", () => {
  const theirs = contextOf();
  assert.equal(theirs.state, 'open');
  assert.notEqual(theirs.does.answer, null);
  const another = contextOf({}, {}, 'no');
  assert.equal(another.state, 'open');
  assert.equal(another.does.answer, null, 'nothing writes an answer that is not theirs');
});

test('a gate whose answer is sent, or whose run is called off, is not open', () => {
  assert.equal(contextOf({ pendingAsk: 'approve' } as unknown as Partial<StepView>).state, 'settled');
  assert.equal(contextOf({}, { cancelledAt: '2026-09-13T00:00:00.000Z' }).state, 'settled');
});

test('a step that signed off blocked is open, and its view answers nothing: its form does', () => {
  const blocked = { approve: null, reason: 'AwaitingAnswer' } satisfies Partial<StepView>;
  const context = contextOf(blocked, { waitingOnYou: [] });
  assert.equal(context.state, 'open');
  assert.equal(context.does.answer, null);
  assert.equal(contextOf(blocked, { waitingOnYou: [], cancelledAt: '2026-09-13T00:00:00.000Z' }).state, 'settled');
});

test("an older try is told nothing of the standing try's gate: no budgets, no changes, no asks, no approval", () => {
  const standing = contextOf().data;
  assert.deepEqual([standing.budgets, standing.changes, standing.asks, standing.given], [GATE.budgets, [], [], GATE.approval]);
  const older = contextOf({ tries: threeTries, shown: 1, current: threeTries.find((one) => one.current) } as Partial<StepView>);
  assert.equal(older.state, 'superseded');
  const { budgets, changes, asks, given } = older.data;
  assert.deepEqual([budgets, changes, asks, given], [null, null, null, null]);
});

test("a condition's route is told on the try that stands, and not on an earlier one, whose route is not served", () => {
  const took = choiceAt({ kind: 'took', route: 'small', by: 'table' });
  const told = (over: Partial<StepView>) => {
    const run = heldAt({ ...took, ...over }, { graph: CHOICE_GRAPH });
    return routeShownOf(run, run.steps[0]);
  };
  assert.equal(told({})?.said, took.route);
  assert.equal(took.name, CHOICE);
  assert.equal(told({ tries: threeTries, shown: 1 }), null);
});

test("an earlier try's conditions are that try's own, and offer nothing to write by hand", () => {
  const byHand = { reason: 'Down', program: 'watch', message: 'it is down', command: 'nemia condition r-1 land publish ci' } as const;
  const checks = [conditionCheck('ci', 'Unknown', { reason: 'Running', message: 'at work', byHand })];
  const failed = [conditionCheck('ci', 'False', { reason: 'Failed', message: 'it failed', byHand })];
  const tries = threeTries.map((one) => ({ ...one, checks: one.current ? checks : failed }));
  const spec = { waitsFor: ['ci'] } as unknown as StepView['spec'];
  const told = (over: Partial<StepView>) =>
    conditionsShownOf(heldAt({ spec, checks, tries, ...over }).steps[0])?.map((one) => [one.line.message, one.byHand === null]);
  const standing = tries.find((one) => one.current)?.try;
  assert.deepEqual(told({ shown: standing }), [['at work', false]]);
  assert.deepEqual(told({ shown: 1 }), [['it failed', true]]);
});
