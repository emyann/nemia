/** What a cause's `fix` takes the place of (`wordAt`), and the line a suggestion is read on (`suggestionLine`). */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { suggestionLine, wordAt } from '../src/cause-fix.ts';

describe('the word at a place of a line', () => {
  for (const [line, column, word] of [
    ['retry: 2', 1, 'retry'],
    ['consumes: [plan, specs]', 12, 'plan'],
    ['consumes: [plan, specs]', 18, 'specs'],
    ['forEach: specs.items # each', 10, 'specs.items'],
    ['effort: medum', 9, 'medum'],
    ['consumes: [plan]', 11, ''],
    ['retry: 2', 40, ''],
  ] as const)
    test(`${line}, column ${column}: ${word || 'none'}`, () => {
      assert.equal(wordAt(line, column), word);
    });
});

test('a suggestion says its place and its word, or its hint, and a cause with neither says nothing', () => {
  const fix = suggestionLine({ line: 4, column: 9, fix: 'medium' }) ?? '';
  for (const part of ['line 4', 'column 9', '`medium`']) assert.ok(fix.includes(part), fix);
  assert.equal(suggestionLine({ hint: 'Did you mean `opus-2`?' }), 'Did you mean `opus-2`?');
  assert.equal(suggestionLine({ line: 4, column: 9 }), undefined);
});
