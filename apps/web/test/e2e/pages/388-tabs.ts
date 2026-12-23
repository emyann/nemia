import path from 'node:path';
import type { Page } from 'playwright';
import { accountLitOf, frameTabsOf, litOf, nextVisit, photograph, storeLineOf, themeOf } from '../board.ts';
import { pageSlides } from '../caught.ts';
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

/**
 * A press on Settings' strip slides the page the way the person went, from the right to a tab after and from the left to one before, and
 * the window never scrolls sideways as it does.
 */
async function slides(page: Page) {
  await page.goto(new URL('/settings', page.url()).href);
  await idle(page);
  for (const [tab, side] of [
    ['Roles', 1],
    ['Setup', -1],
  ] as const) {
    const frames = await pageSlides(page, () => tabOf(page, tab).click());
    const said = JSON.stringify(frames.map(({ x }) => Math.round(x)));
    if (!frames.some(({ x }) => x * side > 0) || frames.some(({ x }) => x * side < 0))
      throw new Refused(`a press on ${tab} slides its page from the ${side > 0 ? 'right' : 'left'} — it was drawn at ${said}`);
    if (frames.some(({ over }) => over > 0)) throw new Refused(`and the window does not scroll sideways as ${tab} comes`);
    await idle(page);
  }
}

/** One press on the Library's strip: Add-ons opens its own page, its tab alone selected, the rail and header saying Library. */
async function libraryPress(page: Page) {
  await page.goto(new URL('/templates', page.url()).href);
  await idle(page);
  await expectTexts(
    frameTabsOf(page, 'Library').getByRole('tab'),
    ['Templates', 'Add-ons', 'Blocks', 'Catalogs'],
    'the Library strip holds Templates, Add-ons, Blocks, then Catalogs',
  );
  await expectTab(page, 'Templates', 'on /templates the Templates tab is selected', 'Library');
  await frameTabsOf(page, 'Library').getByRole('tab', { name: 'Add-ons', exact: true }).click();
  await idle(page);
  expectAt(page, '/add-ons', 'a press on Add-ons opens its own address');
  await expectTab(page, 'Add-ons', 'and selects its tab alone', 'Library');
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
    ['Server', 'Setup', 'Tokens', 'Roles', 'Audit log'],
    'the strip holds Server, Setup, Tokens, Roles, then Audit log',
  );
  await expectTab(page, 'Server', 'on /settings the Server tab is selected');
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
  await tabOf(page, 'Setup').click();
  await expectTab(page, 'Setup', 'a click on Setup selects it');
  expectAt(page, '/setup', 'and opens its own address, which carries no bar');
  await expectCount(page.locator('aside[data-bar]'), 0, 'the side sheet is closed');
  await idle(page);
  await nextVisit(page, (again) => expectTab(again, 'Setup', 'a next visit to /setup opens the Setup tab'));
}

/** The arrow keys move between the tabs without opening one; Enter opens the one in focus, once. */
async function keys(page: Page) {
  await tabOf(page, 'Setup').focus();
  await page.keyboard.press('ArrowLeft');
  const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
  if (focused !== 'Server') throw new Refused(`ArrowLeft moves the focus to Server — it is on ${focused}`);
  await expectTab(page, 'Setup', 'and opens nothing: Setup is still selected');
  expectAt(page, '/setup', 'and the address is unchanged');
  const before = await page.evaluate(() => history.length);
  await page.keyboard.press('Enter');
  await expectTab(page, 'Server', 'Enter on Server selects it');
  expectAt(page, '/settings', 'and opens its address');
  await idle(page);
  const after = await page.evaluate(() => history.length);
  if (after !== before + 1) throw new Refused(`Enter opens the tab once — history grew by ${after - before}`);
  await page.goBack();
  await expectTab(page, 'Setup', 'one step back is Setup again');
  expectAt(page, '/setup', 'at its own address');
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
   * The frame's tabs: Settings is one destination in the rail with a tab each, Settings, Setup, Tokens, Roles and Audit log, in a strip
   * under the top bar and above the page. A tab is its own address: a click opens it, closing the side sheet, and a next visit opens
   * the same tab. The arrow keys move between the tabs without opening one, and Enter opens one, once. The Library has a strip of its
   * own, Templates, Add-ons, Blocks and Catalogs: a press on one tab opens its page, the rail and the header saying
   * Library. A page with one view, Stats, has no strip. The window's size is taken back.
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
      await slides(page);
      await libraryPress(page);
    } finally {
      if (size) await page.setViewportSize(size);
    }
  },
} satisfies PageSpec;
