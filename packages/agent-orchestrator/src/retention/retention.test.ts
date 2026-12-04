/**
 * The retention's order and words: `newestFirst`, which the contract takes as given (`contracts/retention.contract.ts` proves which
 * releases are kept and, since tsverify 0.9.0, that every other one goes: `everyOtherGoes`), and `retentionLines`, matched on the
 * tags and counts they name, never a whole sentence.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { newestFirst, retention, retentionLines } from './retention.ts';

describe('newestFirst orders the installed releases by when they were built, the latest first, two built at once by tag', () => {
  test('by builtAt, whatever the tags say', () => {
    const order = newestFirst([
      { tag: 'v9', builtAt: '2026-11-01T00:00:00.000Z' },
      { tag: 'v1', builtAt: '2026-11-03T00:00:00.000Z' },
      { tag: 'v5', builtAt: '2026-11-02T00:00:00.000Z' },
    ]);
    assert.deepEqual(
      order.map((r) => r.tag),
      ['v1', 'v5', 'v9'],
    );
  });
  test('a tie by tag, the greater first', () => {
    const at = '2026-11-01T00:00:00.000Z';
    assert.deepEqual(
      newestFirst([
        { tag: 'a', builtAt: at },
        { tag: 'c', builtAt: at },
        { tag: 'b', builtAt: at },
      ]).map((r) => r.tag),
      ['c', 'b', 'a'],
    );
  });
});

describe('retentionLines names each release removed, the sessions a held sweep waits on, and nothing with no pointer', () => {
  let installed!: import('./retention.ts').Installed[];
  beforeAll(() => {
    installed = newestFirst(['v1', 'v2', 'v3', 'v4'].map((tag, i) => ({ tag, builtAt: `2026-11-0${i + 1}T00:00:00.000Z` })));
  });
  test('each removed tag', () => {
    const answer = retention(installed, { current: 'v4', pinned: [], unrecorded: 0 });
    assert.deepEqual(answer.remove, ['v2', 'v1']);
    const lines = retentionLines(answer, 0);
    assert.equal(lines.length, 2);
    assert.match(lines[0] ?? '', /\bv2\b/);
    assert.match(lines[1] ?? '', /\bv1\b/);
  });
  test('held by unrecorded sessions: one line naming their count', () => {
    const answer = retention(installed, { current: 'v4', pinned: [], unrecorded: 3 });
    const lines = retentionLines(answer, 3);
    assert.equal(lines.length, 1);
    assert.match(lines[0] ?? '', /\b3 local sessions\b/);
  });
  test('no pointer: nothing said', () => {
    assert.deepEqual(retentionLines(retention(installed, { current: null, pinned: [], unrecorded: 0 }), 0), []);
  });
});
