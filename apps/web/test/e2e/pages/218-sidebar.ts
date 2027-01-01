import path from 'node:path';
import type { Page } from 'playwright';
import {
  accountOf,
  factoryLineOf,
  herFaceOf,
  litOf,
  openAnswered,
  openChat,
  photograph,
  settingsOf,
  sidebarOf,
  sidebarPlaceLitOf,
  sidebarPlaceOf,
  startOf,
  storeLineOf,
  themeOf,
} from '../board.ts';
import { expectCount, expectNone, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory the page opens. */
const FACTORY = FACTORIES.hiring.name;

/** The factory opened from it. */
const OTHER = FACTORIES.others[0];

/** The factories the sidebar lists, in the api's order: the default none, once a factory is filed. */
const LISTED = [FACTORIES.broken, ...FACTORIES.others.slice(0, 2), FACTORY, FACTORIES.bare, FACTORIES.others[2]];

/** The window at 1600, where the docked sheet stands beside the docked sidebar. */
const WIDE = { width: 1600, height: 900 };

/** The window at 1200, where the docked sheet folds the sidebar to its rail. */
const MEDIUM = { width: 1200, height: 800 };

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** Refuses unless the address is `pathname` with `search`, whole. */
async function expectAt(page: Page, pathname: string, search: string, assertion: string) {
  await page.waitForURL((url) => url.pathname === pathname && url.search === search, { timeout: WAIT_MS }).catch(() => undefined);
  const url = new URL(page.url());
  if (url.pathname !== pathname || url.search !== search)
    throw new Refused(`${assertion}: the address is ${pathname}${search} — it is ${url.pathname}${url.search}`);
}

/** Refuses unless the sidebar stands in `form`: docked, folded, or the drawer's. */
const expectForm = (page: Page, form: 'docked' | 'folded', assertion: string) =>
  expectNone(async () => {
    const found = await page.locator('aside[data-sidebar]').getAttribute('data-sidebar-form');
    return found === form ? null : `it stands ${found}`;
  }, assertion);

/** This browser's `sidebar_state` pair: none where it was never written. */
const keptFold = (page: Page) =>
  page.evaluate(() =>
    document.cookie
      .split(';')
      .map((pair) => pair.trim())
      .find((pair) => pair.startsWith('sidebar_state=')),
  ) satisfies Promise<string | undefined>;

/** The factories the sidebar lists, by name, in its order. */
const listedIn = (page: Page) =>
  sidebarOf(page)
    .locator('[data-sidebar-factory]')
    .evaluateAll((lines) => lines.map((line) => line.getAttribute('data-sidebar-factory')));

/** Refuses unless the sidebar lists `names`, in their order. */
async function expectListed(page: Page, names: readonly string[], assertion: string) {
  await expectCount(sidebarOf(page).locator('[data-sidebar-factory]'), names.length, `${assertion}: ${names.length} lines`);
  const listed = await listedIn(page);
  if (listed.join() !== names.join()) throw new Refused(`${assertion}: ${names.join(', ')} — it lists ${listed.join(', ')}`);
}

/** The sidebar's parts, top to bottom, on any page: both store lines, the caption, every factory, the foot and the account. */
async function expectWhole(page: Page, where: string) {
  await expectVisible(herFaceOf(page), `${where}: her face heads the sidebar`);
  for (const line of ['Home', 'Waiting', 'Library', 'Files', 'Stats'])
    await expectVisible(storeLineOf(page, line), `${where}: the sidebar has ${line}`);
  await expectVisible(sidebarOf(page).getByText('Factories', { exact: true }), `${where}: and the caption Factories`);
  await expectVisible(accountOf(page).getByText('Account', { exact: true }), `${where}: and the account block`);
  await expectListed(page, LISTED, `${where}: the sidebar lists every factory`);
  for (const caption of ['Across factories', 'Yours', 'You'])
    await expectCount(sidebarOf(page).getByText(caption, { exact: true }), 0, `${where}: no caption ${caption}`);
}

/** The Waiting badge counts what waits on you in every factory, and the open factory's Runs what waits in it, as the light answers say. */
async function countsAre(page: Page, factory: string | null, where: string) {
  const every = await openAnswered(page);
  await expectTexts(
    storeLineOf(page, 'Waiting').locator('[data-slot="badge"]'),
    every.counts.waiting ? [String(every.counts.waiting)] : [],
    `${where}: Waiting counts what waits on you`,
  );
  if (factory === null) return;
  const own = await openAnswered(page, factory);
  await expectTexts(
    sidebarPlaceOf(page, 'Runs').locator('[data-slot="badge"]'),
    own.counts.waiting ? [String(own.counts.waiting)] : [],
    `${where}: ${factory}'s Runs counts what waits there`,
  );
}

/**
 * One press on a factory's name, from any page, opens its Runs; the open factory shows its places on a hairline with Runs lit, and its
 * Settings, a control at the end of its line, opens its settings, lit. On Home, Home is lit and no factory is open.
 */
async function opens(page: Page) {
  await page.setViewportSize(WIDE);
  await visit(page, `/factories/${FACTORY}/inbox`);
  await expectForm(page, 'docked', 'at 1600 the sidebar is docked');
  await expectWhole(page, `on ${FACTORY}'s Inbox`);
  await expectVisible(sidebarPlaceOf(page, 'Inbox').and(sidebarPlaceLitOf(page)), "the open factory's Inbox is lit");
  for (const place of ['Inbox', 'Runs', 'Proposals', 'Workflows', 'Agents', 'Skills', 'MCP', 'Permissions'])
    await expectVisible(sidebarPlaceOf(page, place), `${FACTORY} lists its ${place}`);
  await countsAre(page, FACTORY, `on ${FACTORY}`);
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-factory-${await themeOf(page)}.png`));

  await factoryLineOf(page, OTHER).click();
  await expectAt(page, `/factories/${OTHER}/runs`, '', `one press on ${OTHER}'s name opens its Runs`);
  await expectVisible(sidebarPlaceOf(page, 'Runs').and(sidebarPlaceLitOf(page)), `${OTHER} is open, its Runs lit`);
  await expectCount(sidebarOf(page).locator('[data-sidebar-place]'), 9, 'and only its places are listed');
  await countsAre(page, OTHER, `on ${OTHER}`);

  await settingsOf(page).click();
  await expectAt(page, `/factories/${OTHER}/settings`, '', "its Settings control opens the factory's settings");
  await expectVisible(settingsOf(page), 'the control stays at the end of its line');
  if ((await settingsOf(page).getAttribute('aria-current')) !== 'page') throw new Refused('and is lit on the settings page');
  await expectCount(sidebarPlaceLitOf(page), 0, 'no place of the list is lit then');

  await storeLineOf(page, 'Home').click();
  await expectAt(page, '/', '', 'Home leads to the store page');
  await expectVisible(storeLineOf(page, 'Home').and(litOf(page)), 'Home is lit on /');
  await expectCount(sidebarOf(page).locator('[data-sidebar-place]'), 0, 'and no factory is open');
  await expectWhole(page, 'on Home');
  await countsAre(page, null, 'on Home');
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-home-${await themeOf(page)}.png`));

  await visit(page, `/runs/${(await openAnswered(page)).waiting[0]?.id ?? ''}`);
  await factoryLineOf(page, OTHER).click();
  await expectAt(page, `/factories/${OTHER}/runs`, '', "from a run's page, one press on a factory opens its Runs");
}

/** The account block opens a menu of Settings, Setup, Tokens, Roles and Audit log, and Tokens leads to its page, the account lit. */
async function account(page: Page) {
  await visit(page, '/runs');
  await accountOf(page).click();
  await expectTexts(
    page.getByRole('menuitem'),
    ['Settings', 'Setup', 'Tokens', 'Roles', 'Audit log'],
    'the account menu holds its five pages',
  );
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-account-${await themeOf(page)}.png`));
  await page.getByRole('menuitem', { name: 'Tokens', exact: true }).click();
  await expectAt(page, '/tokens', '', 'Tokens leads to the Tokens page');
  await expectVisible(accountOf(page), 'the account block stays');
  if ((await accountOf(page).getAttribute('data-sidebar-account')) !== 'lit') throw new Refused('and is lit on a Settings tab');
  await expectCount(litOf(page), 0, 'no line of the store is lit then');
}

