/**
 * A `generated` fence is replaced by the document it names, tables kept and its top heading and comment left out. A fence of two lines,
 * a path outside a package's docs and a file that is not there are each refused, naming the page.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Root } from 'mdast';
import { remarkGenerated } from '../src/generated.ts';
import { scratch } from 'test-kit/scratch';

const DOC = '# Title\n\n<!-- generated -->\n\n## t\n\nAbout t.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n';

/** A scratch repository holding the document, and a tree holding a fence with `value`. */
const planted = (value: string) => {
  const root = scratch('docs-generated-');
  fs.mkdirSync(path.join(root, 'packages', 'x', 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'packages', 'x', 'docs', 'd.md'), DOC);
  const tree: Root = { type: 'root', children: [{ type: 'code', lang: 'generated', value }] };
  return { root, tree, file: { path: path.join(root, 'apps', 'docs', 'database.mdx') } };
};

test('a fence is replaced by the document, its tables kept', () => {
  const { root, tree, file } = planted('packages/x/docs/d.md');
  remarkGenerated({ root })(tree, file);
  assert.deepEqual(
    tree.children.map((n) => n.type),
    ['heading', 'paragraph', 'table'],
  );
  const heading = tree.children[0];
  assert.ok(heading.type === 'heading' && heading.depth === 2);
});

test('REFUSED: a fence of two lines, a path outside a package’s docs and a file that is not there', () => {
  for (const value of ['packages/x/docs/d.md\npackages/x/docs/d.md', '../secret.md', 'packages/x/docs/none.md']) {
    const { root, tree, file } = planted(value);
    assert.throws(() => remarkGenerated({ root })(tree, file), /database\.mdx/, value);
  }
});
