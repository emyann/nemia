/**
 * The finished runs' `continue` token (`finishedToken`, `finishedAfter`, run-list.ts): `f.` and the base64url of the `finishedAt` and the
 * name of the last run a page answered, read back to them and refused `Invalid` where it is no such token, a name-order token included and
 * the other way round. The order and the page are the database's (`run-list.verb.ts`, `test/list-reads.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Invalid } from '../refusal/refusal.ts';
import { continueToken, continuedAfter, pageOf } from '../object/page.ts';
import { finishedAfter, finishedToken } from './run-list.ts';

/** A finished run's place: its name and when its work stopped, `m` minutes into the fixtures' hour. */
const run = (name: string, m: number) => ({ name, finishedAt: new Date(Date.UTC(2026, 10, 5, 10, m)).toISOString() });

test('a finished token reads back to the finishedAt and the name it was made of', () => {
  for (const one of [run('a', 1), run('é/ü?+=', 59)]) {
    const token = finishedToken(one);
    assert.match(token, /^f\.[A-Za-z0-9_-]+$/);
    assert.deepEqual(finishedAfter(token), one);
  }
});

test('REFUSED Invalid: a name-order token on the finished order, a finished token on the name order, and a token that is none', () => {
  const nameToken = continueToken('r-mid');
  const finished = finishedToken(run('r-mid', 20));
  assert.ok(finishedAfter(nameToken) instanceof Invalid, 'a name token on the finished order');
  assert.ok(continuedAfter(finished) instanceof Invalid, 'a finished token on the name order');
  assert.ok(pageOf(['a', 'b'], (n) => n, { limit: 1, continue: finished }) instanceof Invalid);
  for (const bad of ['f.', 'f.!!', `f.${Buffer.from('[1,2]').toString('base64url')}`, `f.${Buffer.from('["x"]').toString('base64url')}`])
    assert.ok(finishedAfter(bad) instanceof Invalid, bad);
});
