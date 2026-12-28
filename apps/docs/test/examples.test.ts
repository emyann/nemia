/**
 * The views the site draws (`src/views/examples.ts`): each part of the catalog has one that draws it from its field and not as the JSON a
 * part falls back to, what is only read holds nothing to press, and a page that names none is refused, naming the page.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TriedView, WholeView } from 'ui/parts';
import { writtenViewOf } from 'ui/facts/writtenView';
import { EXAMPLES, exampleFor, plainOf, type Example } from '../src/views/examples.ts';
import { partsListed } from '../src/views/parts.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** Each part listed that no example is named for, worded with the fix. */
const undrawn = (listed: string[], held: string[]) =>
  listed.filter((part) => !held.includes(part)).map((part) => `${part} has no example: add one to EXAMPLES in src/views/examples.ts`);

const viewOf = ({ view, schema, output }: Example) => writtenViewOf(view, schema, output);

/** The HTML of an example, as the build writes it: read, or answered. */
const htmlOf = (example: Example, how: typeof WholeView | typeof TriedView = WholeView) =>
  renderToStaticMarkup(createElement(how, { view: viewOf(example), plain: plainOf(example) }));

/** What a reader presses, ticks or types in. */
const PRESSED = /<(?:button|input|select|textarea)\b/;

test('REFUSED: a part of the catalog with no example', () => {
  assert.deepEqual(undrawn(['Prose', 'Chart'], ['Prose']).length, 1);
  assert.ok(undrawn(['Prose', 'Chart'], ['Prose'])[0]?.startsWith('Chart'));
  const listed = partsListed(ROOT);
  assert.ok(listed.includes('Prose') && listed.includes('Questions'), `the catalog was read as ${listed.join(', ')}`);
  assert.deepEqual(undrawn(listed, Object.keys(EXAMPLES)), []);
});

test('REFUSED: a page that names no example, by the page and the name', () => {
  assert.throws(
    () => exampleFor('Chart', '/docs/closeout-views/'),
    (error: Error) => error.message.includes('/docs/closeout-views/') && error.message.includes('"Chart"'),
  );
  assert.equal(exampleFor('Prose', '/docs/closeout-views/'), EXAMPLES.Prose);
});

test('each example draws the part it is named for, from what its closeout holds', () => {
  for (const [name, example] of Object.entries(EXAMPLES)) {
    if (name === 'closeout') continue;
    const types = Object.values(viewOf(example).elements).map((element) => element.type);
    assert.ok(types.includes(name as (typeof types)[number]), `${name} draws ${types.join(', ')}`);
    if (name !== 'Json') assert.doesNotMatch(htmlOf(example), /<pre\b/, `${name} is drawn as its JSON`);
  }
});

test('what is only read holds nothing to press, and what moves or is answered does', () => {
  for (const [name, example] of Object.entries(EXAMPLES)) {
    if (example.draws === 'reads') assert.doesNotMatch(htmlOf(example), PRESSED, name);
    else assert.match(htmlOf(example, example.draws === 'answers' ? TriedView : WholeView), PRESSED, name);
  }
});
