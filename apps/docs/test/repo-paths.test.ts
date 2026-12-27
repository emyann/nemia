/**
 * The plugin that links a page's repository paths (`src/repo-paths.ts`), on a scratch repository: which spans of a page it reaches, the
 * address it writes, and its refusal. What a span is judged to be is `repoPathOf`'s, proved by its contract.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Nodes } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import { REPOSITORY } from '../src/landing/copy.ts';
import { remarkRepoPaths } from '../src/repo-paths.ts';
import { scratch } from 'test-kit/scratch';

/** The tree of a page written as `markdown`, once the plugin has read it in a repository that holds `docs/a.md` and `apps/web/`. */
const read = (markdown: string) => {
  const root = scratch('docs-repo-paths-');
  fs.mkdirSync(path.join(root, 'docs'));
  fs.mkdirSync(path.join(root, 'apps', 'web'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'a.md'), '');
  const tree = fromMarkdown(markdown, { extensions: [gfmTable()], mdastExtensions: [gfmTableFromMarkdown()] });
  remarkRepoPaths({ root })(tree, { path: path.join(root, 'apps', 'docs', 'page.mdx') });
  return tree;
};

/** Each link under `node`, its address and the types and texts of what it holds. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const linksIn = (node: Nodes): { url: string; holds: string[] }[] => {
  if (node.type === 'link')
    return [{ url: node.url, holds: node.children.map((child) => `${child.type} ${'value' in child ? child.value : ''}`) }];
  return 'children' in node ? node.children.flatMap(linksIn) : [];
};

test('a cited file is a link to it on main and a folder to its listing, the text as it was, wherever on the page it is', () => {
  const file = { url: `${REPOSITORY}/blob/main/docs/a.md`, holds: ['inlineCode docs/a.md'] };
  assert.deepEqual(linksIn(read('Read `docs/a.md`.')), [file]);
  assert.deepEqual(linksIn(read('- one\n  - two, `docs/a.md`')), [file], 'in a nested list');
  assert.deepEqual(linksIn(read('| a |\n| --- |\n| `docs/a.md` |')), [file], 'in a table');
  assert.deepEqual(linksIn(read('`docs/a.md:12`')), [{ ...file, holds: ['inlineCode docs/a.md:12'] }], 'a line is no part of the address');
  assert.deepEqual(linksIn(read('`apps/web/`')), [{ url: `${REPOSITORY}/tree/main/apps/web/`, holds: ['inlineCode apps/web/'] }]);
});

test('a span already in a link is left in it, and one that is no path of the repository is left as text', () => {
  assert.deepEqual(linksIn(read('[`docs/a.md`](/docs/)')), [{ url: '/docs/', holds: ['inlineCode docs/a.md'] }]);
  assert.deepEqual(linksIn(read('[`docs/a.md`][there]\n\n[there]: /docs/')), []);
  assert.deepEqual(linksIn(read('`CLAUDE.md`, `npm run dev`, `docs/<name>.md`')), []);
});

test('REFUSED: a path that names nothing, each of them by name with the page, in backticks or in a link written by hand', () => {
  const says = (error: Error, ...words: string[]) => words.every((word) => error.message.includes(word));
  assert.throws(
    () => read('`docs/b.md`, `docs/a.md` and `apps/none/`'),
    (error: Error) => says(error, 'apps/docs/page.mdx', 'docs/b.md', 'apps/none/') && !error.message.includes('docs/a.md'),
  );
  assert.throws(
    () => read(`[it](${REPOSITORY}/blob/main/README.md#top)`),
    (error: Error) => says(error, 'apps/docs/page.mdx', 'README.md'),
  );
  assert.throws(
    () => read(`[it][there]\n\n[there]: ${REPOSITORY}/tree/main/gone`),
    (error: Error) => says(error, 'gone'),
  );
  assert.doesNotThrow(() => read(`[it](${REPOSITORY}/blob/main/docs/a.md#top) and [the releases](${REPOSITORY}/releases)`));
});
