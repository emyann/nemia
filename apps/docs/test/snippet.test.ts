/**
 * A `snippet` fence is replaced by a block of code holding the file it names, titled by its path, whole or its front matter alone. A path
 * outside the folders it may show, one that climbs, a file that is not there, a line too many and a file with no front matter are each
 * refused, naming the page.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Root } from 'mdast';
import { remarkSnippet, snippetsIn } from '../src/snippet.ts';
import { scratch } from 'test-kit/scratch';

const STEP = '---\nkind: join\nafter: split\n---\nThe body.\n';

/** The first node of a page holding one fence of `value`, once the plugin has read it in a scratch repository of four files. */
const drawn = (value: string) => {
  const root = scratch('docs-snippet-');
  const files = {
    'packages/templates/t/step.md': STEP,
    'packages/agent-orchestrator/wf-examples/e/plan.schema.json': '{}\n',
    'packages/agent-orchestrator/skills/s/example.yaml': 'kind: Agent\n',
    'packages/sdk/examples/teller.ts': 'export {};\n',
    'packages/agent-orchestrator/src/secret.md': STEP,
  };
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  const tree: Root = { type: 'root', children: [{ type: 'code', lang: 'snippet', value }] };
  remarkSnippet({ root })(tree, { path: path.join(root, 'apps', 'docs', 'page.mdx') });
  return tree.children[0];
};

test('a fence becomes the file it names, in its language and titled by its path', () => {
  const step = 'packages/templates/t/step.md';
  const schema = 'packages/agent-orchestrator/wf-examples/e/plan.schema.json';
  assert.deepEqual(drawn(step), { type: 'code', lang: 'md', meta: `title="${step}"`, value: STEP.trimEnd() });
  assert.deepEqual(drawn(`${step}\nfrontmatter`), {
    type: 'code',
    lang: 'md',
    meta: `title="${step}"`,
    value: '---\nkind: join\nafter: split\n---',
  });
  assert.deepEqual(drawn(schema), { type: 'code', lang: 'json', meta: `title="${schema}"`, value: '{}' });
  const worked = 'packages/agent-orchestrator/skills/s/example.yaml';
  const program = 'packages/sdk/examples/teller.ts';
  assert.deepEqual(drawn(program), { type: 'code', lang: 'ts', meta: `title="${program}"`, value: 'export {};' });
  assert.deepEqual(drawn(worked), { type: 'code', lang: 'yaml', meta: `title="${worked}"`, value: 'kind: Agent' });
});

test('REFUSED: a fence that names what it may not show, or asks for what the file has not, each naming the page', () => {
  const secret = 'packages/agent-orchestrator/src/secret.md';
  const climbing = 'packages/templates/../agent-orchestrator/src/secret.md';
  const source = 'packages/sdk/src/program.ts';
  const gone = 'packages/templates/t/none.md';
  const step = 'packages/templates/t/step.md';
  const schema = 'packages/agent-orchestrator/wf-examples/e/plan.schema.json';
  const table = [
    { value: secret, named: secret, refused: 'folder' },
    { value: climbing, named: climbing, refused: 'folder' },
    { value: source, named: source, refused: 'folder' },
    { value: gone, named: gone, refused: 'missing' },
    { value: `${step}\nbody`, named: step, refused: 'lines' },
    { value: `${step}\nfrontmatter\nmore`, named: step, refused: 'lines' },
    { value: `${schema}\nfrontmatter`, named: schema, refused: 'frontmatter' },
  ];
  for (const { value, named, refused } of table)
    assert.throws(() => drawn(value), { cause: { page: 'apps/docs/page.mdx', named, refused } }, value);
});

test('the paths a page shows are read off its fences, and off no other', () => {
  const page = '# T\n\n```snippet\na/b.md\nfrontmatter\n```\n\n- in a list:\n\n  ```snippet\n  c.json\n  ```\n\n```md\nd.md\n```\n';
  assert.deepEqual(snippetsIn(page), ['a/b.md', 'c.json']);
});
