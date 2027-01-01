import assert from 'node:assert/strict';
import { test } from 'vitest';
import { oneAtATime } from '../src/lib/api/oneAtATime.ts';

test('each ask starts once the one before it has ended, a refused one among them, and one aborted in its wait is never made', async () => {
  const inTurn = oneAtATime();
  const made: string[] = [];
  let refuse: (why: Error) => void = () => undefined;
  const first = new Promise<string>((_, reject) => {
    refuse = reject;
  });
  const live = new AbortController().signal;
  const dropped = new AbortController();
  const asked = [
    inTurn(() => (made.push('first'), first), live),
    inTurn(() => (made.push('dropped'), Promise.resolve('dropped')), dropped.signal),
    inTurn(() => (made.push('last'), Promise.resolve('last')), live),
  ];
  const ended = Promise.allSettled(asked);
  await Promise.resolve();
  assert.deepEqual(made, ['first']);
  dropped.abort();
  refuse(new Error('refused'));
  assert.deepEqual(
    (await ended).map(({ status }) => status),
    ['rejected', 'rejected', 'fulfilled'],
  );
  assert.deepEqual(made, ['first', 'last']);
});
