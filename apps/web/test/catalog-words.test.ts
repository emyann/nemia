import assert from 'node:assert';
import { test } from 'vitest';
import type { CatalogItemKind } from 'objects';
import { staysLine } from '../src/lib/catalogWords.ts';

/** An item of `kind`, taken by the library or not. */
const item = (kind: CatalogItemKind, installed = true) => ({ kind, installed });

/** What a catalog holds, and what its removal says stays. */
const ROWS = [
  [[item('plugin')], 'Its plugin stays installed, with no catalog.'],
  [[item('skill'), item('skill')], 'Its skills stay installed, with no catalog.'],
  [[item('plugin'), item('plugin', false)], '1 plugin stays installed, with no catalog.'],
  [[{ ...item('agent', false), factories: ['forge'] }], 'Its agent stays installed, with no catalog.'],
  [
    [item('skill'), item('skill'), { ...item('agent', false), factories: ['forge'] }, item('workflow'), item('template', false)],
    '1 workflow, 1 agent and 2 skills stay installed, with no catalog.',
  ],
  [[{ ...item('agent', false), factories: [] }], 'Nothing from it is installed.'],
  [[], 'Nothing from it is installed.'],
] as const;

test('staysLine names by kind what the library or a factory took, and counts it where the catalog holds more', () => {
  for (const [items, line] of ROWS) assert.equal(staysLine(items), line);
});
