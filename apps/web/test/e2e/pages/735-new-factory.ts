import fs from 'node:fs';
import path from 'node:path';
import type { Page, Route } from 'playwright';
import { asked, factoryFolder, photograph, sidebarOf, themeOf, widthPast } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeReconciled } from '../world.ts';

/** The factory the page makes from sdlc, beside those the seed files, and takes back. */
const MADE = 'second-factory';

/** The factory whose create the person leaves before the api answers it, taken back too. */
const LEFT = 'left-factory';

/** The settings the page changes, as Create sends them: in the order sdlc declares them, not the one they were filled in. */
const SETS = ['involvement=Exceptions', 'requiredLabels=area work', 'areas=api, web'];

/** A template no factory can be made from: Nemia has none of the name. */
const UNKNOWN = 'loom';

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
  await expectVisible(
    page.locator('[data-sidebar-new-factory][aria-current="page"]'),
    "the sidebar's + is lit on its page, with factories filed",
  );
  await expectCount(sidebarOf(page).locator('[data-sidebar-place]'), 0, 'and no factory is open in the sidebar');
  await pictured(page, 'wide');
}

/** Refused where the create sent `body` and not `wanted`. */
function sentAs(body: unknown, wanted: object) {
  if (JSON.stringify(body) !== JSON.stringify(wanted))
    throw new Refused(`Create sends ${JSON.stringify(wanted)} — it sent ${JSON.stringify(body)}`);
}

/**
 * The form left while its create is out, held here until the person is on Home: the factory is made by the real api, from sdlc with no
 * setting sent, since none was changed, and the person stays where they went.
 */
async function leavesBeforeMade(page: Page) {
  let release = () => {};
  const left = new Promise<void>((resolve) => {
    release = resolve;
  });
  const hold = async (route: Route) => {
    if (route.request().method() === 'POST') await left;
    await route.continue();
  };
  const isFactories = (url: URL) => url.pathname === '/api/factories';
  await page.route(isFactories, hold);
  try {
    await formOf(page).getByRole('textbox', { name: /^Name/ }).fill(LEFT);
    const out = page.waitForRequest((r) => r.method() === 'POST' && isFactories(new URL(r.url())));
    await formOf(page).getByRole('button', { name: 'Create factory' }).click();
    const request = await out;
    sentAs(request.postDataJSON(), { name: LEFT, template: { name: 'sdlc' } });
    await sidebarOf(page).locator('[data-sidebar-line="home"]').click();
    await page.waitForURL((url) => url.pathname === '/');
    release();
    const answer = await request.response();
    if (answer?.status() !== 200) throw new Refused(`the create left behind is answered — the api said ${answer?.status()}`);
    await expectVisible(sidebarOf(page).locator(`[data-sidebar-factory="${LEFT}"]`), 'the factory left behind is made, and listed');
    await idle(page);
    if (new URL(page.url()).pathname !== '/') throw new Refused(`who left the form stays where they went — the page is ${page.url()}`);
  } finally {
    release();
    await page.unroute(isFactories, hold);
  }
}

/** The form asked a template Nemia does not have: it says so and Create waits, a name typed or not; a template picked offers Create. */
async function picksAfterUnknown(page: Page) {
  await page.goto(new URL(`/new-factory?template=${UNKNOWN}`, page.url()).href);
  await idle(page);
  const unknown = formOf(page).locator('[data-template-unknown]');
  const create = formOf(page).getByRole('button', { name: 'Create factory' });
  await expectVisible(unknown.getByText(UNKNOWN), 'the form names the template it does not have');
  await formOf(page).getByRole('textbox', { name: /^Name/ }).fill(MADE);
  if (await create.isEnabled()) throw new Refused('Create waits while no template is chosen — it is offered');
  await formOf(page).locator('[data-template-offer="sdlc"]').click();
  await expectVisible(formOf(page).locator('[data-template-offer="sdlc"][data-selected="true"]'), 'the template picked is chosen');
  await expectCount(unknown, 0, 'and the line about the one asked goes');
  if (await create.isDisabled()) throw new Refused('Create is offered once a template is picked — it waits');
}

/** The asked word picked among its tiles, then two folded settings filled, the last declared first: what Create then sends is `SETS`. */
async function setsSettings(page: Page) {
  const words = formOf(page).getByRole('radiogroup', { name: 'involvement' });
  if (!(await words.getByRole('radio', { name: 'Direction' }).isChecked())) throw new Refused('the first word is the one chosen');
  await words.getByText('Exceptions', { exact: true }).click();
  await formOf(page).getByRole('button', { name: 'More settings' }).click();
  await formOf(page).getByRole('textbox', { name: 'areas' }).fill('api, web');
  await formOf(page).getByRole('textbox', { name: 'requiredLabels' }).fill('area work');
}

/**
 * The form sent through the real api: the factory filed from sdlc with no volume, the person on its first folder, the second step, with
 * the factory open in the sidebar; Skip leads to the factory's Runs.
 */
async function makesASecond(page: Page) {
  const out = page.waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/factories');
  await formOf(page).getByRole('button', { name: 'Create factory' }).click();
  sentAs((await out).postDataJSON(), { name: MADE, template: { name: 'sdlc' }, sets: SETS });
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
  storeReconciled();
  const words = await asked(page, 'GET', `/api/factories/${MADE}/words`);
  const told = (words.body as { instruction?: { words?: string | null } } | undefined)?.instruction?.words ?? '';
  if (!told.startsWith('# Involvement: Exceptions\n'))
    throw new Refused(`${MADE}'s instruction opens with the word picked — the api answered ${words.status} ${JSON.stringify(words.body)}`);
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
   * A factory created in a store that already holds some: from sdlc's page in the Library, whose link opens the form on sdlc, left
   * once while its create is out, then from an address naming no template, one picked and its settings set, to the new factory, filed by
   * the real api; then the sidebar's + on a phone. Both factories and their folders are taken back.
   */
  name: 'new-factory',
  route: '/templates/sdlc',
  expect: async (page) => {
    try {
      await opensOnTheTemplate(page);
      await leavesBeforeMade(page);
      await picksAfterUnknown(page);
      await setsSettings(page);
      await makesASecond(page);
      await opensFromTheDrawer(page);
    } finally {
      await page.goto(new URL('/templates', page.url()).href);
      await idle(page);
      for (const name of [LEFT, MADE]) {
        await asked(page, 'DELETE', `/api/factories/${name}`);
        fs.rmSync(factoryFolder(name), { recursive: true, force: true });
      }
    }
    for (const name of [LEFT, MADE]) {
      const gone = await asked(page, 'GET', `/api/factories/${name}`);
      if (gone.status !== 404) throw new Refused(`${name} is taken back — the api still reads it, ${gone.status}`);
    }
  },
} satisfies PageSpec;
