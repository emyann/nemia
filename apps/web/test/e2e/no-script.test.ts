/**
 * That a reader with no script sees the pictures of a file: `ui`'s `FilesFrame` as a server writes it, over the sheets of Storybook's
 * static build (`stories/built.ts`), in a page whose scripts are off and in one whose scripts are on but never reach the frame, which goes
 * on saying it reads. The documentation site draws a closeout's files so. No story shows it, since a story is drawn by a script. `npm run
 * e2e -- --look` runs this, and a whole `npm run e2e` first; it needs Chromium.
 */
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import { createElement, type ComponentProps } from 'react';
import { renderToString } from 'react-dom/server';
import { scratch } from 'test-kit/scratch';
import { FilesFrame } from 'ui/parts';
import { WAITED } from '../waits.ts';
import { storybookFor } from './stories/built.ts';

let browser: Browser;
let sheets: string;
beforeAll(async () => {
  const dir = await storybookFor(scratch('nemia-no-script-storybook-'));
  sheets = fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.startsWith('assets') && file.endsWith('.css'))
    .map((file) => `<style>${fs.readFileSync(path.join(dir, file), 'utf8')}</style>`)
    .join('');
  browser = await chromium.launch();
}, WAITED.timeout);
afterAll(() => browser?.close());

/** A picture of its own size, at an address that holds it. */
const picture = (width: number, height: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>`)}`;

type Shown = ComponentProps<typeof FilesFrame>['files'][number];
const WIDE = picture(1440, 900);
const TALL = picture(300, 1200);
const SAID = { id: 'one', name: 'inbox.png', says: null };
const PAIR: Shown = { ...SAID, kind: 'pair', before: WIDE, after: TALL, thumb: WIDE, full: { before: WIDE, after: TALL } };
const ALONE: Shown = { ...SAID, kind: 'picture', src: TALL, thumb: TALL, full: TALL };

/** What a page `width` wide shows of `file`: what is said and seen in the frame, and where each picture seen lies in it. */
async function shownOf(file: Shown, width: number, javaScriptEnabled: boolean) {
  const frame = createElement(FilesFrame, { files: [file], shown: file.id, onShow: () => {}, read: null, markdown: String, others: [] });
  const page = await browser.newPage({ javaScriptEnabled, viewport: { width, height: 800 } });
  try {
    await page.setContent(`<!doctype html>${sheets}<body>${renderToString(frame)}</body>`, { waitUntil: 'load' });
    const box = (await page.locator('[data-ticked-frame]').boundingBox())!;
    const seen = await page.locator('[data-ticked-frame] img:visible').all();
    const pictures = await Promise.all(seen.map(async (img) => ({ name: await img.getAttribute('alt'), at: (await img.boundingBox())! })));
    const tags = await page.locator('[data-side-tag]:visible').allTextContents();
    return {
      box,
      pictures,
      tags,
      reading: await page.getByText('Reading picture…').isVisible(),
      blocks: await page.locator('[data-slot="skeleton"]:visible').count(),
    };
  } finally {
    await page.context().close();
  }
}

type Seen = Awaited<ReturnType<typeof shownOf>>;

/** Asserts each picture lies whole in the frame, in its own proportions and drawn. */
const whole = ({ box, pictures }: Seen, ratios: readonly number[]) =>
  pictures.forEach(({ name, at }, index) => {
    assert.ok(at.width > 20 && at.x >= box.x && at.x + at.width <= box.x + box.width, `${name} across: ${JSON.stringify({ at, box })}`);
    assert.ok(at.y >= box.y && at.y + at.height <= box.y + box.height, `${name} down: ${JSON.stringify({ at, box })}`);
    assert.ok(Math.abs(at.width / at.height - ratios[index]!) < 0.02, `${name} keeps its proportions`);
  });

for (const width of [360, 1280])
  test(`with no script a pair is shown side by side and a picture whole, and nothing says it reads, at ${width} px`, WAITED, async () => {
    const pair = await shownOf(PAIR, width, false);
    assert.deepEqual(
      pair.pictures.map(({ name }) => name),
      ['inbox.png, before', 'inbox.png, after'],
    );
    assert.deepEqual([pair.tags, pair.reading, pair.blocks], [['Before', 'After'], false, 0]);
    whole(pair, [1440 / 900, 300 / 1200]);
    const [before, after] = pair.pictures;
    assert.ok(before!.at.x + before!.at.width <= after!.at.x, 'neither covers the other');

    const alone = await shownOf(ALONE, width, false);
    assert.deepEqual([alone.pictures.length, alone.reading, alone.blocks], [1, false, 0]);
    whole(alone, [300 / 1200]);
  });

test('where scripts run, the same page holds the pictures back until they are read', WAITED, async () => {
  for (const file of [PAIR, ALONE]) {
    const { pictures, tags, reading } = await shownOf(file, 1280, true);
    assert.deepEqual([pictures, tags, reading], [[], [], true]);
  }
});
