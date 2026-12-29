/** The catalog's documents are what the catalog gives: a part or a shape added, or a prop changed, without them written again is refused. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FIELD_SHAPES, VIEW_PARTS } from 'objects';
import { CATALOG_COMMAND, catalogDocuments, staleness } from './view-catalog.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const PARTS = 'packages/agent-orchestrator/docs/view-catalog.md';
const SHAPES = 'packages/agent-orchestrator/docs/output-shapes.md';

const committed = (doc: string) => fs.readFileSync(path.join(ROOT, doc), 'utf8');

test('the committed documents are what the catalog gives, and name every part and every shape', () => {
  const documents = catalogDocuments();
  assert.deepEqual(Object.keys(documents), [PARTS, SHAPES]);
  assert.deepEqual(
    Object.entries(documents).flatMap(([doc, generated]) => staleness(doc, committed(doc), generated)),
    [],
  );
  for (const part of VIEW_PARTS) assert.ok(documents[PARTS].includes(`## ${part}\n`), part);
  for (const shape of FIELD_SHAPES) assert.ok(documents[SHAPES].includes(`\n| \`${shape}\` |`), shape);
});

test('REFUSED: a hand edit of either document, by its path and the command', () => {
  const documents = catalogDocuments();
  for (const [doc, from, to] of [
    [PARTS, '## Group', '## Groups'],
    [SHAPES, '| `Budgets` |', '| `Table` |'],
  ] as const) {
    const faults = staleness(doc, committed(doc).replace(from, to), documents[doc]);
    assert.equal(faults.length, 1, doc);
    for (const word of [doc, CATALOG_COMMAND]) assert.ok(faults[0]?.includes(word), word);
  }
});
