/**
 * What the Template tab's model works out of a template's files (components/factory/template/model.ts): the keys a frontmatter sets
 * with the whole of a list or a block scalar, and the Rules and file branches, which say nothing while their read is out.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { readText, treeOf } from '../src/components/factory/template/model.ts';

test('a list and a block scalar in a frontmatter are keys with their whole value', () => {
  const read = readText('a.md', '---\nrole: Caster\nskills:\n  - weigh\n  - pour\ndescription: >\n  Pours the metal\n  well.\n---\nBody\n');
  assert.equal(read.kind, 'text');
  if (read.kind !== 'text') return;
  assert.deepEqual(read.keys, [
    { key: 'role', text: 'Caster' },
    { key: 'skills', text: 'weigh, pour' },
    { key: 'description', text: 'Pours the metal well.' },
  ]);
  assert.equal(read.body, 'Body\n');
});

const TEMPLATE = {
  metadata: { name: 'mill' },
  spec: { version: '1.0.0', parameters: {}, hires: {} },
  status: { triggers: [], access: [], mcpServers: [], programs: [] },
};
const FACTORY = { name: 'x', hires: {}, template: { settings: {} } };

test('a branch whose read is out says nothing, and plain rules are not none', () => {
  const unread = treeOf({ template: TEMPLATE } as never, FACTORY as never);
  const branch = (id: string) => unread.children.find((c) => c.id === id);
  for (const id of ['agents', 'skills', 'programs', 'files', 'rules']) {
    assert.equal(branch(id)?.word, null, id);
    assert.equal(branch(id)?.empty, false, id);
  }
  const plain = treeOf(
    { template: TEMPLATE, files: { files: [], rules: '# Rules\n\n1. Weigh every order.\n' } } as never,
    FACTORY as never,
  );
  assert.equal(plain.children.find((c) => c.id === 'rules')?.empty, false);
  const blank = treeOf({ template: TEMPLATE, files: { files: [], rules: '\n' } } as never, FACTORY as never);
  assert.equal(blank.children.find((c) => c.id === 'rules')?.empty, true);
});
