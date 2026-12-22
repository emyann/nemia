import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { asked, factoryFolder, photograph, sidebarOf, themeOf, widthPast } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory the page makes from sdlc, beside those the seed files, and takes back. */
const MADE = 'second-factory';

/** A phone's window, where the sidebar is the drawer. */
const NARROW = { width: 360, height: 800 };

/** The form of the New factory page. */
const formOf = (page: Page) => page.locator('[data-new-factory] [data-factory-form]');

/** The sidebar's +, by its name. */
const plusOf = (page: Page) => page.getByRole('link', { name: 'New factory' });

/** The page pictured as `new-factory-<what>-<theme>.png`, once it stands still. */
async function pictured(page: Page, what: string) {
  await settled(page);
  await photograph(page, path.join(OUT, `new-factory-${what}-${await themeOf(page)}.png`));
}

/** From sdlc's page in the Library: Create a factory opens the form on sdlc, though the store holds factories already. */
async function opensOnTheTemplate(page: Page) {
  await page.getByRole('link', { name: 'Create a factory' }).click();
  await page.waitForURL((url) => url.pathname === '/new-factory' && url.searchParams.get('template') === 'sdlc');
  await idle(page);
  await expectVisible(formOf(page), 'the store holds factories: the form still opens');
  await expectVisible(
    formOf(page).locator('[data-template-offer="sdlc"][data-selected="true"]'),
    'the template whose page was read is the one chosen',
  );
  await pictured(page, 'wide');
}

/**
 * The form sent through the real api: the factory filed from sdlc with no volume, the person on its first folder, the second step, with
 * the factory open in the sidebar; Skip leads to the factory's Runs.
 */
async function makesASecond(page: Page) {
  await formOf(page).getByRole('textbox', { name: /^Name/ }).fill(MADE);
  await formOf(page).getByRole('button', { name: 'Create factory' }).click();
  await page.waitForURL((url) => url.pathname === `/factories/${MADE}/first-folder`);
  await idle(page);
  await expectVisible(page.locator('[data-volume-step="choose"] [data-volume-second]'), 'its first folder is the second step of making it');
  await expectVisible(
    sidebarOf(page).getByRole('link', { name: `Settings of the factory ${MADE}` }),
    'the sidebar lists the factory made, open',
  );
  const read = await asked(page, 'GET', `/api/factories/${MADE}`);
  const spec = (read.body as { spec?: { template?: { source?: string }; volumes?: unknown[] } } | undefined)?.spec;
  if (read.status !== 200 || !(spec?.template?.source ?? '').includes('sdlc') || (spec?.volumes ?? []).length !== 0)
    throw new Refused(`${MADE} is filed from sdlc with no volume — the api answered ${read.status} ${JSON.stringify(spec)}`);
  await pictured(page, 'second-step');
  await page.locator('[data-volume-step] [data-welcome-skip]').click();
  await page.waitForURL((url) => url.pathname === `/factories/${MADE}/runs`);
  await idle(page);
}

/** On a phone: the + in the drawer opens the form, the drawer closes, and the page is no wider than its column. */
async function opensFromTheDrawer(page: Page) {
  const before = page.viewportSize();
  await page.setViewportSize(NARROW);
  try {
    await page.locator('[data-menu-button]').click();
    await expectVisible(plusOf(page), 'the drawer holds the +');
    await pictured(page, 'drawer');
    await plusOf(page).click();
    await page.waitForURL((url) => url.pathname === '/new-factory' && url.search === '');
    await idle(page);
    await expectVisible(formOf(page), 'the + opens the form');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`the form fits a phone's width — it runs ${past} px past it`);
    const name = await page
      .locator('[data-frame-header] [data-page-name-text]')
      .evaluate((text) => ({ top: text.getBoundingClientRect().top, lines: text.getClientRects().length, tall: text.clientHeight }));
    if (name.top < 0 || name.tall > 40)
      throw new Refused(`the head says the page's name whole, on one line — it is ${JSON.stringify(name)}`);
    await pictured(page, 'narrow');
  } finally {
    if (before !== null) await page.setViewportSize(before);
  }
}

export default {
  /**
   * A factory created in a store that already holds some: from sdlc's page in the Library, whose link opens the form on sdlc, to the new
   * factory, filed by the real api; then the sidebar's + on a phone. The factory and its folder are taken back.
   */
  name: 'new-factory',
  route: '/templates/sdlc',
  expect: async (page) => {
    try {
      await opensOnTheTemplate(page);
      await makesASecond(page);
      await opensFromTheDrawer(page);
    } finally {
      await page.goto(new URL('/templates', page.url()).href);
      await idle(page);
      await asked(page, 'DELETE', `/api/factories/${MADE}`);
      fs.rmSync(factoryFolder(MADE), { recursive: true, force: true });
    }
    const gone = await asked(page, 'GET', `/api/factories/${MADE}`);
    if (gone.status !== 404) throw new Refused(`${MADE} is taken back — the api still reads it, ${gone.status}`);
  },
} satisfies PageSpec;