/**
 * Ctrl+B folds the sidebar to a rail of marks on a store page and on a factory's page, the fold kept across a reload, and again unfolds
 * it. The rail still leads: a factory's mark opens its Runs.
 */
async function folds(page: Page) {
  await page.setViewportSize(WIDE);
  await visit(page, '/');
  await page.keyboard.press('Control+b');
  await expectForm(page, 'folded', 'Ctrl+B folds the sidebar on a store page');
  await expectCount(sidebarOf(page).getByText('Factories', { exact: true }), 0, 'to a rail of marks, with no words');
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-folded-${await themeOf(page)}.png`));
  await visit(page, `/factories/${FACTORY}/runs`);
  await expectForm(page, 'folded', 'the fold outlives a visit, on a factory page too');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectForm(page, 'folded', 'and a reload');
  await factoryLineOf(page, OTHER).click();
  await expectAt(page, `/factories/${OTHER}/runs`, '', "a mark of the folded rail opens its factory's Runs");
  await page.keyboard.press('Control+b');
  await expectForm(page, 'docked', 'Ctrl+B again unfolds it');
}

/**
 * At 1200 the sheet takes the sidebar's room and it folds to its rail, the person's fold unwritten, and comes back docked when the sheet
 * closes; at 1600 it stays docked beside the sheet.
 */
async function foldsForTheSheet(page: Page) {
  await page.setViewportSize(MEDIUM);
  await visit(page, '/runs');
  const kept = await keptFold(page);
  await expectForm(page, 'docked', 'at 1200 the sidebar is docked while no sheet is open');
  await openChat(page);
  await expectForm(page, 'folded', 'at 1200 her sheet folds the sidebar to its rail');
  if ((await keptFold(page)) !== kept) throw new Refused('the fold the sheet makes is no fold of the person: no sidebar_state is written');
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-under-sheet-${await themeOf(page)}.png`));
  await herFaceOf(page).click();
  await expectForm(page, 'docked', 'closing the sheet brings it back docked, as the person keeps it');
  if ((await keptFold(page)) !== kept) throw new Refused('and closing it writes no sidebar_state');
  await page.setViewportSize(WIDE);
  await openChat(page);
  await expectForm(page, 'docked', 'at 1600 the sidebar stays docked beside her sheet');
  await herFaceOf(page).click();
}

