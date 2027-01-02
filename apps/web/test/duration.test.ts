/**
 * How long something took, in the board's one writer (src/lib/duration.ts): to the second for a try, a turn and a run's clock, to the
 * minute where a row, a wait or a strip has room for less.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { durationWords, spelledDuration } from '../src/lib/duration.ts';

const S = 1000;
const M = 60 * S;
const H = 60 * M;

describe('durationWords: a duration in its two largest units, at the grain asked', () => {
  test('to the second', () => {
    const rows: Array<[number, string]> = [
      [0, '0s'],
      [45 * S, '45s'],
      [724 * S, '12m 04s'],
      [65 * M, '1h 05m'],
      [26 * H, '1d 2h'],
      [3 * H + 12 * M + 59 * S, '3h 12m'],
      [52 * H, '2d 4h'],
      [-5 * S, '0s'],
    ];
    for (const [ms, said] of rows) assert.equal(durationWords(ms, 'second'), said, String(ms));
  });
  test('to the minute', () => {
    const rows: Array<[number, string]> = [
      [45 * S, 'under 1m'],
      [3 * M, '3m'],
      [90 * M, '1h 30m'],
      [65 * M, '1h 05m'],
      [26 * H, '1d 2h'],
      [27 * M + 40 * S, '27m'],
      [52 * H + 59 * M, '2d 4h'],
      [-5 * S, 'under 1m'],
    ];
    for (const [ms, said] of rows) assert.equal(durationWords(ms, 'minute'), said, String(ms));
  });
});

test('spelledDuration: in a sentence, its two largest units, one that holds none left out', () => {
  const rows: Array<[number, string]> = [
    [0, '0 s'],
    [59 * S, '59 s'],
    [60 * S, '1 min'],
    [134 * S, '2 min 14 s'],
    [3_780 * S, '1 h 3 min'],
    [-5 * S, '0 s'],
  ];
  for (const [ms, said] of rows) assert.equal(spelledDuration(ms), said, String(ms));
});
