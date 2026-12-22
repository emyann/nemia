import path from 'node:path';
import { photograph, sidebarOf, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** Where the factories are read. */
const isFactories = (url: URL) => url.pathname === '/api/factories';

export default {
  /**
   * Home with no factory, the factories read as none: it says no factory yet, and how to make one from the command line, with the line the
   * api answers (`fileFactory`), and lists no factory; the sidebar's + stands over its empty list, not lit.
   * It offers no Turn Nemia on: that is her page's.
   */
  name: 'home-empty',
  route: '/',
  expect: async (page) => {
    await page.route(isFactories, (route) =>
      route.fulfill({ json: { apiVersion: 'nemia/v1', kind: 'FactoryList', metadata: {}, items: [] } }),
    );
    try {
      await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.getByText('No factories'), 'no factory read: Home says so');
      const answered = (await (await page.request.get(new URL('/api/server?include=store', page.url()).href)).json()) as {
        store: { fileFactory: string };
      };
      await expectTexts(page.locator('main code'), [answered.store.fileFactory], "and the line that makes a factory, the api's own");
      await expectCount(page.locator('li[data-home-factory]'), 0, 'with no factory listed');
      await expectCount(page.locator('[data-nemia-turn-on]'), 0, "and no Turn Nemia on, which is her page's");
      const plus = sidebarOf(page).getByRole('link', { name: 'New factory' });
      await expectVisible(plus, "with no factory, the sidebar's + still offers one");
      await expectCount(
        plus.and(page.locator('[href="/new-factory"]:not([aria-current])')),
        1,
        'which leads to its page, and is not lit on Home',
      );
      await settled(page);
      await photograph(page, path.join(OUT, `home-empty-${await themeOf(page)}.png`));
    } finally {
      await page.unroute(isFactories);
    }
  },
} satisfies PageSpec;
