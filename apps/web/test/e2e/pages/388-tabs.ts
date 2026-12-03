import path from 'node:path';
import type { Page } from 'playwright';
import { accountLitOf, frameTabsOf, litOf, nextVisit, photograph, storeLineOf, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectUncut, expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The destination whose tabs the strip holds, as the sidebar and the top bar name it. */
const PLACE = 'Settings';

/** The strip's tab named `name`. */
const tabOf = (page: Page, name: string) => frameTabsOf(page, PLACE).getByRole('tab', { name, exact: true });

/** Refuses unless the address is `pathname`, with no `?bar=`. */
function expectAt(page: Page, pathname: string, assertion: string) {
  const url = new URL(page.url());
  if (url.pathname !== pathname || url.searchParams.has('bar'))
    throw new Refused(`${assertion}: the address is ${pathname} — it is ${page.url()}`);
}

/**
 * Refuses unless the strip selects `name` alone, and the sidebar lights the place alone: the account block for Settings' tabs,
 * else its line.
 */
async function expectTab(page: Page, name: string, assertion: string, place = PLACE) {
  await expectTexts(frameTabsOf(page, place).locator('[aria-selected="true"]'), [name], assertion);
  if (place === 'Settings') {
    await expectVisible(accountLitOf(page), `${assertion}: the sidebar lights the account`);
    await expectCount(litOf(page), 0, `${assertion}: and no line of the store`);
    return;
  }
  await expectVisible(storeLineOf(page, place).and(litOf(page)), `${assertion}: the sidebar lights ${place}`);
  await expectCount(litOf(page), 1, `${assertion}: and no other place`);
}

/** One press on the Library's strip: Agents and skills opens its own page, its tab alone selected, the rail and header saying Library. */
async function libraryPress(page: Page) {
  await page.goto(new URL('/library', page.url()).href);
  await idle(page);
  await expectTexts(
    frameTabsOf(page, 'Library').getByRole('tab'),
    ['Library', 'Agents and skills', 'Workflows'],
    'the Library strip holds Library, Agents and skills, then Workflows',
  );
  await expectTab(page, 'Library', 'on /library the Library tab is selected', 'Library');
  await frameTabsOf(page, 'Library').getByRole('tab', { name: 'Agents and skills', exact: true }).click();
  await idle(page);
  expectAt(page, '/agents', 'a press on Agents and skills opens its own address');
  await expectTab(page, 'Agents and skills', 'and selects its tab alone', 'Library');
  await expectVisible(
    page.locator('header[data-frame-header] [data-page-name]').getByText('Library', { exact: true }),
    'and the header names Library',
  );
  await page.goto(new URL('/stats', page.url()).href);
  await idle(page);
  await expectCount(page.getByRole('tablist'), 0, 'a page with one view has no strip');
}

/** The strip sits under the header and above the page, across the page's width, the header naming the place. */
async function underHeader(page: Page) {
  const header = page.locator('header[data-frame-header]');
  await expectVisible(header.locator('[data-page-name]').getByText(PLACE, { exact: true }), `the header names the place, ${PLACE}`);
  await expectTexts(
    frameTabsOf(page, PLACE).getByRole('tab'),
    ['Settings', 'Capabilities', 'Setup', 'Tokens', 'Roles'],
    'the strip holds Settings, Capabilities, Setup, Tokens, then Roles',
  );
  await expectTab(page, 'Settings', 'on /settings the Settings tab is selected');
  const top = (await header.boundingBox())!;
  const strip = await frameTabsOf(page, PLACE).boundingBox();
  const panel = await page.getByRole('tabpanel').boundingBox();
  if (!strip || !panel || strip.y < top.y + top.height - 1 || panel.y < strip.y + strip.height - 1)
    throw new Refused(
      `the strip sits under the header and above the page — the header ends at ${top.y + top.height}, the strip is at ${strip?.y}, the page at ${panel?.y}`,
    );
  await settled(page);
  await photograph(page, path.join(OUT, `tabs-strip-${await themeOf(page)}.png`));
}

/** A click on a tab opens its own address, the side sheet closed; a next visit to it opens the same tab. */
async function clicks(page: Page) {
  await page.goto(new URL('/settings?bar=gauges', page.url()).href);
  await idle(page);
  await expectVisible(page.locator('aside[data-bar="gauges"]'), "the machine's gauges are shown in the frame's side sheet");
  await tabOf(page, 'Capabilities').click();
  await expectTab(page, 'Capabilities', 'a click on Capabilities selects it');
  expectAt(page, '/capabilities', 'and opens its own address, which carries no bar');
  await expectCount(page.locator('aside[data-bar]'), 0, 'the side sheet is closed');
  await expectVisible(
    page.locator('[data-unread="several-factories"]'),
    "the Capabilities page is drawn in the tab's panel: with All picked on the seed's several factories, it asks for one",
  );
  await idle(page);
  await nextVisit(page, (again) => expectTab(again, 'Capabilities', 'a next visit to /capabilities opens the Capabilities tab'));
}

/** The arrow keys move between the tabs without opening one; Enter opens the one in focus, once. */
async function keys(page: Page) {
  await tabOf(page, 'Capabilities').focus();
  await page.keyboard.press('ArrowLeft');
  const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
  if (focused !== 'Settings') throw new Refused(`ArrowLeft moves the focus to Settings — it is on ${focused}`);
  await expectTab(page, 'Capabilities', 'and opens nothing: Capabilities is still selected');
  expectAt(page, '/capabilities', 'and the address is unchanged');
  const before = await page.evaluate(() => history.length);
  await page.keyboard.press('Enter');
  await expectTab(page, 'Settings', 'Enter on Settings selects it');
  expectAt(page, '/settings', 'and opens its address');
  await idle(page);
  const after = await page.evaluate(() => history.length);
  if (after !== before + 1) throw new Refused(`Enter opens the tab once — history grew by ${after - before}`);
  await page.goBack();
  await expectTab(page, 'Capabilities', 'one step back is Capabilities again');
  expectAt(page, '/capabilities', 'at its own address');
  await idle(page);
}

/** On a phone's screen the strip fits the page's width, its tabs whole, and the header names the place whole. */
async function onPhone(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expectUncut(frameTabsOf(page, PLACE).getByRole('tab'), 'on a phone each tab is read whole');
  await expectUncut(
    page.locator('header[data-frame-header] [data-page-name]').getByText(PLACE, { exact: true }),
    'and the header names the place whole',
  );
  const strip = await frameTabsOf(page, PLACE).locator('xpath=..').boundingBox();
  if (!strip || strip.x < -1 || strip.x + strip.width > 391)
    throw new Refused(`the strip fits a 390 wide screen, scrolling sideways — it is ${strip?.width} wide at ${strip?.x}`);
  await settled(page);
  await photograph(page, path.join(OUT, `tabs-narrow-${await themeOf(page)}.png`));
}

export default {
  /**
   * The frame's tabs: Settings is one destination in the rail with a tab each, Settings, Capabilities, Setup, Tokens and Roles, in a strip
   * under the top bar and above the page. A tab is its own address: a click opens it, closing the side sheet, and a next visit opens
   * the same tab. The arrow keys move between the tabs without opening one, and Enter opens one, once. The Library has a strip of its
   * own, Library, Agents and skills and Workflows: a press on one tab opens its page, the rail and the header saying Library. A page
   * with one view, Stats, has no strip. The window's size is taken back.
   */
  name: 'tabs',
  route: '/settings',
  expect: async (page) => {
    const size = page.viewportSize();
    try {
      await underHeader(page);
      await clicks(page);
      await keys(page);
      await onPhone(page);
      if (size) await page.setViewportSize(size);
      await libraryPress(page);
    } finally {
      if (size) await page.setViewportSize(size);
    }
  },
} satisfies PageSpec;
