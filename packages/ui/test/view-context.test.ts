/**
 * A view drawn from plain state alone (`readContextOf`): what a preview answers (`ViewPreview`) is that state as it stands, with no run and
 * no step, and its asks and budgets are drawn from it read only.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ViewPreview } from 'objects';
import { readContextOf, type ViewPlain } from 'ui/facts/viewContext';
import { Asks, Budgets } from 'ui/parts';
import { ASKS, budgetsOf } from 'ui/stories/asked';

type Plain = NonNullable<ViewPreview['drawn']>['plain'];

const PLAIN: Plain = {
  state: 'open',
  data: {
    output: { found: 'It holds.' },
    questions: {},
    titles: {},
    budgets: budgetsOf('proposed'),
    changes: null,
    asks: [ASKS.open],
    files: [],
    owed: null,
  },
};

test('the state a preview answers, read back from JSON, draws its parts with a run and a step that name none', () => {
  const plain: ViewPlain = JSON.parse(JSON.stringify(PLAIN)) as Plain;
  const context = readContextOf(plain);
  assert.deepEqual([context.state, context.data.run, context.data.step], ['open', '', 'this step']);
  for (const part of [Asks, Budgets]) {
    const html = renderToStaticMarkup(createElement(part, { context }));
    assert.ok(html.length > 0);
    assert.doesNotMatch(html, /<input|undefined/);
  }
});
