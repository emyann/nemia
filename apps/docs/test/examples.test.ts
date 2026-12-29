/**
 * The views the site draws (`src/views/examples.ts`, and the builtin skill's worked step by `src/views/worked.ts`): each part of the
 * catalog has one that draws it from its field and not as the JSON a part falls back to, what is only read holds nothing to press, a gate
 * is filled as a gate and not as a closeout, and a page that names none is refused, naming the page.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TriedView, WholeView } from 'ui/parts';
import { EXAMPLES, exampleFor, plainOf, type Example } from '../src/views/examples.ts';
import { filledOf } from '../src/views/filled.ts';
import { partsListed } from '../src/views/parts.ts';
import { WORKED, workedOf } from '../src/views/worked.ts';
import { scratch } from 'test-kit/scratch';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** Each part listed that no example is named for, worded with the fix. */
const undrawn = (listed: string[], held: string[]) =>
  listed.filter((part) => !held.includes(part)).map((part) => `${part} has no example: add one to EXAMPLES in src/views/examples.ts`);

const WORK = workedOf(ROOT);

/** Every view a page may draw, by name. */
const DRAWN: Record<string, Example> = { ...EXAMPLES, ...WORK };

/** The HTML of an example, as the build writes it: read, or answered. */
const htmlOf = (example: Example, how: typeof WholeView | typeof TriedView = WholeView) =>
  renderToStaticMarkup(createElement(how, { view: filledOf(example), plain: plainOf(example) }));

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
  const page = '/docs/closeout-views/';
  assert.throws(() => exampleFor('Chart', page, WORK), { cause: { name: 'Chart', page } });
  assert.equal(exampleFor('Prose', page, WORK), EXAMPLES.Prose);
  assert.equal(exampleFor('survey', page, WORK), WORK.survey);
});

test('each example draws the part it is named for, from what its closeout holds', () => {
  for (const [name, example] of Object.entries(DRAWN)) {
    if (!partsListed(ROOT).includes(name)) continue;
    const types = Object.values(filledOf(example).elements).map((element) => element.type);
    assert.ok(types.includes(name as (typeof types)[number]), `${name} draws ${types.join(', ')}`);
    if (name !== 'Json') assert.doesNotMatch(htmlOf(example), /<pre\b/, `${name} is drawn as its JSON`);
  }
});

test('what is only read holds nothing to press, and what moves or is answered does', () => {
  for (const [name, example] of Object.entries(DRAWN)) {
    if (example.draws === 'reads') assert.doesNotMatch(htmlOf(example), PRESSED, name);
    else assert.match(htmlOf(example, example.draws === 'moves' ? WholeView : TriedView), PRESSED, name);
  }
});

/** The nodes a view's root holds, in order. */
const topOf = (example: Example) => {
  const { root, elements } = filledOf(example);
  return elements[root]?.children;
};

test('the worked step shows its rooms once in its closeout, and its gate leaves its report out and holds the budgets', () => {
  const bound = Object.entries(filledOf(WORK.survey).elements).filter(([, node]) => JSON.stringify(node.props).includes('/output/rooms'));
  assert.deepEqual(
    bound.map(([key, node]) => [key, node.type]),
    [['field:rooms', 'Table']],
  );
  assert.deepEqual(topOf(WORK.survey), ['field:report', 'work', 'field:budgets'], 'the budgets it does not place are added');
  assert.deepEqual(topOf(WORK.surveyGate), ['count', 'field:rooms', 'field:budgets']);
  assert.match(htmlOf(WORK.survey), /survey<\/[^>]+> proposes/, 'the budgets are said to be the survey’s');
  assert.deepEqual(topOf(WORK.surveyDefault), ['field:report', 'field:rooms', 'field:budgets'], 'with no view, each field as declared');
});

test('a gate’s view that leaves its question out shows it after the rest, and one with no view is Nemia’s', () => {
  assert.deepEqual(topOf(EXAMPLES.gate), ['field:report', 'files', 'risks', 'field:questions']);
  assert.deepEqual(topOf({ ...EXAMPLES.gate, view: null }), ['field:questions', 'hands-on']);
});

test('REFUSED: a worked example whose agent holds no gate view, by its file', () => {
  const root = scratch('docs-worked-');
  fs.mkdirSync(path.dirname(path.join(root, WORKED)), { recursive: true });
  fs.writeFileSync(path.join(root, WORKED), fs.readFileSync(path.join(ROOT, WORKED), 'utf8').replace('  gateView:\n', '  other:\n'));
  assert.throws(() => workedOf(root), { cause: { file: WORKED } });
});
