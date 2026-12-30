/**
 * That a view drawn from plain data alone opens what a press opens, on a page that gives its parts no Motion of its own, as the
 * documentation site's does: `ui`'s `WholeView` and `TriedView` drawn to HTML, bundled for the browser and hydrated over it, under the
 * sheets of Storybook's static build; and that the same part does on the board, in its story. The browser draws motion here, where the
 * stories' own run asks for none. `npm run e2e -- --look` runs this, and a whole `npm run e2e` first; it needs Chromium.
 */
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import { createElement, type ComponentProps } from 'react';
import { renderToString } from 'react-dom/server';
import { scratch } from 'test-kit/scratch';
import { TriedView, WholeView } from 'ui/parts';
import { build } from 'vite';
import { WAITED } from '../waits.ts';
import { met } from './caught.ts';
import { openStory, serveBuilt, storybookFor } from './stories/built.ts';

const PARTS = { WholeView, TriedView };
type Drawn = { part: keyof typeof PARTS } & ComponentProps<typeof WholeView>;

/** What the browser runs: the view hydrated over its HTML, and the page marked once it is. */
const CLIENT = `
  import { createElement, useEffect } from 'react';
  import { hydrateRoot } from 'react-dom/client';
  import { TriedView, WholeView } from 'ui/parts';
  const { part, ...props } = JSON.parse(document.getElementById('given').textContent);
  function Hydrated() {
    useEffect(() => void (document.body.dataset.hydrated = ''), []);
    return createElement({ TriedView, WholeView }[part], props);
  }
  hydrateRoot(document.getElementById('root'), createElement(Hydrated));
`;

let browser: Browser;
let stories: { at: string; close: () => void };
let pages: { at: string; close: () => void };
let site: string;
let sheets: string;
beforeAll(async () => {
  const dir = await storybookFor(scratch('nemia-plain-view-storybook-'));
  sheets = fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.startsWith('assets') && file.endsWith('.css'))
    .map((file) => `<style>${fs.readFileSync(path.join(dir, file), 'utf8')}</style>`)
    .join('');
  site = scratch('nemia-plain-view-');
  await build({
    root: path.resolve(import.meta.dirname, '../..'),
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'the-page',
        resolveId: (id) => (id === 'the-page' ? path.join(import.meta.dirname, 'the-page.js') : undefined),
        load: (id) => (id.endsWith('the-page.js') ? CLIENT : undefined),
      },
    ],
    build: {
      outDir: site,
      emptyOutDir: false,
      minify: false,
      rollupOptions: { input: 'the-page', output: { entryFileNames: 'page.js' } },
    },
  });
  stories = await serveBuilt(dir);
  pages = await serveBuilt(site);
  browser = await chromium.launch();
}, WAITED.timeout);
afterAll(async () => {
  await browser?.close();
  stories?.close();
  pages?.close();
});

/** The view `drawn` on a page `width` wide, hydrated, given to `run` and closed after. */
async function hydrated({ part, view, plain }: Drawn, width: number, run: (page: Page) => Promise<void>) {
  const given = JSON.stringify({ part, view, plain });
  const html = renderToString(createElement(PARTS[part], { view, plain }));
  fs.writeFileSync(
    path.join(site, 'index.html'),
    `<!doctype html>${sheets}<body><div id="root">${html}</div><script type="application/json" id="given">${given}</script><script type="module" src="/page.js"></script></body>`,
  );
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    await page.goto(pages.at);
    await page.locator('body[data-hydrated]').waitFor();
    await run(page);
  } finally {
    await page.context().close();
  }
}

/** Waits until what `part` selects, one alone, is seen whole: opaque, and neither it nor a box around it hides any of what it holds. */
const seenWhole = (page: Page, part: string) =>
  met(page, `${part} is seen whole`, part, (timeout) =>
    page.waitForFunction(
      (part) => {
        const found = [...document.querySelectorAll<HTMLElement>(part)];
        if (found.length !== 1 || found[0].getBoundingClientRect().height < 10) return false;
        for (let box: HTMLElement | null = found[0]; box !== null && box !== document.body; box = box.parentElement) {
          const { opacity, overflowY } = getComputedStyle(box);
          if (opacity !== '1' || (overflowY !== 'visible' && box.scrollHeight > box.clientHeight + 1)) return false;
        }
        return true;
      },
      part,
      { timeout },
    ),
  );

const PAGES = [
  { page: 'Install', words: 420, state: 'done' },
  { page: 'Upgrade', words: 610, state: 'to check' },
  { page: 'Remove', words: 80, state: 'done' },
];
const ITEMS: Drawn = {
  part: 'WholeView',
  view: {
    root: 'pages',
    elements: { pages: { type: 'Items', props: { items: PAGES, name: ['page'], tag: 'state' }, children: [] } },
  },
  plain: { state: 'settled', data: { run: 'r-1', step: 'write', output: { pages: PAGES } } },
};

/** Presses each row of the list in turn, back to the first, and asserts that its item's fields alone are then drawn, whole. */
async function eachOpens(page: Page) {
  const rows = page.locator('[data-items] button[aria-expanded]');
  const count = await rows.count();
  assert.ok(count > 2, `${count} rows`);
  for (const at of [...Array(count).keys()].slice(1).concat(0)) {
    await rows.nth(at).click();
    await seenWhole(page, `[data-items] li:nth-child(${at + 1}) [data-item-detail]`);
    await met(page, 'the one before is gone', '[data-item-detail]', (timeout) =>
      page.waitForFunction(() => document.querySelectorAll('[data-item-detail]').length === 1, null, { timeout }),
    );
  }
}

for (const width of [360, 1280])
  test(`each item pressed shows its fields, whole, on a page of plain data ${width} px wide`, WAITED, () =>
    hydrated(ITEMS, width, eachOpens),
  );

for (const story of ['run-items--narrow', 'run-items--wide'])
  test(`each item pressed shows its fields, whole, on the board: ${story}`, WAITED, async () => {
    const page = await openStory(browser, stories.at, 'dark', story);
    try {
      await eachOpens(page);
    } finally {
      await page.context().close();
    }
  });

test('a thing ticked says it is done, whole, on a page of plain data', WAITED, () => {
  const domain = { name: 'domain', kind: 'do' as const, words: 'Point the domain at the new site', why: 'Only its owner can.' };
  const open = { state: 'open' as const, metAt: null, metBy: null, on: null, before: [], holds: false, command: null };
  const asks = [{ ...domain, ...open, field: 'asks' }];
  const view = { root: 'asks', elements: { asks: { type: 'Asks' as const, props: { field: 'asks' }, children: [] } } };
  const plain = { state: 'open' as const, data: { run: 'r-1', step: 'write', output: {}, asks } };
  return hydrated({ part: 'TriedView', view, plain }, 360, async (page) => {
    await page.locator('label', { hasText: 'Done' }).click();
    await seenWhole(page, '[data-ask-done]');
  });
});
