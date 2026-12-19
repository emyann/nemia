/** The base path on a page's links (`src/base.ts`): put before a path from the site's root, at any depth, and before nothing else. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { fromMarkdown } from 'mdast-util-from-markdown';
import type { Nodes } from 'mdast';
import { remarkBase } from '../src/base.ts';

/** Adds every address `node` and what is below it hold to `urls`, in the page's order. */
const gather = (node: Nodes, urls: string[]) => {
  if ('url' in node) urls.push(node.url);
  if ('children' in node) for (const child of node.children) gather(child, urls);
};

/** The addresses of a page's links once the site is served under `base`. */
const served = (markdown: string, base: string) => {
  const tree = fromMarkdown(markdown);
  remarkBase({ base })(tree);
  const urls: string[] = [];
  gather(tree, urls);
  return urls;
};

test('a link from the site’s root is put under the base, in a list, as an image and by its definition too', () => {
  const page = '[a](/install/#on-a-server)\n\n- **[b](/)**\n\n![c](/c.png)\n\n[d][d]\n\n[d]: /map/\n';
  assert.deepEqual(served(page, '/nemia'), ['/nemia/install/#on-a-server', '/nemia/', '/nemia/c.png', '/nemia/map/']);
  assert.deepEqual(served(page, ''), ['/install/#on-a-server', '/', '/c.png', '/map/'], 'with no base, as written');
});

test('a full address, another host and an anchor of the page stay as written', () => {
  const page = '[a](https://github.com/emyann/nemia)\n\n[b](//host/x)\n\n[c](#here)\n\n[d](other/)\n';
  assert.deepEqual(served(page, '/nemia'), ['https://github.com/emyann/nemia', '//host/x', '#here', 'other/']);
});
