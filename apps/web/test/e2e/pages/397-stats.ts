import path from 'node:path';
import type { Page } from 'playwright';
import { litOf, photograph, storeLineOf, themeOf } from '../board.ts';
import { expectCount, expectVisible, Refused, settled, WAIT_MS } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** Waits for the address to be `/stats` with exactly the search `want`, refusing past the wait. */
async function expectAt(page: Page, want: Record<string, string>, assertion: string) {
  const holds = (url: URL) =>
    url.pathname === '/stats' &&
    [...url.searchParams].length === Object.keys(want).length &&
    Object.entries(want).every(([key, value]) => url.searchParams.get(key) === value);
  await page.waitForURL(holds, { timeout: WAIT_MS }).catch(() => undefined);
  if (!holds(new URL(page.url()))) throw new Refused(`${assertion}: the address is ${page.url()}`);
}

export default {
  /**
   * Stats, a destination of the rail between Workflows and Settings: pressed on the Agents page it opens /stats, lit alone, which
   * shows every factory side by side and the machine they share. A range press keeps `range=14` in the address, and a factory's name
   * opens its own Stats page at that range.
   */
  name: 'stats',
  route: '/agents',
  expect: async (page) => {
    await storeLineOf(page, 'Stats').click();
    await expectAt(page, {}, 'the sidebar opens Stats with nothing in the address');
    await expectVisible(storeLineOf(page, 'Stats').and(litOf(page)), 'the sidebar lights Stats on its page');
    await expectCount(litOf(page), 1, 'and no other destination');
    await expectVisible(
      page.locator('header[data-frame-header] [data-page-name]').getByText('Stats', { exact: true }),
      'the top bar names it',
    );
    await expectVisible(page.locator('[data-stats-across]').getByText('Factories', { exact: true }), 'the page shows its Factories');
    await expectVisible(page.locator('[data-stats-machine]').getByText('This machine', { exact: true }), 'and the machine');
    await page.locator('[aria-label="Range"]').getByText('2 weeks').click();
    await expectAt(page, { range: '14' }, 'the 2 weeks button keeps the range in the address');
    const name = page.locator('[data-stats-factory] a').first();
    await name.waitFor({ timeout: WAIT_MS }).catch(() => undefined);
    if ((await name.count()) > 0) {
      const factory = (await name.textContent())?.trim() ?? '';
      await name.click();
      await page.waitForURL((url) => url.pathname === `/factories/${factory}/stats` && url.searchParams.get('range') === '14', {
        timeout: WAIT_MS,
      });
    } else {
      await expectVisible(page.getByText('No run finished', { exact: false }), 'with no run in the range the page says so');
    }
    await page.goBack();
    await settled(page);
    await photograph(page, path.join(OUT, `stats-${await themeOf(page)}.png`));
  },
} satisfies PageSpec;
