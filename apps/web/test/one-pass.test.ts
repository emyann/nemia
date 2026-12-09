/**
 * `oneAtATime`, how the e2e's api takes the run controller's pass before a list of runs (`served-api.ts`): never two passes at once,
 * each call answered by a pass that starts after it, and a burst of calls sharing the one pass that waits to start.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { oneAtATime } from './e2e/onePass.ts';

/** A pass a test holds open until it ends it: what it said, in order, and how many passes ran at once at most. */
function heldPasses(failFirst = false) {
  const said: string[] = [];
  const ends: (() => void)[] = [];
  let running = 0;
  let most = 0;
  let count = 0;
  let onStart: (() => void) | undefined;
  const pass = async () => {
    const n = ++count;
    running++;
    most = Math.max(most, running);
    said.push(`start ${n}`);
    onStart?.();
    await new Promise<void>((resolve) => ends.push(resolve));
    said.push(`end ${n}`);
    running--;
    if (failFirst && n === 1) throw new Error('the first pass failed');
  };
  const started = () => new Promise<void>((resolve) => (onStart = resolve));
  return { pass, said, ends, started, most: () => most };
}

test('a call made while a pass runs is answered by the next pass, which starts once that one ends, and a burst shares it', async () => {
  const held = heldPasses();
  const passed = oneAtATime(held.pass);
  const first = held.started();
  const a = passed();
  await first;
  held.said.push('asked');
  const b = passed();
  const c = passed();
  assert.equal(b, c, 'two calls made while the next pass waits to start share it');
  const second = held.started();
  held.ends[0]();
  await a;
  await second;
  held.ends[1]();
  await b;
  assert.deepEqual(held.said, ['start 1', 'asked', 'end 1', 'start 2', 'end 2']);
  assert.equal(held.most(), 1, 'never two passes at once');
});

test('a pass that fails fails the calls that share it, and the next call takes a pass of its own', async () => {
  const held = heldPasses(true);
  const passed = oneAtATime(held.pass);
  const first = held.started();
  const a = passed();
  await first;
  held.ends[0]();
  await assert.rejects(a);
  const second = held.started();
  const b = passed();
  await second;
  held.ends[1]();
  await b;
  assert.deepEqual(held.said, ['start 1', 'end 1', 'start 2', 'end 2']);
});
