import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { litOf, openAnswered, photograph, sidebarOf, startOf, storeLineOf, themeOf } from '../board.ts';
import { expectCount, expectTwoDeep, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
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

/** The factories FACTORIES seeds, listed as the api lists them, by name: the default factory is none once a factory is filed. */
const LISTED = [FACTORIES.broken, ...FACTORIES.others.slice(0, 2), FACTORIES.hiring.name, FACTORIES.bare, FACTORIES.others[2]];

/** Refuses unless the link `link` leads to `href`, whatever its hash. */
async function expectLeadsTo(link: Locator, href: string, assertion: string) {
  const at = ((await link.getAttribute('href')) ?? '').split('#')[0];
  if (at !== href) throw new Refused(`${assertion}: ${href} — it leads to ${at}`);
}

export default {
  /**
   * Home at `/`: what waits on the person, across every factory, a row for each run the api says waits, its title leading to the run, then
   * every factory in the api's order, the sidebar's list, and none for the default factory once a factory is filed, though it holds
   * runs. A factory's row says how many runs are in flight or that it is at rest, off the api's own answer; a file that does not read
   * says so, its whole reason on hover. Its name and Runs lead to its Runs, Inbox to its Inbox. A name no factory has says so,
   * answered with no 4xx, and leads back to Home. The default factory's address opens its Runs, the sidebar listing it after the
   * others, its start asking which factory; Home in the sidebar leads back.
   */
  name: 'home',
  route: '/',
  expect: async (page) => {
    await expectVisible(storeLineOf(page, 'Home').and(litOf(page)), 'the sidebar lights Home at /');
    await expectCount(sidebarOf(page).locator('[data-sidebar-place]'), 0, 'and no factory is open, the page being the store’s');
    await sidebarLists(page, LISTED, 'the sidebar lists every factory, the default none');
    const rows = page.locator('li[data-home-factory]');
    await expectCount(rows, LISTED.length, 'a row for each factory filed');
    await expectTwoDeep(page, 'the page is two boxes deep at most: a third box is a rule or a gap');
    const named = await rows.evaluateAll((all) => all.map((row) => row.getAttribute('data-home-factory')));
    if (named.join() !== LISTED.join())
      throw new Refused(`Home lists the factories in the api's order, ${LISTED.join(', ')} — it lists ${named.join(', ')}`);
    const row = (name: string) => page.locator(`li[data-home-factory="${name}"]`);
    await expectCount(row('default'), 0, 'and none for the default factory, which holds runs, once a factory is filed');

    const open = await openAnswered(page);
    if (!open.waiting.length) throw new Refused('the seed holds runs that wait on the person, for Home to list');
    await expectCount(page.locator('li[data-home-waiting]'), open.waiting.length, 'a row for each run the api says waits on the person');
    for (const run of open.waiting)
      await expectLeadsTo(
        page.locator(`li[data-home-waiting="${run.id}"] a`),
        `/runs/${run.id}`,
        `the run ${run.id} that waits has its row, its title leading to its page`,
      );

    const hiring = row(FACTORIES.hiring.name);
    const flying = open.inFlight.filter((run) => run.factory === FACTORIES.hiring.name).length;
    await expectVisible(
      hiring.getByText(flying ? `${flying} in flight` : 'at rest', { exact: true }),
      `${FACTORIES.hiring.name} says what the api's answer holds of it`,
    );
    await expectVisible(hiring.getByText('checkout', { exact: false }), 'and the checkout it works on, by its folder');
    await expectVisible(row(FACTORIES.bare).getByText('at rest', { exact: true }), `${FACTORIES.bare} holds no run in flight`);
    const broken = row(FACTORIES.broken).getByText('Its file does not read');
    await expectVisible(broken, `${FACTORIES.broken}'s file's volumes are no list: its row says it does not read`);
    const why = (await broken.getAttribute('title')) ?? '';
    if (!why.includes(`/registry/factories/${FACTORIES.broken}`) || !why.includes('volumes'))
      throw new Refused(`the broken row says which file and why, whole on hover — its title is ${JSON.stringify(why)}`);

    for (const name of LISTED) {
      await expectLeadsTo(
        row(name).getByRole('link', { name, exact: true }),
        `/factories/${name}/runs`,
        `${name}'s name leads to its Runs`,
      );
      await expectLeadsTo(row(name).getByRole('link', { name: 'Runs', exact: true }), `/factories/${name}/runs`, `${name}'s Runs`);
      await expectLeadsTo(row(name).getByRole('link', { name: 'Inbox', exact: true }), `/factories/${name}/inbox`, `${name}'s Inbox`);
    }

    const asked: string[] = [];
    const onRequest = (request: { method: () => string; url: () => string }) => {
      if (request.method() === 'GET') asked.push(new URL(request.url()).pathname);
    };
    page.on('request', onRequest);
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    page.off('request', onRequest);
    const perFactory = asked.filter((p) => /^\/api\/factories\/[^/]+\/commands$/.test(p));
    if (perFactory.length) throw new Refused(`loading Home asks no factory's commands one by one — it asked ${perFactory.join(', ')}`);
    const all = asked.filter((p) => p === '/api/factorycommands').length;
    if (all < 1)
      throw new Refused(`loading Home asks every factory's commands in one read, ` / api / factorycommands` — it asked ${all} times`);

    await settled(page);
    await photograph(page, path.join(OUT, `home-${await themeOf(page)}.png`));

    await page.goto(new URL('/factories/nope', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(
      page.locator('[data-no-factory="nope"]', { hasText: 'No factory named nope' }),
      'a name no factory has says so, and the api refuses nothing',
    );
    await settled(page);
    await photograph(page, path.join(OUT, `home-none-${await themeOf(page)}.png`));
    await page.getByRole('link', { name: 'Go to Home' }).click();
    await page.waitForURL((url) => url.pathname === '/', { timeout: WAIT_MS });
    await expectCount(rows, LISTED.length, 'and leads back to Home');

    await row(FACTORIES.hiring.name).getByRole('link', { name: 'Runs', exact: true }).click();
    await page.waitForURL((url) => url.pathname === `/factories/${FACTORIES.hiring.name}/runs`, { timeout: WAIT_MS });
    await idle(page);
    await sidebarLists(page, LISTED, 'the sidebar lists every factory, the default none');
    await expectVisible(startOf(page), `and the head offers a start in ${FACTORIES.hiring.name}`);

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
    await expectCount(rows, LISTED.length, 'and Home in the sidebar leads back to every factory');
  },
} satisfies PageSpec;
