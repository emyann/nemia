/**
 * A `catalog` fence is replaced by one section for each template that brings a workflow and each add-on Nemia ships, read from
 * packages/templates. A fence with a body, a manifest with no name and a manifest of the wrong kind are refused, naming the page or file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Nodes, Root } from 'mdast';
import { remarkCatalog } from '../src/catalog.ts';
import { scratch } from 'test-kit/scratch';
import { REPO } from 'test-kit/repo';

const toString = (node: Nodes) => {
  const values: string[] = [];
  JSON.stringify(node, (key, value: unknown) => {
    if (key === 'value' && typeof value === 'string') values.push(value);
    return value;
  });
  return values.join('');
};

const put = (root: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};

const manifest = (kind: string, name: string, extra = '') =>
  `apiVersion: nemia.dev/v1alpha1\nkind: ${kind}\nmetadata:\n  name: ${name}\n  description: About ${name}.\nspec:\n  version: 1.2.3\n${extra}`;

const planted = (value = '') => {
  const root = scratch('docs-catalog-');
  put(root, 'packages/templates/t1/nemia.yaml', manifest('FactoryTemplate', 't1', '  hires: {}\n'));
  put(
    root,
    'packages/templates/t1/workflows/w/WORKFLOW.md',
    '---\nneeds:\n  - name: tool\n    message: the tool, on the PATH\n    check: command -v tool\n---\n# w\n',
  );
  put(root, 'packages/templates/t0/nemia.yaml', manifest('FactoryTemplate', 't0'));
  put(
    root,
    'packages/templates/add-ons/a1/nemia.yaml',
    manifest('AddOn', 'a1', '  needs: { template: { name: t1, version: ">=1 <2" }, nemia: ">=0.5" }\n'),
  );
  put(root, 'packages/templates/add-ons/empty/readme.md', 'no manifest');
  const tree: Root = { type: 'root', children: [{ type: 'code', lang: 'catalog', value }] };
  return { root, tree, file: { path: path.join(root, 'apps', 'docs', 'catalog.mdx') } };
};

test('a fence is replaced by a section for each package that ships', () => {
  const { root, tree, file } = planted();
  remarkCatalog({ root })(tree, file);
  const text = tree.children.map((n) => toString(n)).join('\n');
  assert.match(text, /t1/);
  assert.match(text, /the tool, on the PATH/);
  assert.match(text, /nemia factory add myapp --template t1/);
  assert.match(text, /a1/);
  assert.match(text, />=1 <2/);
  assert.match(text, /nemia factory upgrade myapp --add-on a1 --dry-run/);
  assert.doesNotMatch(text, /t0/);
});

test('REFUSED: a fence with a body, a manifest with no name and a manifest of the wrong kind', () => {
  const body = planted('packages/x');
  assert.throws(() => remarkCatalog({ root: body.root })(body.tree, body.file), /catalog\.mdx/);
  const nameless = planted();
  put(nameless.root, 'packages/templates/t1/nemia.yaml', 'kind: FactoryTemplate\nspec:\n  version: 1.0.0\n');
  assert.throws(() => remarkCatalog({ root: nameless.root })(nameless.tree, nameless.file), /t1\/nemia\.yaml/);
  const wrong = planted();
  put(wrong.root, 'packages/templates/add-ons/a1/nemia.yaml', manifest('FactoryTemplate', 'a1'));
  assert.throws(() => remarkCatalog({ root: wrong.root })(wrong.tree, wrong.file), /a1\/nemia\.yaml/);
});

test('every package the release records is listed, but a template with no workflow', () => {
  const root = REPO;
  const tree: Root = { type: 'root', children: [{ type: 'code', lang: 'catalog', value: '' }] };
  remarkCatalog({ root })(tree, { path: path.join(root, 'apps/docs/catalog.mdx') });
  const headings = tree.children.filter((n) => n.type === 'heading').map((n) => toString(n));
  const released = JSON.parse(fs.readFileSync(path.join(root, 'packages/templates/released.json'), 'utf8')) as Record<string, unknown>;
  for (const name of Object.keys(released)) {
    if (name === 'blank') continue;
    const short = name.replace('add-ons/', '');
    assert.ok(
      headings.some((h) => h.startsWith(short)),
      name,
    );
  }
});
