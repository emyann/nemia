import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, sameIn, themeOf } from '../board.ts';
import { expectVisible, idle, Refused } from '../checks.ts';
import { launch, type PageSpec } from '../visit.ts';
import { OUT, photographing } from '../world.ts';

/** The page's content box (the frame grid's span) and what it needs, as drawn now. */
const spanOf = (page: Page) =>
  page
    .locator('[data-frame-span]')
    .first()
    .evaluate((span) => {
      const box = span.getBoundingClientRect();
      return { x: box.x, width: box.width };
    });

/** The content area (the frame grid), the span in it, the column and the head's page name, as drawn now. */
const areaOf = (page: Page) =>
  page.evaluate(() => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const grid = rect('[data-frame-grid]');
    const span = rect('[data-frame-span]');
    const column = document.querySelector('main[data-frame-page]') as HTMLElement;
    const main = column.getBoundingClientRect();
    const name = document.querySelector('[data-frame-header] [data-page-name-text]');
    if (name === null) throw new Error('the head names no page: its [data-page-name-text] is not there');
    return {
      left: grid.left,
      right: grid.right,
      width: grid.width,
      spanLeft: span.left,
      spanRight: span.right,
      spanWidth: span.width,
      mainLeft: main.left,
      mainRight: main.left + column.clientWidth,
      lane: column.offsetWidth - column.clientWidth,
      nameLeft: name.getBoundingClientRect().left,
    };
  });

/** The pixels the menu may move the content by: none, within a half pixel of rounding. */
const SAME = 0.5;

/** Reads the content's box, opens something with `open`, reads it, shuts it with Escape and reads it a third time: all three are equal. */
async function movesNothing(page: Page, what: string, open: () => Promise<void>, shown: () => Promise<void>) {
  const before = await spanOf(page);
  await open();
  await shown();
  const during = await spanOf(page);
  await page.keyboard.press('Escape');
  await idle(page);
  const after = await spanOf(page);
  for (const [when, box] of [
    ['open', during],
    ['shut again', after],
  ] as const) {
    if (Math.abs(box.x - before.x) > SAME || Math.abs(box.width - before.width) > SAME)
      throw new Refused(`${what}: the content moves when it is ${when} — ${JSON.stringify(before)} became ${JSON.stringify(box)}`);
  }
}

/**
 * The content takes the window's width up to --frame-max and is centred past it, the reading span centres its measure, the
 * bar and the lane stand as the frame puts them.
 */
