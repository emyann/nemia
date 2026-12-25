/**
 * Where a card's page says each of its runs is (`runPlace`): what the run waits on a person for and what it works at come before how far
 * an open join of it is.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { runPlace } from '../src/lib/cardRun.ts';
import { joiningOf, JOINS } from '../.storybook/fixtures/join.ts';
import { run } from '../.storybook/fixtures/cards.ts';

/** A run whose join stands as `state`, beside a step in `phase`, waiting on a person at `waitingOnYou`. */
const place = (state: 'waiting' | 'asks' | 'failed', phase: 'pending' | 'running', waitingOnYou: string[] = []) => {
  const [first] = run('the-book', 'running', null).status.steps;
  const beside = { ...first, name: 'docs', phase };
  const join = { ...first, name: 'join', phase: 'pending' as const, join: JOINS[state] };
  return runPlace({ waitingOnYou, steps: [join, beside], joining: joiningOf(JOINS[state]) });
};

test('a run open at its join says how far it is only where it waits on nobody and works at nothing else', () => {
  assert.equal(place('waiting', 'pending'), '3 of 5 done');
  assert.equal(place('asks', 'pending'), '3 of 5 done, chapter-4 needs you');
  assert.equal(place('waiting', 'running'), 'at docs');
  assert.equal(place('waiting', 'pending', ['review']), 'waits on you at review');
  assert.equal(place('failed', 'running', ['join']), '3 of 5 done, chapter-4 failed', 'the join itself asks');
});
