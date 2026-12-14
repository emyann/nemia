/**
 * What `contracts/shared-lines.contract.ts` does not prove, held here on a table: each line in its place, the first place it is written
 * at, and, of `withSharedLines`, the laws tsverify 0.10.2 leaves bounded (every line of a file it names kept, nothing else added, each
 * line once). That `onceEach` keeps every line, adds none and writes each once is proved there.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { onceEach, withSharedLines } from './shared-lines.ts';

test('a { path } item is replaced by its file’s lines in its place, the agent’s own lines kept, each line once at its first place', () => {
  const linesOf = { 'fences/read.yaml': ['Bash(git log *)', 'Bash(ls *)'], 'fences/deny.yaml': ['Bash(ls *)', 'Bash(rm *)'] };
  for (const [items, want] of [
    [
      [{ line: 'Read' }, { path: 'fences/read.yaml' }, { line: 'Grep' }],
      ['Read', 'Bash(git log *)', 'Bash(ls *)', 'Grep'],
    ],
    [
      [{ path: 'fences/read.yaml' }, { path: 'fences/deny.yaml' }],
      ['Bash(git log *)', 'Bash(ls *)', 'Bash(rm *)'],
    ],
    [
      [{ line: 'Bash(ls *)' }, { path: 'fences/read.yaml' }, { line: 'Bash(ls *)' }],
      ['Bash(ls *)', 'Bash(git log *)'],
    ],
    [[], []],
  ] as const)
    assert.deepEqual(withSharedLines(items, linesOf), want);
});

test('onceEach keeps every line at its first place and adds none', () => {
  assert.deepEqual(onceEach(['a', 'b', 'a', 'c', 'b']), ['a', 'b', 'c']);
  assert.deepEqual(onceEach([]), []);
});
