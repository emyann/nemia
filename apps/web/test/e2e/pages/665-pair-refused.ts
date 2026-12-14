import path from 'node:path';
import type { Page, Route } from 'playwright';
import { photograph, refusal, themeOf, topBarOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, watch } from '../checks.ts';
import { serveExposed } from '../served.ts';
import type { PageSpec } from '../visit.ts';
import { heldIn, OUT, takeBack } from '../world.ts';

/**
 * The code a browser on the sign-in shows, approved through the worker's api (`POST /api/pairings/approve`), the call a person makes
 * from a board already signed in; `page` is that board.
 */
async function approvedShown(page: Page, other: Page) {
  const waiting = other.locator('[data-pair-browser="waiting"]');
  await expectVisible(waiting, 'pressed, the browser waits on the approval');
  const code = (await waiting.locator('[data-pair-code]').textContent())?.trim() ?? '';
  const answer = await page.request.post(new URL('/api/pairings/approve', page.url()).href, { data: { code } });
  if (!answer.ok()) throw new Refused(`the code the browser shows approves its pairing — the api answered ${answer.status()}`);
}

export default {
  /**
   * A pairing approved whose token the api would not keep: on a second seat marked exposed, a browser pairs, the person approves its
   * code, and the keep of the session is refused (held by the page: the store's own is never refused on demand). The browser says it
   * could not be signed in, in the api's words, never "Approved" beside it, and offers to pair again; pressed, it shows a new code, and
   * once that is approved the board loads signed in. That page's watch expects the refused keep and the store's 401s, nothing else.
   * The pairings and the tokens it made are taken back.
   */
  name: 'pair-refused',
  route: '/setup',
  expect: async (page) => {
    const before = heldIn();
    const seat = await serveExposed();
    const context = await page
      .context()
      .browser()!
      .newContext({ colorScheme: await themeOf(page), viewport: { width: 1280, height: 800 } });
    try {
      const other = await context.newPage();
      const { problems } = watch(other);
      const keep = '**/api/session';
      const refuse = (route: Route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        // oxlint-disable-next-line landmines-testing/no-test-doubles -- the keep refused on demand: the store's own never is
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify(refusal(500, 'The session could not be kept.')),
        });
      };
      await other.route(keep, refuse);
      await other.goto(seat.base, { waitUntil: 'load' });
      await other.locator('[data-pair-press]').click();
      await approvedShown(page, other);
      const failed = other.locator('[data-pair-browser="failed"]');
      await expectVisible(failed.locator('[data-pair-failed]'), 'the keep refused, the browser says it could not be signed in');
      const said = (await failed.textContent()) ?? '';
      if (/Approved/.test(said)) throw new Refused(`a pairing that failed never says "Approved" beside the error — it says: ${said}`);
      await expectVisible(failed.locator('[data-pair-press]'), 'and offers to pair again');
      await settled(other);
      await photograph(other, path.join(OUT, `pair-refused-failed-${await themeOf(other)}.png`));

      await other.unroute(keep, refuse);
      await other.locator('[data-pair-press]').click();
      await approvedShown(page, other);
      await expectVisible(topBarOf(other), 'paired again and approved, the board loads signed in');
      await expectCount(other.locator('[data-pair-browser="failed"]'), 0, 'with no failure left');
      await idle(other);

      const session = new URL('/api/session', seat.base).href;
      const others = problems().filter(
        (p) =>
          p !== `request answered 500: POST ${session}` &&
          !p.startsWith('request answered 401: ') &&
          !/^console error: Failed to load resource: the server responded with a status of (401|500)\b/.test(p),
      );
      if (others.length)
        throw new Refused(`the page saw the refused keep and the store's 401s alone — it saw:\n    ${others.join('\n    ')}`);
    } finally {
      await context.close();
      await seat.stop();
      takeBack(before);
    }
  },
} satisfies PageSpec;
