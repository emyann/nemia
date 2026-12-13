/**
 * A factory's Stats page: the search its address keeps (`statsSearch`, `statsTabSearch`), the days its range reads from the clock
 * (`statsSpanOf`) and the words of a change (`changeWords`). The range's laws are proved by `contracts/stats-range.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { definitionStatsSearch, statsSearch, statsTabSearch } from '../src/lib/routeLoads.ts';
import { changeOf, changeWords, dayString, statsRangeOf, statsSpanOf, utcDayOf } from '../src/lib/stats.ts';

describe('statsSearch: the address keeps a tab, a range and a row, and leaves out what is a default or not valid', () => {
  test('the defaults and an empty row leave the address bare', () => {
    assert.deepEqual(statsSearch({ tab: 'overview', range: 7, row: '' }), {});
  });

  test('an unknown tab and a range the page has not are left out', () => {
    assert.deepEqual(statsSearch({ tab: 'nope', range: 21 }), {});
  });

  test('a range read from the address as text is kept as the number', () => {
    assert.deepEqual(statsSearch({ tab: 'checks', range: '14', row: 'build/implement' }), {
      tab: 'checks',
      range: 14,
      row: 'build/implement',
    });
  });
});

describe('definitionStatsSearch: an item page keeps its place and the range', () => {
  test('a range of 14 or 30 is kept, as a number or as text', () => {
    assert.deepEqual(definitionStatsSearch({ range: '30', from: 'repo', repo: 'r' }), { from: 'repo', repo: 'r', range: 30 });
    assert.deepEqual(definitionStatsSearch({ range: 14 }), { range: 14 });
  });

  test('a range of 7, text or none is left out', () => {
    assert.deepEqual(definitionStatsSearch({ range: 7 }), {});
    assert.deepEqual(definitionStatsSearch({ range: '7' }), {});
    assert.deepEqual(definitionStatsSearch({ range: 'x' }), {});
    assert.deepEqual(definitionStatsSearch({}), {});
  });
});

describe('statsTabSearch: a tab press keeps the range and drops the row', () => {
  test('to another tab', () => {
    assert.deepEqual(statsTabSearch({ tab: 'steps', range: 30, row: 'x' }, 'agents'), { tab: 'agents', range: 30 });
  });

  test('to the overview, which is the default and is left out', () => {
    assert.deepEqual(statsTabSearch({ tab: 'steps', range: 30, row: 'x' }, 'overview'), { range: 30 });
  });
});

describe('statsSpanOf: the last N UTC days, today included, whatever the browser time zone says', () => {
  const late = Date.parse('2026-12-12T23:30:00Z');

  test('a week and a month', () => {
    assert.deepEqual(statsSpanOf(late, 7), { from: '2026-12-06', to: '2026-12-12' });
    assert.deepEqual(statsSpanOf(late, 30), { from: '2026-11-13', to: '2026-12-12' });
  });

  test('the same span in the zone furthest ahead of UTC, where 23:30Z is already the next local day', () => {
    const zone = process.env.TZ;
    process.env.TZ = 'Pacific/Kiritimati';
    try {
      assert.deepEqual(statsSpanOf(late, 7), { from: '2026-12-06', to: '2026-12-12' });
    } finally {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });

  test('the range and the day are the contract’s: today is counted, and an instant falls on its UTC day', () => {
    assert.deepEqual(statsRangeOf(20_800, 14), { from: 20_787, to: 20_800 });
    assert.equal(utcDayOf(Date.parse('2026-12-12T23:59:59Z')), utcDayOf(Date.parse('2026-12-12T00:00:00Z')));
  });

  test('dayString writes a day as the api does', () => {
    assert.equal(dayString(0), '1970-01-01');
  });
});

describe('changeWords: how a card says its change', () => {
  test('a percent up, a percent down, how many times, and none', () => {
    assert.equal(changeWords(changeOf(122, 100)), '+22%');
    assert.equal(changeWords(changeOf(52, 100)), '-48%');
    assert.equal(changeWords(changeOf(220, 100)), '×2.2');
    assert.equal(changeWords(changeOf(5, null)), null);
  });
});
