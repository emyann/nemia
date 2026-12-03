import path from 'node:path';
import type { Page } from 'playwright';
import { litOf, photograph, sidebarOf, sidebarPlaceLitOf, sidebarPlaceOf, startOf, storeLineOf, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectTwoDeep, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factories the sidebar lists, by name, in its order. */
const listedIn = (page: Page) =>
  sidebarOf(page)
    .locator('[data-sidebar-factory]')
    .evaluateAll((lines) => lines.map((line) => line.getAttribute('data-sidebar-factory')));

/** Refuses unless the sidebar lists `names`, in their order. */
async function sidebarLists(page: Page, names: readonly string[], assertion: string) {
  const listed = await listedIn(page);
  if (listed.join() !== names.join()) throw new Refused(`${assertion}: ${names.join(', ')} — it lists ${listed.join(', ')}`);
}

/** The factories FACTORIES seeds, listed as the api lists them, by name: the default factory is no block once a factory is filed. */
const LISTED = [FACTORIES.broken, ...FACTORIES.others.slice(0, 2), FACTORIES.hiring.name, FACTORIES.bare, FACTORIES.others[2]];

export default {
  /**
   * The Factories at `/`: every factory a block on a canvas, and a file that does not read a block that says why; the default factory is
   * none, in the canvas or the sidebar, once a factory is filed, though it holds runs. The sidebar lists every factory, in the api's
   * order. A block double-clicked opens its factory's Runs, at `/factories/<name>/runs`, its line open in the sidebar, and a Start a
   * run at the head of the page. A name no factory has says so, answered with no 4xx, and leads back. The default factory's address
   * opens its Runs, the sidebar listing it after the others, its start asking which factory; Home in the sidebar leads back.
   */
  name: 'factories',
  route: '/',
  expect: async (page) => {
    await expectVisible(storeLineOf(page, 'Home').and(litOf(page)), 'the sidebar lights Home at /');
    await expectCount(sidebarOf(page).locator('[data-sidebar-place]'), 0, 'and no factory is open, the page being the store’s');
    await sidebarLists(page, LISTED, 'the sidebar lists every factory, the default none');
    const blocks = page.locator('.react-flow__node [data-factory]');
    await expectCount(blocks, LISTED.length, 'a block for each factory filed');
    await expectTwoDeep(page, 'the page is two boxes deep at most: a third box is a rule or a gap');
    await expectTexts(
      page.locator('.react-flow__node [data-factory] > span:first-child > span[title]'),
      LISTED,
      'the blocks in the order the api lists them, by name',
    );
    const block = (name: string) => page.locator(`.react-flow__node [data-factory="${name}"]`);
    await expectCount(block('default'), 0, 'and none for the default factory, which holds runs, once a factory is filed');
    const hiring = block(FACTORIES.hiring.name);
    await expectVisible(hiring.locator('[data-runs]', { hasText: /^0 in flight · 1 run$/ }), `${FACTORIES.hiring.name} holds FOLDER's run`);
    await expectVisible(
      hiring.locator('[data-offer]', { hasText: /^1 workflow · 1 hire$/ }),
      `and offers ${WORKFLOWS.good.name}, hiring into ${FACTORIES.hiring.hire}`,
    );
    await expectVisible(hiring.getByText('on checkout', { exact: true }), 'and works on the checkout, by its folder');
    await expectVisible(block(FACTORIES.bare).locator('[data-runs]', { hasText: /^No runs yet$/ }), `${FACTORIES.bare} holds none`);
    await expectVisible(
      block(FACTORIES.broken).locator('[data-error]', { hasText: `Its file does not read: ` }),
      `${FACTORIES.broken}'s file's volumes are no list: its block says it does not read`,
    );
    const why = (await block(FACTORIES.broken).locator('[data-error]').getAttribute('title')) ?? '';
    if (!why.includes(`/registry/factories/${FACTORIES.broken}`) || !why.includes('volumes'))
      throw new Refused(`the broken block says which file and why, whole on hover — its title is ${JSON.stringify(why)}`);

    await settled(page);
    await photograph(page, path.join(OUT, `factories-canvas-${await themeOf(page)}.png`));

    await page.goto(new URL('/factories/nope', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(
      page.locator('[data-no-factory="nope"]', { hasText: 'No factory named nope' }),
      'a name no factory has says so, and the api refuses nothing',
    );
    await settled(page);
    await photograph(page, path.join(OUT, `factories-none-${await themeOf(page)}.png`));
    await page.getByRole('link', { name: 'Go to Factories' }).click();
    await page.waitForURL((url) => url.pathname === '/', { timeout: WAIT_MS });
    await expectCount(blocks, LISTED.length, 'and leads back to the Factories');

    await hiring.dblclick();
    await page.waitForURL((url) => url.pathname === `/factories/${FACTORIES.hiring.name}/runs`, { timeout: WAIT_MS });
    await idle(page);
    await expectVisible(
      sidebarPlaceOf(page, 'Runs').and(sidebarPlaceLitOf(page)),
      `the block opens ${FACTORIES.hiring.name}'s Runs, its line open in the sidebar, Runs lit`,
    );
    await sidebarLists(page, LISTED, 'the sidebar lists every factory, the default none');
    await settled(page);
    await photograph(page, path.join(OUT, `factories-sidebar-${await themeOf(page)}.png`));

    await expectVisible(startOf(page), `and the head offers a start in ${FACTORIES.hiring.name}`);
    await settled(page);
    await photograph(page, path.join(OUT, `factories-runs-${await themeOf(page)}.png`));

    await page.goto(new URL('/factories/default', page.url()).href, { waitUntil: 'load' });
    await page.waitForURL((url) => url.pathname === '/factories/default/runs', { timeout: WAIT_MS });
    await idle(page);
    await startOf(page).click();
    await expectVisible(
      page.getByRole('complementary', { name: 'Start a run', exact: true }),
      "the head's start asks which factory: the default factory starts no run",
    );
    await page.getByRole('complementary').getByRole('button', { name: 'Close' }).click();
    await sidebarLists(page, [...LISTED, 'default'], 'on its Runs, the sidebar lists the default factory after the others');
    await storeLineOf(page, 'Home').click();
    await page.waitForURL((url) => url.pathname === '/', { timeout: WAIT_MS });
    await expectCount(blocks, LISTED.length, 'and Home in the sidebar leads back to every factory');
  },
} satisfies PageSpec;
