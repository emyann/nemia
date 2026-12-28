/**
 * What a part does without what a surface may lend it (`ViewLends`) or hand it to write with (`ViewDoes`): whoever may answer, it is read
 * where nothing hears an answer, a run is its title in words where nothing links, and a text is a link where nothing reads it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readContextOf, type ViewContext } from 'ui/facts/viewContext';
import { Asks, Budgets, Changes, Files } from 'ui/parts';
import { ASKS, budgetsOf, EVERY_CHANGE, OWED, owed } from 'ui/stories/asked';
import { EVERY_KIND } from 'ui/stories/handed';

/** A context whose viewer may answer and tick, with nothing that writes and nothing lent, `over` altering what it can do. */
const contextOf = (over: Partial<Pick<ViewContext, 'does' | 'lends'>> = {}) => {
  const read = readContextOf({
    state: 'open',
    data: {
      run: 'r-1',
      step: 'design',
      output: {},
      budgets: budgetsOf('proposed'),
      changes: EVERY_CHANGE,
      asks: Object.values(ASKS),
      files: EVERY_KIND,
      owed: owed(OWED.home, OWED.text),
    },
  });
  return { ...read, may: { answer: true, tick: true }, ...over } satisfies ViewContext;
};

const drawn = (context: ViewContext) => ({
  budgets: renderToStaticMarkup(createElement(Budgets, { context })),
  changes: renderToStaticMarkup(createElement(Changes, { context })),
  asks: renderToStaticMarkup(createElement(Asks, { context })),
  asked: renderToStaticMarkup(createElement(Files, { context, which: 'asked' })),
});

test('a part whose viewer may answer offers no field, box or choice where nothing hears it, and one of each where something does', () => {
  const heard = () => undefined;
  const deaf = drawn(contextOf());
  for (const [part, html] of Object.entries(deaf)) assert.doesNotMatch(html, /type="(?:text|checkbox)"|data-answer=/, part);
  const read = contextOf();
  const hears = drawn(
    contextOf({
      does: { ...read.does, amounts: heard, changes: heard, files: heard },
      lends: { ...read.lends, Ticking: ({ met, children }) => children({ done: met, onTick: heard, error: null }) },
    }),
  );
  assert.match(hears.budgets, /<input/);
  assert.match(hears.changes, /type="checkbox"/);
  assert.match(hears.asks, /type="checkbox"/);
  assert.match(hears.asked, /data-answer="accept"/);
});

test('what a wait is on is its title in words where nothing links it, and linked where something does', () => {
  const title = String(ASKS.open.on?.title);
  const words = drawn(contextOf()).asks;
  assert.ok(words.includes(title));
  assert.doesNotMatch(words, /<a /);
  const { lends } = contextOf();
  const linked = drawn(contextOf({ lends: { ...lends, Linked: ({ to, children }) => createElement('a', { href: to.name }, children) } }));
  assert.match(linked.asks, /<a href="quick-7c2f"/);
});

test('a text is a link to itself where nothing reads it, and stands in the frame where something does', () => {
  const plate = /aria-label="notes\.md/;
  const handed = (context: ViewContext) => renderToStaticMarkup(createElement(Files, { context, which: 'handed' }));
  const alone = handed(contextOf());
  assert.match(alone, /<a [^>]*href="[^"]*notes\.md"/);
  assert.doesNotMatch(alone, plate);
  const { lends } = contextOf();
  assert.match(handed(contextOf({ lends: { ...lends, FileText: ({ children }) => children({ state: 'out' }) } })), plate);
});
