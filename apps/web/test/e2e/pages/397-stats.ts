import path from 'node:path';
import type { Page } from 'playwright';
import { litOf, photograph, storeLineOf, themeOf } from '../board.ts';
import { expectCount, expectVisible, Refused, settled, WAIT_MS } from '../checks.ts';
import { heldRead } from '../held.ts';
import { FACTORIES, seedFinished } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, statsPass, statusPass, store } from '../world.ts';

/** The two factories that each get a finished run for the page to count, the first by name. */
const RAN = [FACTORIES.others[0], FACTORIES.hiring.name] as const;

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
   * shows every factory side by side and the machine they share. With a run finished in each of two factories, the Factories table
   * has a row for each by name; a range press keeps `range=14` in the address, and a factory's name opens its own Stats page at that
   * range. While the 2 weeks are read, held here, the week's figures stay under the line that says so, said as the week's. The two runs
   * are taken back.
   */
  name: 'stats',
  route: '/agents',
  expect: async (page) => {
    const back = RAN.map((factory, at) =>
      seedFinished(store!, {
        id: `stats-across-e2e-${at}`,
        title: `A run finished in ${factory}`,
        factory,
        finishedAgo: 30 + at,
        workflowDir: path.join(store!, 'stats-across'),
      }),
    );
    statusPass();
    statsPass();
    try {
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
      await expectVisible(page.locator('[data-stats-idle]').getByText('Idle', { exact: true }), 'and how long no factory was at work');
      for (const factory of RAN)
        await expectVisible(page.locator(`[data-stats-factory="${factory}"]`), `the Factories table has a row for ${factory}`);
      const across = page.locator('[data-stats-across]');
      const line = across.locator('[data-progress-line]');
      const letGo = await heldRead(page, '/api/stats');
      await page.locator('[aria-label="Range"]').getByText('2 weeks').click();
      await expectAt(page, { range: '14' }, 'the 2 weeks button keeps the range in the address');
      await expectVisible(line, 'while the 2 weeks are read a line says so');
      await expectVisible(page.locator(`[data-stats-factory="${RAN[0]}"]`), "and the week's rows stay");
      await expectVisible(across.getByText(/last week/).first(), "said as the week's");
      await expectCount(across.getByText(/the 2 weeks before/), 0, 'and never as the 2 weeks they are not');
      letGo();
      await expectVisible(across.getByText(/the 2 weeks before/).first(), 'once read, the figures are of the 2 weeks');
      await expectCount(line, 0, 'and the line is gone');
      await expectVisible(page.locator(`[data-stats-factory="${RAN[0]}"]`), `and the row of ${RAN[0]} is still there`);
      await settled(page);
      await photograph(page, path.join(OUT, `stats-${await themeOf(page)}.png`));
      await page.locator(`[data-stats-factory="${RAN[0]}"] a`).click();
      await page.waitForURL((url) => url.pathname === `/factories/${RAN[0]}/stats` && url.searchParams.get('range') === '14', {
        timeout: WAIT_MS,
      });
    } finally {
      for (const undo of back) undo();
    }
  },
} satisfies PageSpec;
