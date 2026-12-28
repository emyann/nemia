/**
 * The drawings' sheet and the site's own, kept out of each other. Tailwind builds `src/views/views.css` as Vite does, and `scopedViews`
 * keeps every rule of it under `[data-parts]` and reads its dark scheme from the docs' theme select. The other way, a rule of
 * `src/styles/board.css` that could reach an element of a drawing leaves the drawings out.
 */
import { beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import postcss, { type Rule } from 'postcss';
import { scopedViews } from '../src/views/scoped.ts';

const VIEWS = path.join(import.meta.dirname, '..', 'src', 'views');
const SHEET = path.join(VIEWS, 'views.css');
const BOARD = path.join(import.meta.dirname, '..', 'src', 'styles', 'board.css');

/** The rules of a sheet that name elements of the page: none nested in another, and no step of a keyframe. */
const rulesOf = (css: string) => {
  const rules: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    for (let at = rule.parent; at && at.type !== 'root'; at = at.parent as typeof at)
      if (at.type === 'rule' || ('name' in at && String(at.name).endsWith('keyframes'))) return;
    rules.push(rule);
  });
  return rules;
};

/** Each selector of the drawings' sheet that could reach an element outside a drawing. */
const loose = (css: string) => rulesOf(css).flatMap((rule) => rule.selectors.filter((selector) => !selector.includes('[data-parts]')));

/** What `scopedViews` makes of a sheet at the drawings' path. */
const scoped = (css: string, from = SHEET) => postcss([scopedViews()]).process(css, { from }).css;

const sheet = { tailwind: '', site: '' };

beforeAll(async () => {
  const compiler = await compile(fs.readFileSync(SHEET, 'utf8'), { base: VIEWS, onDependency: () => {} });
  sheet.tailwind = compiler.build(new Scanner({ sources: compiler.sources }).scan());
  sheet.site = scoped(sheet.tailwind);
});

test('REFUSED: the drawings’ sheet as Tailwind writes it, which styles the page around a drawing; scoped, it does not', () => {
  assert.ok(sheet.tailwind.includes('.focus-visible\\:outline-solid'), 'the sheet holds the classes the kit writes');
  assert.ok(loose(sheet.tailwind).length > 100, 'with no plugin, its rules reach the page');
  assert.deepEqual(loose(sheet.site), []);
  assert.equal(rulesOf(sheet.site).length >= rulesOf(sheet.tailwind).length, true, 'no rule is lost');
});

test('dark is the docs’ own theme and never the system’s, and reduced motion stays the system’s', () => {
  assert.match(sheet.tailwind, /prefers-color-scheme/);
  assert.doesNotMatch(sheet.site, /prefers-color-scheme/);
  assert.match(sheet.site, /prefers-reduced-motion/);
  const grounds = rulesOf(sheet.site)
    .filter((rule) => rule.nodes.some((node) => node.type === 'decl' && node.prop === '--md-sys-color-background'))
    .map((rule) => rule.selector.includes("[data-theme='light']"));
  assert.deepEqual(grounds, [false, true], 'the role is given light, then dark unless its reader chose light');
});

test('what the plugin does to a rule: the page’s root is the drawing, a dark rule stands under the theme, and a face is left alone', () => {
  const planted = [
    ':root, body { color: red }',
    '.a .b { color: red }',
    '@media (prefers-color-scheme: dark) { :root { color: blue } }',
    '.c { @media (prefers-color-scheme: dark) { color: blue } }',
    '@keyframes k { from { top: 0 } }',
  ].join('\n');
  const kept = rulesOf(scoped(planted)).map((rule) => rule.selector.replace(/\s+/g, ' '));
  assert.deepEqual(kept, [
    '[data-parts], [data-parts]',
    ':where([data-parts]) .a .b',
    ":where(:root:not([data-theme='light'])) [data-parts]",
    ':where([data-parts]) .c',
  ]);
  assert.ok(scoped(planted).includes('from { top: 0 }'));
  assert.equal(scoped(planted, BOARD), planted, 'a sheet of the site is passed through');
  assert.throws(() => scoped('@media (prefers-color-scheme: light) { .a { color: red } }'), { name: 'CssSyntaxError', line: 1 });
});

/** The site's classes a drawing stands under: a rule that names no other reaches what is in it. */
const AROUND = /\.sl-markdown-content(?![\w-])|:root|\[data-theme[^\]]*\]/g;

/** Each selector of the site's sheet that reaches an element by its tag or its state alone, and leaves no drawing out. */
const intoDrawings = (css: string) =>
  rulesOf(css)
    .flatMap((rule) => rule.selectors)
    .filter((selector) => !selector.includes('[data-parts]') && !selector.includes('.not-content *'))
    .filter((selector) => {
      const named = selector.replace(AROUND, '').trim();
      return named !== '' && named !== 'body' && !/[.#[]/.test(named) && !/[a-z]-[a-z]+ /.test(named);
    });

test('REFUSED: a rule of the site’s own sheet that reaches into a drawing', () => {
  const planted =
    'p { color: red }\n.sl-markdown-content td { color: red }\n.site-title span { color: red }\n:focus-visible { color: red }';
  assert.deepEqual(intoDrawings(planted), ['p', '.sl-markdown-content td', ':focus-visible']);
  assert.deepEqual(intoDrawings('p:not(:where([data-parts] *)) { color: red }'), []);
  assert.deepEqual(intoDrawings(fs.readFileSync(BOARD, 'utf8')), [], 'add `:not(:where([data-parts] *))` to each, in src/styles/board.css');
});
