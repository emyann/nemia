/** What each item of a list of objects is called (`itemNamesOf`, `src/facts/itemNames.ts`). */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { itemNamesOf } from '../src/facts/itemNames.ts';

const ROWS: Record<string, { items: Record<string, unknown>[]; name: string[]; names: string[] }> = {
  'a path by its last segment, and its line': {
    items: [
      { file: 'packages/objects/src/act.ts', line: 199 },
      { file: 'packages/objects/src/act.ts', line: 407 },
      { file: 'README.md', line: null },
    ],
    name: ['file', 'line'],
    names: ['act.ts:199', 'act.ts:407', 'README.md'],
  },
  'two paths that end the same, told apart by one segment more': {
    items: [
      { file: 'apps/web/CLAUDE.md' },
      { file: 'apps/api/CLAUDE.md' },
      { file: 'CLAUDE.md' },
      { file: 'web/package.json' },
      { file: 'package.json' },
    ],
    name: ['file'],
    names: ['web/CLAUDE.md', 'api/CLAUDE.md', 'CLAUDE.md', 'web/package.json', 'package.json'],
  },
  'an address and a sentence with a slash, whole': {
    items: [{ at: 'https://example.test/pr/12' }, { at: 'Read and/or write' }],
    name: ['at'],
    names: ['https://example.test/pr/12', 'Read and/or write'],
  },
  'a text and its count': { items: [{ step: 'review', usd: 6.5 }], name: ['step', 'usd'], names: ['review · 6.5'] },
  'the first text where nothing names the item, else its place': {
    items: [{ handed: 12, step: 'review' }, { handed: 6, step: ' ' }, { step: null }],
    name: [],
    names: ['review', '2', '3'],
  },
  'an item with nothing under the keys that name the others': {
    items: [{ file: '', why: 'No file is named.' }],
    name: ['file'],
    names: ['No file is named.'],
  },
};

for (const [row, { items, name, names }] of Object.entries(ROWS)) test(row, () => assert.deepEqual(itemNamesOf(items, name), names));
