import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { widthPast } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { store } from '../world.ts';

/** The standing mark, in the machine bar. */
const markOf = (page: Page) => page.locator('footer[data-machine-bar] [data-wall-mark] a');

/** The wall's row on Setup, reading `word`. */
const rowOf = (page: Page, word: 'bare' | 'missing') => page.locator(`article[data-setup] li#wall[data-wall="${word}"]`);

/** The switch's label, which a press lands on. */
const switchOf = (page: Page) => page.locator('li#wall label[data-wall-switch]');

/** Opens `route` at `width`; refuses unless the mark stands there and the page does not run past its window. */
async function stands(page: Page, route: string, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(new URL(route, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  await expectVisible(markOf(page), `the mark stands on ${route} at ${width}`);
  const past = await widthPast(page);
  if (past > 0) throw new Refused(`${route} at ${width} keeps inside its window with the mark — it runs ${past}px past`);
}

/** Presses the mark; refuses unless Setup opens with the wall's row inside the window. */
async function leadsToTheRow(page: Page) {
  await markOf(page).click();
  await expectVisible(rowOf(page, 'bare'), "the mark opens Setup, the wall's row reading Bare");
  await idle(page);
  const { top, room } = await rowOf(page, 'bare').evaluate((row) => ({ top: row.getBoundingClientRect().top, room: window.innerHeight }));
  if (top < 0 || top >= room) throw new Refused(`the row is in view once the mark is pressed — its top is at ${top} of ${room}`);
}

export default {
  /**
   * The machine's wall, wired whole: the e2e's machine makes none (`UNWALLED`) and its store holds a person's word, so sessions run
   * bare. The mark stands in the machine bar of two pages, wide and at a phone's width, with nothing past the window; pressed, it opens
   * Setup at the wall's row. The switch there takes the word back, the store's file gone, the row Missing and the mark away with no
   * reload; switched on and allowed, all three are back. What each word draws is WallRow's stories'. The store's file is put back byte
   * for byte, and the window's size.
   */
  name: 'wall',
  route: '/factories/default',
  expect: async (page) => {
    const file = path.join(store!, 'bare.json');
    const found = fs.readFileSync(file);
    const size = page.viewportSize();
    try {
      for (const width of [1280, 360]) {
        await stands(page, '/runs', width);
        await stands(page, '/factories/default', width);
        await leadsToTheRow(page);
      }
      await switchOf(page).click();
      await expectVisible(rowOf(page, 'missing'), 'taken back, the row reads Missing');
      await expectCount(markOf(page), 0, 'and the mark is gone, with no reload');
      if (fs.existsSync(file)) throw new Refused(`the word is taken back once the api answered — ${file} is still there`);
      await switchOf(page).click();
      await page.locator('[data-wall-folds="ask"]').getByRole('button', { name: 'Allow', exact: true }).click();
      await expectVisible(rowOf(page, 'bare'), 'allowed, the row reads Bare');
      await expectVisible(markOf(page), 'and the mark is back');
      if (!fs.existsSync(file)) throw new Refused(`the word stands once the api answered — ${file} is not there`);
      await idle(page);
    } finally {
      fs.writeFileSync(file, found);
      if (size) await page.setViewportSize(size);
      await idle(page);
    }
  },
} satisfies PageSpec;
