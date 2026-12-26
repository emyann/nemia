/** The wiring of a view's context (`viewContextOf`): which facts of a run and a step it is told by, beside the laws of `viewStandOf`. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { atGate, closeoutSaying, threeTries } from './markup.fixture.ts';
import type { RunDetail, StepView } from '../src/lib/runView.ts';
import { viewContextOf } from '../src/lib/viewContext.ts';

const GATE = {
  awaiting: true,
  approval: { try: 2, at: '2026-09-13T00:00:00.000Z', message: null },
  budgets: { from: 'approved', steps: [], said: '', spent: { usd: 0, said: '' }, rest: { usd: 0, uncapped: [] } },
  changes: [],
} satisfies NonNullable<StepView['gate']>;

/** The context of the one step of a run at its gate, `over` and `run` as its story has them. */
const contextOf = (over: Partial<StepView> = {}, run: Partial<RunDetail> = {}, holder: 'yes' | 'no' = 'yes') => {
  const at = atGate({ closeout: closeoutSaying('Done.'), gate: GATE, stepAsks: [], ...over }, run);
  return viewContextOf({ run: at, step: at.steps[0], holder, draft: {}, onDraft: () => {}, readAll: null });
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
