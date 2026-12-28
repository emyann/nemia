/**
 * A page shows more than it says. Every page of the sidebar but those of the groups in `OUTSIDE` holds at most `OPENING` words before the
 * first thing to look at (a block of code, a picture or a diagram), one such visual for every `PER_VISUAL` words, and `WHOLE` words in
 * all. A view drawn beside its JSON (`<Drawn …/>`) is one visual. A block of code of one or two lines ends the opening and counts for no
 * visual, and a table is words. A page is read as its reader sees it, once its fences are filled.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import type { Nodes } from 'mdast';
import { remarkCatalog } from '../src/catalog.ts';
import { remarkGenerated } from '../src/generated.ts';
import { SIDEBAR } from '../src/sidebar.ts';
import { remarkSnippet } from '../src/snippet.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const PAGES = path.join(ROOT, 'apps', 'docs', 'src', 'content', 'docs', 'docs');

const OPENING = 120;
const PER_VISUAL = 400;
const WHOLE = 2500;

/** The sidebar's entries the bound leaves out: what is looked up, and what whoever works on Nemia reads. A group added later is held. */
const OUTSIDE = ['Reference', 'How it works inside', 'Glossary'];

/** The words of a text: what stands between spaces and holds a letter or a digit. */
const wordsOf = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** Whether a node is a view drawn beside its JSON: as a page writes it, or as a `generated` fence does. */
const isDrawn = (node: Nodes) => (node.type === 'html' ? node.value.startsWith('<Drawn ') : 'name' in node && node.name === 'Drawn');

/** What a page's reader meets: its words, those before the first thing to look at, and its visuals. */
const measured = (page: string, text: string) => {
  const tree = fromMarkdown(text.replace(/^---\n[\s\S]*?\n---\n/, ''), {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  for (const fill of [remarkSnippet, remarkCatalog, remarkGenerated]) fill({ root: ROOT })(tree, { path: page });
  const seen = { words: 0, opening: undefined as number | undefined, visuals: 0 };
  const visit = (node: Nodes) => {
    if (node.type === 'code' || node.type === 'image' || isDrawn(node)) {
      seen.opening ??= seen.words;
      if (node.type !== 'code' || node.lang === 'mermaid' || node.value.split('\n').length >= 3) seen.visuals += 1;
    } else if (node.type === 'text' || node.type === 'inlineCode') seen.words += wordsOf(node.value);
    else if ('children' in node) node.children.forEach(visit);
  };
  visit(tree);
  return { ...seen, opening: seen.opening ?? seen.words };
};

/** What a page is over, each with its figure and the fix. */
const overOf = (page: string, text: string) => {
  const { words, opening, visuals } = measured(page, text);
  return [
    ...(opening > OPENING
      ? [`${page}: ${opening} words before the first code block, picture or diagram, past ${OPENING}: show one sooner`]
      : []),
    ...(visuals * PER_VISUAL < words
      ? [`${page}: ${visuals} visuals for ${words} words, fewer than one for every ${PER_VISUAL}: show more, or say less`]
      : []),
    ...(words > WHOLE ? [`${page}: ${words} words, past ${WHOLE}: move what is looked up to a page of the Reference group`] : []),
  ];
};

/** The files of the pages the bound holds, in the sidebar's order. */
const held = () =>
  SIDEBAR.filter(({ label }) => !OUTSIDE.includes(label))
    .flatMap((entry) => entry.items ?? [entry])
    .map(({ link }) => `${link.slice('/docs/'.length, -1) || 'index'}.mdx`);

const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');
const block = (lines: number) => `\n\n\`\`\`sh\n${Array.from({ length: lines }, () => 'line').join('\n')}\n\`\`\`\n\n`;
const TABLE = `\n\n| one | two |\n| --- | --- |\n| three | \`four\` |\n\n`;

test('what is read of a page: headings and tables are words, and its front matter, its code and a picture’s own words are not', () => {
  const page = `---\ntitle: Left out\n---\n\n## A heading\n\nOne — \`two\`.${TABLE}![left out](a.png)${block(3)}`;
  assert.deepEqual(measured('page.mdx', page), { words: 8, opening: 8, visuals: 2 });
  assert.deepEqual(measured('page.mdx', `One.${block(2)}Two.`), { words: 2, opening: 1, visuals: 0 }, 'two lines end the opening alone');
  assert.deepEqual(measured('page.mdx', 'One.\n\n<Drawn view="Prose" />\n\nTwo.'), { words: 2, opening: 1, visuals: 1 }, 'a drawn view');
});

test('REFUSED: a page past each limit, and none at it', () => {
  const page = (opening: number, blocks: number, after: number) => words(opening) + block(3).repeat(blocks) + words(after);
  const table = [
    { at: page(120, 1, 0), past: page(121, 1, 0) },
    { at: page(100, 2, 700), past: page(100, 2, 701) },
    { at: page(100, 7, 2400), past: page(100, 7, 2401) },
    { at: words(100) + block(3) + words(300), past: words(100) + block(2) + words(300) },
  ];
  for (const [i, { at, past }] of table.entries()) {
    assert.deepEqual(overOf('page.mdx', at), [], `row ${i}`);
    assert.equal(overOf('page.mdx', past).length, 1, `row ${i}`);
  }
  assert.equal(overOf('page.mdx', words(100) + TABLE).length, 1, 'a table is no visual');
});

test('every page a reader learns from keeps the bound', () => {
  const pages = held();
  const days = 'nodes gates checks conditions closeouts cards inbox landing budgets roles'.split(' ');
  for (const page of ['index', ...days, 'factories', 'sdlc']) assert.ok(pages.includes(`${page}.mdx`), `${page} is not read`);
  assert.deepEqual(
    pages.flatMap((page) => overOf(page, fs.readFileSync(path.join(PAGES, page), 'utf8'))),
    [],
  );
});
