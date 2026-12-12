/**
 * What the file reader is handed of a file: a row for each key the file sets, typed (`lib/fileKeys.ts`), and its lines
 * (`lib/fileLines.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { agentFileKeys, listItems, meaningLine, stepFileKeys } from '../src/lib/fileKeys.ts';
import { fileLines, frontmatterLines } from '../src/lib/fileLines.ts';

const meanings = [
  { key: 'tools', value: null, meaning: 'The only `tools` the session may have.' },
  { key: 'disallowedTools', value: null, meaning: 'What it may not have.' },
];

describe('listItems and meaningLine', () => {
  test('a list is split on commas and trimmed; a meaning loses its code ticks', () => {
    assert.deepEqual(listItems('a, b,c'), ['a', 'b', 'c']);
    assert.deepEqual(listItems(''), []);
    assert.equal(meaningLine('the `tools` it has'), 'the tools it has');
  });
});

describe('stepFileKeys', () => {
  test('a row for each key the node sets, in the package order, none for a key it leaves out', () => {
    const rows = stepFileKeys({ tools: ['Read', 'Grep'], kind: 'step' }, meanings);
    assert.deepEqual(
      rows.map((row) => row.key),
      ['kind', 'tools'],
    );
  });
  test('each value is typed: kind a mark, output a file, a list chips, its key read as words for its count, a flag and a number text', () => {
    const rows = stepFileKeys(
      { kind: 'condition', output: 'a.schema.json', disallowedTools: ['x'], remote: true, rounds: 3, tools: 'Read, Bash' },
      meanings,
    );
    const by = Object.fromEntries(rows.map((row) => [row.key, row]));
    assert.deepEqual(by.kind?.value, { type: 'mark', word: 'condition', kind: 'condition' });
    assert.equal(by.output?.value.type, 'file');
    assert.deepEqual(by.disallowedTools?.value, { type: 'chips', items: ['x'], many: 'disallowed tools' });
    assert.deepEqual(by.tools?.value, { type: 'chips', items: ['Read', 'Bash'], many: 'tools' });
    assert.deepEqual(by.remote?.value, { type: 'text', text: 'true', mono: true });
    assert.deepEqual(by.rounds?.value, { type: 'text', text: '3', mono: true });
  });
  test('an object is its JSON on one line; a key with no served meaning has none', () => {
    const rows = stepFileKeys({ routes: { yes: 'a' } }, []);
    assert.deepEqual(rows[0]?.value, { type: 'text', text: '{"yes":"a"}', mono: true });
    assert.equal(rows[0]?.meaning, null);
  });
  test('a token count is written as a person does: 200000 as 200k', () => {
    assert.deepEqual(stepFileKeys({ context: 200000 }, [])[0]?.value, { type: 'text', text: '200k', mono: true });
  });
  test('a meaning is served without its code ticks', () => {
    assert.equal(stepFileKeys({ tools: ['a'] }, meanings)[0]?.meaning, 'The only tools the session may have.');
  });
});

describe('agentFileKeys', () => {
  test('a row for each key the agent file sets, its lists split and counted', () => {
    const rows = agentFileKeys(
      {
        role: 'Engineer',
        description: null,
        keys: { model: 'opus', disallowedTools: 'a, b', output: 'x.schema.json' },
        skills: 'one, two',
        mcp: null,
        harnessPrompt: null,
      },
      undefined,
    );
    assert.deepEqual(
      rows.map((row) => row.key),
      ['role', 'skills', 'model', 'disallowedTools', 'output'],
    );
    assert.deepEqual(rows[3]?.value, { type: 'chips', items: ['a', 'b'], many: 'disallowed tools' });
    assert.equal(rows[4]?.value.type, 'file');
  });
});

describe('fileLines and frontmatterLines', () => {
  test('a final break leaves no empty line', () => {
    assert.equal(fileLines('---\nkind: step\n---\n').length, 3);
    assert.equal(fileLines('a').length, 1);
    assert.equal(fileLines('').length, 0);
  });
  test('the frontmatter is the first fence through the next', () => {
    assert.equal(frontmatterLines(['---', 'a: 1', '---', 'body', '---']), 3);
    assert.equal(frontmatterLines(['a', '---', '---']), 0);
    assert.equal(frontmatterLines(['---', 'a']), 0);
  });
});
