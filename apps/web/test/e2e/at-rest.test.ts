/**
 * That a story its play left at rest is at rest in its picture, however late the focus comes back: React Aria gives it back to what
 * opened a list in an animation frame after the list has left the page, and the preview puts it down then (`keptAtRest`, `ui`'s
 * `stories/play.ts`). The story is opened alone in Storybook's static build (`stories/built.ts`) with its frames' callbacks run late,
 * which forces the order a slow machine gave by chance. `npm run e2e -- --look` runs this, and a whole `npm run e2e` first; it needs
 * Chromium.
 */
import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { chromium, type Browser } from 'playwright';
import { scratch } from 'test-kit/scratch';
import { WAITED } from '../waits.ts';
import { openStory, serveBuilt, storybookFor } from './stories/built.ts';

/** How late each frame's callback runs, in milliseconds: longer than a play takes to put the focus down once it saw the list gone. */
const LATE = 80;

let browser: Browser;
let served: { at: string; close: () => void };
beforeAll(async () => {
  const dir = await storybookFor(scratch('nemia-at-rest-storybook-'));
  served = await serveBuilt(dir);
  browser = await chromium.launch();
}, WAITED.timeout);
afterAll(async () => {
  await browser?.close();
  served?.close();
});

test('a story that closes a list and puts the focus down has it down still when the focus comes back late', WAITED, async () => {
  const page = await openStory(browser, served.at, 'dark', 'factory-endsfield--after', { late: LATE, still: true });
  try {
    const held = await page.evaluate(async () => {
      for (let frame = 0; frame < 4; frame += 1) await new Promise((drawn) => requestAnimationFrame(drawn));
      return document.activeElement?.tagName;
    });
    assert.equal(await page.getByRole('button', { name: /Length/ }).count(), 1, 'the play chose from the list');
    assert.equal(held, 'BODY');
  } finally {
    await page.context().close();
  }
});
