import type { Request, Route } from 'playwright';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import type { PageSpec } from '../visit.ts';

/** Where the readiness is read. */
const isReadiness = (url: URL) => url.pathname === '/api/readiness';

/** Where the factories are listed. */
const isFactories = (url: URL) => url.pathname === '/api/factories';

/** The factories read as none, as `home-empty` plants it. */
const NONE = { apiVersion: 'nemia/v1', kind: 'FactoryList', metadata: {}, items: [] };

/** The missing factory piece of a fresh store's readiness. */
const MISSING_FACTORY = { name: 'factory', area: 'factory', state: 'missing', message: 'no factory is filed', fixes: [] };

/** How many times each read Home makes was asked, by what it reads. */
const counted = (requests: readonly Request[]) => {
  const count = (match: (url: URL) => boolean) => requests.filter((r) => match(new URL(r.url()))).length;
  return {
    readiness: count(isReadiness),
    factories: count((u) => isFactories(u) && u.searchParams.get('limit') === '500'),
    openRuns: count((u) => u.pathname === '/api/runs' && (u.searchParams.get('fieldSelector') ?? '') === 'status.state!=finished'),
  };
};

export default {
  /**
   * Home drawn at once, and each of its first reads made once. The seeded store, readiness held unanswered: Home and its factories are
   * drawn and nothing under the page is inert; answered, each of readiness, the factories and the open runs was asked once. A fresh
   * store, readiness held again and the factories read as none: Home says no factory yet, inert, and stays at `/` until readiness
   * answers, then goes to `/welcome`.
   */
  name: 'home-at-once',
  route: '/',
  expect: async (page) => {
    const held: Route[] = [];
    const hold = (route: Route) => (route.request().method() === 'GET' ? void held.push(route) : route.fallback());
    const requests: Request[] = [];
    const log = (request: Request) => void requests.push(request);
    await page.route(isReadiness, hold);
    page.on('request', log);
    try {
      await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
      await expectVisible(page.locator('ul[data-home-factories]'), 'readiness unanswered: Home is drawn all the same');
      await expectCount(page.locator('main[data-frame-page] [inert]'), 0, 'a store that lists factories is never inert');
      for (const route of held.splice(0)) await route.fallback();
      await idle(page);
      page.off('request', log);
      const reads = counted(requests);
      if (reads.readiness !== 1 || reads.factories !== 1 || reads.openRuns !== 1)
        throw new Refused(`Home reads readiness, the factories and the open runs once each — it asked ${JSON.stringify(reads)}`);
    } finally {
      page.off('request', log);
      for (const route of held.splice(0)) await route.fallback();
      await page.unroute(isReadiness, hold);
    }

    // oxlint-disable-next-line landmines-testing/no-test-doubles -- the factories planted as none: the seat's store lists its own
    const none = (route: Route) => route.fulfill({ json: NONE });
    await page.route(isFactories, none);
    await page.route(isReadiness, hold);
    try {
      await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
      const waiting = page.getByText('No factory yet');
      await expectVisible(waiting, 'a fresh store, readiness unanswered: Home says no factory yet');
      await expectCount(page.locator('section[aria-label="No factory yet"][inert]'), 1, 'and nobody can act on it');
      if (new URL(page.url()).pathname !== '/') throw new Refused(`Home stays at / until readiness answers — it is at ${page.url()}`);
      for (const route of held.splice(0)) await route.fulfill({ json: { ready: false, ran: false, pieces: [MISSING_FACTORY] } });
      await page.waitForURL((url) => url.pathname === '/welcome');
    } finally {
      for (const route of held.splice(0)) await route.fallback();
      await page.unroute(isReadiness, hold);
      await page.unroute(isFactories, none);
    }
    await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
