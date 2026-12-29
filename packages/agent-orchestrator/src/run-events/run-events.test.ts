/**
 * What a run shows of its lifecycle events (`runShown`), each off a record written by hand: when a run started, which of a step's tries
 * started and were sent back, when its checks say a verdict, which steps the run waits on a person at, and what a hold covers. The whole
 * of it off a real pass is `test/lifecycle-events.test.ts`'s; which is due, `contracts/run-events-due.contract.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { FeedWords } from '../feed/index.ts';
import type { Run, StepRecord } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import type { Assessment } from '../tick/assess.ts';
import type { EnginePhase } from '../views/views-words.ts';
import { runShown } from './run-events.ts';

const IMPLEMENT = { name: 'implement', kind: 'step', after: [], check: ['npm test'] } as unknown as StepSpec;
const REVIEW = { name: 'review', kind: 'step', after: ['implement'], loop: 'implement' } as unknown as StepSpec;

type Shown = {
  readonly record?: StepRecord;
  readonly phases?: Readonly<Record<string, EnginePhase>>;
  readonly words?: Partial<FeedWords>;
  readonly assessed?: Partial<Assessment>;
  readonly cancelledAt?: string;
};

/** The keys a run of `implement` then `review` shows, implement at `record`, the pass judging what `assessed` and `words` say. */
const shown = ({ record = { taskId: null }, phases = {}, words = {}, assessed = {}, cancelledAt }: Shown) => {
  const run = { id: 'r-1', cancelledAt, steps: { implement: record, review: { taskId: null } } } as unknown as Run;
  const read = {
    steps: [IMPLEMENT, REVIEW],
    phaseOf: (id: string | null) => (id === null ? undefined : phases[id]),
    verdictOf: () => undefined,
  } as unknown as Parameters<typeof runShown>[1];
  const judged = { status: 'running', stepWords: new Map(), due: { retry: [], round: [] }, ...assessed } as unknown as Assessment;
  const { occurrences, covered } = runShown(run, read, judged, {
    word: 'running',
    labels: {},
    steps: [],
    ...words,
  } as unknown as FeedWords);
  return { now: occurrences.map((o) => o.key), covered: covered.map((o) => o.key) };
};

const WAITING = { steps: [{ name: 'review', word: 'awaiting approval', reason: 'AwaitingApproval', labels: {} }] } as unknown as FeedWords;

describe('what a run shows', () => {
  test('nothing while its first step is still to file: a run queued or held at its start', () => assert.deepEqual(shown({}).now, []));
  test('its start, and the start of the step filed', () =>
    assert.deepEqual(shown({ record: { taskId: 't-1' } }).now, ['RunStarted', 'StepStarted/implement/1']));
  test('a try whose checks alone were run again started nothing', () =>
    assert.deepEqual(shown({ record: { taskId: 't-1', tries: [{ taskId: 't-1', cause: 'recheck' }] } }).now, [
      'RunStarted',
      'StepStarted/implement/1',
    ]));
  test('a round sends the step its loop goes back to, and a gate the step it holds; a try taken again on its own sends nothing back', () => {
    const back = (tries: StepRecord['tries']) =>
      shown({ record: { taskId: 't-2', tries } }).now.filter((key) => key.startsWith('StepSentBack'));
    assert.deepEqual(back([{ taskId: 't-1', cause: 'round' }]), ['StepSentBack/implement/2']);
    assert.deepEqual(back([{ taskId: 't-1', cause: 'merge' }]), ['StepSentBack/implement/2']);
    assert.deepEqual(back([{ taskId: 't-1', cause: 'continue', sentBack: { message: 'name it' } }]), ['StepSentBack/implement/2']);
    assert.deepEqual(back([{ taskId: 't-1', cause: 'retries' }]), []);
  });
  test('no verdict of a check still at work, and one once it passed', () => {
    const record = { taskId: 't-1', check: { taskId: 't-1-check' } } as StepRecord;
    const verdict = (phase: EnginePhase) =>
      shown({ record, phases: { 't-1-check': phase } }).now.filter((key) => key.startsWith('StepChecked'));
    assert.deepEqual(verdict('working'), []);
    assert.deepEqual(verdict('succeeded'), ['StepChecked/implement/1']);
  });
  test('a step that waits on a person makes the run wait, but for one the pass takes again itself', () => {
    assert.deepEqual(shown({ words: WAITING }).now, ['RunWaiting/review/1/AwaitingApproval']);
    const due = { retry: [{ step: 'review' }], round: [] } as unknown as Assessment['due'];
    assert.deepEqual(shown({ words: WAITING, assessed: { due } }).now, []);
  });
  test("under a person's hold its waits and its end are covered, and a run cancelled under one is cancelled", () => {
    const held = shown({ words: WAITING, assessed: { status: 'succeeded', holdUntil: [] } });
    assert.deepEqual(held, { now: [], covered: ['RunWaiting/review/1/AwaitingApproval', 'RunSucceeded', 'RunFailed'] });
    assert.deepEqual(shown({ cancelledAt: '2026-12-28T10:00:00.000Z', assessed: { status: 'cancelled', holdUntil: [] } }).now, [
      'RunCancelled',
    ]);
  });
});