async function frameFits(from: Page) {
  const browser = await launch('classic');
  try {
    const page = await sameIn(browser, from, 1280, 800);
    const first = page.locator('section[aria-label="Cards"] [data-card]').first();
    await expectVisible(first, 'the inbox draws its cards');
    await movesNothing(
      page,
      "a card's menu",
      () => first.getByRole('button', { name: /^More actions on / }).click(),
      () => expectVisible(page.getByRole('menu'), 'the menu opens'),
    );
    await movesNothing(
      page,
      'the New card sheet',
      () => page.getByRole('button', { name: 'New card' }).first().click(),
      () => expectVisible(page.getByRole('dialog', { name: 'New card' }), 'the sheet opens'),
    );

    const frame = await page.evaluate(() => {
      const main = document.querySelector('main[data-frame-page]') as HTMLElement;
      const bar = document.querySelector('[data-machine-bar]') as HTMLElement;
      const root = document.documentElement;
      const heading = document.querySelector('section[aria-label="Cards"] > :first-child') as HTMLElement;
      const card = document.querySelector('section[aria-label="Cards"] [data-card]') as HTMLElement;
      return {
        barRight: bar.getBoundingClientRect().right,
        barTop: bar.getBoundingClientRect().top,
        window: innerWidth,
        windowLane: innerWidth - root.clientWidth,
        windowScrolls: root.scrollHeight > innerHeight,
        mainBottom: main.getBoundingClientRect().bottom,
        mainLane: main.offsetWidth - main.clientWidth,
        mainScrolls: main.scrollHeight > main.clientHeight,
        gap: card.closest('li')!.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
        gutter: parseFloat(getComputedStyle(document.querySelector('[data-frame-grid]')!).columnGap),
      };
    });
    if (frame.barRight !== frame.window) throw new Refused(`the bar ends at ${frame.barRight} in a window ${frame.window} wide`);
    if (frame.windowLane !== 0 || frame.windowScrolls) throw new Refused(`the window scrolls — ${JSON.stringify(frame)}`);
    if (Math.abs(frame.mainBottom - frame.barTop) > 1)
      throw new Refused(`the column ends at ${frame.mainBottom}, the bar begins at ${frame.barTop}`);
    if (frame.mainScrolls && frame.mainLane !== 8) throw new Refused(`the column that scrolls keeps an 8-pixel lane — ${frame.mainLane}`);
    if (Math.abs(frame.gap - frame.gutter) > 1)
      throw new Refused(`the cards stand ${frame.gap} below their count, the gutter is ${frame.gutter}`);

    const narrow = (await spanOf(page)).width;
    await page.setViewportSize({ width: 2560, height: 800 });
    await idle(page);
    const area = await areaOf(page);
    if (area.width <= narrow || Math.abs(area.width - 2048) > 1)
      throw new Refused(`the content is ${narrow} wide at 1280 and ${area.width} at 2560: it stops at 2048, --frame-max`);
    if (Math.abs(area.left - area.mainLeft - (area.mainRight - area.right)) > 1)
      throw new Refused(`the content is not centred in the column at 2560 — ${JSON.stringify(area)}`);
    if (Math.abs(area.nameLeft - area.left) > area.lane / 2 + 1)
      throw new Refused(`the page's name starts at ${area.nameLeft}, the content at ${area.left}`);
    if (photographing) await photograph(page, path.join(OUT, `frame-grid-inbox-2560-${await themeOf(page)}.png`));

    await page.goto(new URL('/library', from.url()).href, { waitUntil: 'load' });
    await idle(page);
    const library = await areaOf(page);
    const tab = await page
      .getByRole('tab')
      .first()
      .evaluate((el) => el.getBoundingClientRect().left);
    if (Math.abs(tab - library.left) > 1) throw new Refused(`the first tab starts at ${tab}, the content at ${library.left}`);
    if (photographing) await photograph(page, path.join(OUT, `frame-grid-library-2560-${await themeOf(page)}.png`));

    await page.goto(new URL('/factories/default/runs', from.url()).href, { waitUntil: 'load' });
    await idle(page);
    const start = await page
      .getByRole('button', { name: /^Start a run/ })
      .first()
      .evaluate((el) => el.getBoundingClientRect().right);
    const runsArea = await areaOf(page);
    const runs = await page
      .locator('[data-frame-grid]')
      .first()
      .evaluate((el) => el.getBoundingClientRect().right);
    if (Math.abs(start - runs) > runsArea.lane / 2 + 1) throw new Refused(`Start a run ends at ${start}, the Runs page's grid at ${runs}`);
    if (photographing) await photograph(page, path.join(OUT, `frame-grid-runs-2560-${await themeOf(page)}.png`));

    await page.goto(new URL('/nemia', from.url()).href, { waitUntil: 'load' });
    await idle(page);
    const reading = await areaOf(page);
    if (reading.spanWidth > 768) throw new Refused(`the reading span is ${reading.spanWidth} wide at 2560, past its 48rem measure`);
    if (Math.abs(reading.spanLeft - reading.mainLeft - (reading.mainRight - reading.spanRight)) > 1)
      throw new Refused(`the reading span is not centred at 2560 — ${JSON.stringify(reading)}`);
    const select = page.locator('[data-nemia-role] button').first();
    await movesNothing(
      page,
      "her role's select",
      () => select.click(),
      () => expectVisible(page.getByRole('listbox'), 'the select opens'),
    );
    if (photographing) await photograph(page, path.join(OUT, `frame-grid-nemia-2560-${await themeOf(page)}.png`));
  } finally {
    await browser.close();
  }
}

export default {
  /**
   * The frame is a shell as tall as the window and its column alone scrolls: opening a menu or a sheet moves the content by no pixel, the
   * content grows with the window, the bar spans it to its right edge and the column's lane ends at the bar, and the count tag stands a
   * gutter above the cards.
   */
  name: 'frame-grid',
  route: '/inbox',
  expect: async (page) => {
    await idle(page);
    await frameFits(page);
    if (photographing) await photograph(page, path.join(OUT, `frame-grid-inbox-${await themeOf(page)}.png`));
  },
} satisfies PageSpec;