/**
 * The Start a run on a factory's Runs starts in its factory, named in the address. An address naming the start in no factory asks
 * for the factory
 * first; moving through the factories with the keyboard picks none, and pressing one opens the start in it, named in the address.
 */
async function asksItsFactory(page: Page) {
  await visit(page, `/factories/${FACTORY}/runs`);
  await startOf(page).click();
  await expectVisible(page.getByRole('complementary', { name: `Start a run in ${FACTORY}` }), `the head's start starts in ${FACTORY}`);
  await expectAt(page, `/factories/${FACTORY}/runs`, `?bar=start%3A${FACTORY}`, `and the address names it start:${FACTORY}`);
  await visit(page, '/runs?bar=start');
  const bar = page.getByRole('complementary', { name: 'Start a run', exact: true });
  await expectVisible(bar, 'the start in no factory opens the bar asking for the factory');
  await expectTexts(
    bar.locator('[data-start-factory] button'),
    [FACTORIES.broken, ...FACTORIES.others.slice(0, 2), FACTORY, FACTORIES.bare, FACTORIES.others[2]],
    'it offers every factory filed, as the api lists them, the default none',
  );
  await expectVisible(bar.locator(`[data-start-factory="${FACTORIES.broken}"] [data-why-not]`), `${FACTORIES.broken} says why it cannot`);
  if (!(await bar.locator(`[data-start-factory="${FACTORIES.broken}"] button`).isDisabled()))
    throw new Refused(`${FACTORIES.broken}, whose file does not read, cannot be picked`);
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-asking-${await themeOf(page)}.png`));
  const choice = (name: string) => bar.locator(`[data-start-factory="${name}"] button`);
  await choice(FACTORIES.others[0]).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  if (!(await choice(FACTORY).evaluate((button) => button === document.activeElement)))
    throw new Refused(`Tab moves from ${FACTORIES.others[0]} past ${FACTORIES.others[1]} to ${FACTORY}`);
  await expectAt(page, '/runs', '?bar=start', 'and moving through the factories with the keyboard picks none of them');
  await choice(FACTORY).click();
  await expectVisible(page.getByRole('complementary', { name: `Start a run in ${FACTORY}` }), `picked, the bar starts a run in ${FACTORY}`);
  await expectAt(page, '/runs', `?bar=start%3A${FACTORY}`, `and the address names it start:${FACTORY}`);
  const started = page.getByRole('complementary', { name: /^Start a run/ });
  await started.getByRole('button', { name: 'Close' }).click();
  await expectCount(started, 0, 'Close closes it');
}

/** On a phone the menu button opens the drawer, which holds the same lines 48 tall; a press on a factory closes it and opens its Runs. */
async function onPhone(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, '/runs');
  await expectCount(page.locator('aside[data-sidebar]'), 0, "on a phone no sidebar stands at the page's side");
  await page.locator('header[data-frame-header] [data-menu-button]').click();
  const drawer = page.getByRole('dialog');
  await expectVisible(drawer, 'the menu button opens the drawer');
  await expectWhole(page, 'in the drawer');
  const box = await factoryLineOf(page, OTHER).boundingBox();
  if (!box || box.height < 47.5) throw new Refused(`a line of the drawer is 48 tall — it is ${box?.height}`);
  await settled(page);
  await photograph(page, path.join(OUT, `sidebar-drawer-${await themeOf(page)}.png`));
  await factoryLineOf(page, OTHER).click();
  await expectCount(drawer, 0, 'a factory pressed closes the drawer');
  await expectAt(page, `/factories/${OTHER}/runs`, '', 'and opens its Runs');
}

export default {
  /**
   * The one sidebar, on every page: her face, Home and Waiting, every factory under the caption Factories, Library and Stats, and the
   * account. One press on a factory's name opens its Runs, from any page; the open factory shows its places, Runs lit, and its Settings
   * control opens its settings. On Home no factory is open. Waiting's count and the open factory's Runs count are the light answers'.
   * The account block opens its menu of five pages. Ctrl+B folds the sidebar to a rail on every page, the fold kept across a reload; at
   * 1200 her sheet folds it without writing the fold and it returns when the sheet closes, at 1600 it stays docked; the start of a run
   * in its factory, and in none asking for one; and on a phone the drawer, 48-tall lines, which a press on a factory closes. Each is
   * pictured. The window's size, and the fold, are taken back.
   */
  name: 'sidebar',
  route: '/runs',
  expect: async (page) => {
    const size = page.viewportSize();
    try {
      await opens(page);
      await account(page);
      await folds(page);
      await foldsForTheSheet(page);
      await asksItsFactory(page);
      await onPhone(page);
    } finally {
      if (size) await page.setViewportSize(size);
      await visit(page, '/runs');
    }
  },
} satisfies PageSpec;
