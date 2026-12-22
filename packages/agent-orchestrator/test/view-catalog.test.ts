/** The catalog document is what the catalog gives: a part added or a prop changed without the document written again is refused. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VIEW_PARTS } from 'objects';
import { CATALOG_COMMAND, CATALOG_DOC, catalogDocument, staleness } from './view-catalog.ts';

test('the committed document is what the catalog gives, and names every part', () => {
  const generated = catalogDocument();
  assert.deepEqual(staleness(fs.readFileSync(CATALOG_DOC, 'utf8'), generated), []);
  for (const part of VIEW_PARTS) assert.ok(generated.includes(`## ${part}\n`), part);
});

test('REFUSED: a hand edit of the document', () => {
  const committed = fs.readFileSync(CATALOG_DOC, 'utf8');
  const faults = staleness(committed.replace('## Group', '## Groups'), catalogDocument());
  assert.equal(faults.length, 1);
  assert.ok(faults[0]?.includes(CATALOG_COMMAND));
});
