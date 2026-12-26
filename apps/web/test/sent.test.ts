/**
 * A step whose answer is sent and not picked up (`pendingAsk`), read by each place that offered its act: its state, the verb its greyed
 * button keeps, what the row and the waiting bar say, and that nothing is offered of it any more. That it is served, and until when, is
 * the api's (`apps/api/src/asks/pending.test.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { PendingAsk } from 'objects';
import type { RunView } from '../src/lib/api/judged.ts';
import { bellRows } from '../src/lib/bell.ts';
import { runPlace } from '../src/lib/cardRun.ts';
import { nowOf, waitOf } from '../src/lib/runWords.ts';
import { sentOf } from '../src/lib/sent.ts';
import { stepState } from '../src/lib/status.ts';
import { listedStep, summary } from './run.fixture.ts';

type Word = Parameters<typeof listedStep>[1];

/** A run whose `build`, standing at `word`, was the one step waiting on a person, with `act` sent to it. */
const sentTo = (word: Word, act: PendingAsk['act'], extra: Partial<RunView> = {}) =>
  summary([], {
    waitingOnYou: ['build'],
    waitingOnYouWords: ['approve build'],
    steps: [
      listedStep('plan', 'verified ✓', 0),
      listedStep('build', word, 1, { pendingAsk: { act, at: '2026-12-25T10:00:00.000Z' } }),
      listedStep('ship', 'waiting', 2),
    ],
    ...extra,
  }) satisfies RunView;

describe('a step whose answer is sent', () => {
  test.each<[Word, PendingAsk['act'], string]>([
    ['awaiting approval', 'approve', 'Approve'],
    ['awaiting approval', 'retry', 'Send back'],
    ['succeeded · BLOCKED', 'retry', 'Answer'],
    ['unsigned', 'retry', 'Try again'],
    ['rounds exhausted', 'approve', 'Approve'],
    ['rounds exhausted', 'round', 'Send back'],
    ['awaiting approval', 'merge', 'Send back'],
  ])('at %s, %s sent: its button keeps the verb %s', (word, act, face) => {
    assert.deepEqual(
      sentOf(sentTo(word, act)).map((sent) => [sent.step, sent.face]),
      [['build', face]],
    );
  });

  test('its row waits on nobody, and says sent at rest on that step', () => {
    const run = sentTo('awaiting approval', 'approve');
    assert.equal(waitOf(run), null, 'no action to press');
    const now = nowOf(run);
    assert.deepEqual([now?.step, now?.tone, now?.words], ['build', 'rest', ['sent']]);
  });

  test('the waiting bar says the run is sent, and nothing it waits for; another step that waits is still what it says', () => {
    const [row] = bellRows([sentTo('awaiting approval', 'approve')]);
    assert.deepEqual([row?.sent, row?.waitsFor], [true, []]);
    const both = sentTo('awaiting approval', 'approve', {
      waitingOnYou: ['build', 'ship'],
      waitingOnYouWords: ['approve build', 'answer ship'],
    });
    const [still] = bellRows([both]);
    assert.deepEqual([still?.sent, still?.waitsFor], [false, ['answer ship']]);
  });

  test('a card says its run is sent at the step, and still says another step that waits', () => {
    const status = (waitingOnYou: string[]) =>
      ({ steps: sentTo('awaiting approval', 'approve').steps, waitingOnYou, joining: null }) as unknown as Parameters<typeof runPlace>[0];
    assert.equal(runPlace(status(['build'])), 'sent at build');
    assert.equal(runPlace(status(['build', 'ship'])), 'waits on you at ship');
  });

  test('a run called off or held picks nothing up: its step keeps the state it had, and no button says sent', () => {
    const [, build] = sentTo('awaiting approval', 'approve').steps;
    assert.ok(build !== undefined);
    assert.equal(stepState(build, false, false), 'answer-sent');
    assert.equal(stepState(build, false, true), 'held');
    assert.equal(stepState(build, true, false), 'awaiting-approval');
    assert.deepEqual(sentOf(sentTo('awaiting approval', 'approve', { cancelledAt: '2026-12-25T10:00:00.000Z' })), []);
  });
});
