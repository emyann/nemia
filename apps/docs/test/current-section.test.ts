/**
 * The section being read is plain in the list of a page's sections, the wide one (`starlight-toc`) and the folded one
 * (`mobile-starlight-toc`), in both themes: its text on its fill, and its rule beside an item at rest and on its fill. Read as text from
 * `src/styles/board.css` and the board's colours (`boardColours`), with no browser: the page's faint scan lines are not seen here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ratio, rgbOf } from 'test-kit/contrast';
import { boardColours } from '../src/theme.ts';

const APP = path.join(import.meta.dirname, '..');
const SHEET = fs.readFileSync(path.join(APP, 'src', 'styles', 'board.css'), 'utf8');
const COLOURS = boardColours(path.join(APP, '..', '..'));

/** WCAG's least contrast of a text on its ground, and of a mark beside what it is told from. */
const TEXT = 4.5;
const MARK = 3;

/** The current item of each list, the wide and the folded, and the ground its list lies on. */
const LISTS = [
  { current: "starlight-toc a[aria-current='true']", ground: 'var(--sl-color-bg)' },
  { current: "mobile-starlight-toc a[aria-current='true']", ground: 'var(--sl-color-black)' },
];

/** What a block of declarations gives each property. */
const given = (block: string) => new Map([...block.matchAll(/([\w-]+):\s*([^;{}]+)(?=;|$)/g)].map((m) => [m[1], m[2].trim()]));

/**
 * How each theme draws the current item by the rule of `sheet` that names both lists: the ratio of its text on its fill, the least ratio
 * of its rule beside each list's ground and its fill, and the rule's width in pixels.
 */
const drawnBy = (sheet: string, colours: string) => {
  const rules = [...sheet.replace(/\/\*[\s\S]*?\*\/|@import[^;]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selectors, block]) => ({
    selectors: selectors.split(',').map((each) => each.trim()),
    block: given(block),
  }));
  const item = rules.find(({ selectors }) => LISTS.every(({ current }) => selectors.includes(current)))?.block;
  assert.ok(item, 'one rule of board.css draws the current item of both lists');
  const root = rules.find(({ selectors }) => selectors.includes(':root'))?.block ?? new Map<string, string>();
  const [dark, light] = colours.split(":root[data-theme='light']").map((scheme) => given(scheme.replace(/^[^{]*\{|\}$/g, '')));
  return Object.entries({ dark, light }).map(([theme, roles]) => {
    const colour = (value: string) => {
      let read = value;
      for (let name = /^var\((--[\w-]+)\)$/.exec(read)?.[1]; name; name = /^var\((--[\w-]+)\)$/.exec(read)?.[1])
        read = root.get(name) ?? roles.get(name) ?? `${name}, which nothing gives`;
      return rgbOf(read);
    };
    const [, width, ink] = /^inset (\d+)px 0 0 (var\(.+\))$/.exec(item.get('box-shadow') ?? '') ?? [];
    assert.ok(width && ink, 'the current item has a rule at its start, an inset box-shadow');
    const fill = colour(item.get('background-color') ?? '');
    const beside = [fill, ...LISTS.map(({ ground }) => colour(ground))];
    return {
      theme,
      text: ratio(colour(item.get('color') ?? ''), fill),
      mark: Math.min(...beside.map((each) => ratio(colour(ink), each))),
      width: Number(width),
    };
  });
};

test('the current section’s text reads on its fill, and its rule stands out from an item at rest, in both themes', () => {
  const drawn = drawnBy(SHEET, COLOURS);
  assert.deepEqual(
    drawn.map(({ theme }) => theme),
    ['dark', 'light'],
  );
  for (const { theme, text, mark, width } of drawn) {
    assert.ok(text >= TEXT, `${theme}: the text reads at ${text.toFixed(2)}:1 on its fill`);
    assert.ok(mark >= MARK, `${theme}: the rule stands at ${mark.toFixed(2)}:1`);
    assert.ok(width > 0, `${theme}: the rule has a width, a sign besides colour`);
  }
});

test('REFUSED: a rule or a text drawn in the hairline’s colour falls under its number', () => {
  const list = LISTS.map(({ current }) => current).join(',\n');
  const sheet = (color: string, rule: string) =>
    `:root { --sl-color-bg: var(--md-sys-color-background); --sl-color-black: var(--md-sys-color-background); }\n${list} {
      background-color: var(--md-sys-color-secondary-container); color: var(${color}); box-shadow: inset 3px 0 0 var(${rule}); }`;
  const [ink, hairline] = ['--md-sys-color-on-surface', '--md-sys-color-outline-variant'];
  for (const { theme, text, mark } of drawnBy(sheet(ink, hairline), COLOURS)) assert.ok(mark < MARK && text >= TEXT, theme);
  for (const { theme, text, mark } of drawnBy(sheet(hairline, ink), COLOURS)) assert.ok(text < TEXT && mark >= MARK, theme);
});
