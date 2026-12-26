import path from 'node:path';
import { fed, photograph, themeOf, storeLineOf, runPath, openedPart } from '../board.ts';
import { expectCount, expectVisible, FEED_STREAM, feedAnswered, idle, Refused, settled } from '../checks.ts';
import { GATED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, storedAsks } from '../world.ts';

/** How long a change on the feed may take to show: well under the minute the board polls at while it follows the feed, and under 5 s. */
const LIVE_MS = 3_000;

/** Longer than 5 s: a board that polled a run every 5 s would read it within this time. */
const OLD_POLL_WINDOW_MS = 6_000;

export default {
  /**
   * The board follows the workflow feed, and reads what moves on it at once: one stream for the page, kept across a navigation inside the
   * board. While nothing moves the run is not read, for longer than a poll every 5 s would take. An approval written behind the page's back
   * — through the api, as `wf approve` from a terminal would be — shows within `LIVE_MS`, since the stream says it was asked before the
   * tick writes a line; and a line of the feed, as the tick would write it, has the run read again. Taken back the same way, so every
   * page after this one, and this one in the other theme, reads the store as seeded.
   */
  name: 'live',
  route: `/runs/${GATED.id}`,
  expect: async (page) => {
    const { id, gated } = GATED;
    if (Object.keys(storedAsks(id)).length > 0)
      throw new Refused(
        `the store is as seeded before the page approves anything — the run's asks hold ${Object.keys(storedAsks(id)).join(', ')}`,
      );
    const footer = page.locator('footer[data-machine-bar] [data-gauges-button][data-feed]');
    await feedAnswered(page);
    await expectVisible(footer.and(page.locator('[data-feed="open"]')), 'the gauges button says the feed is followed (data-feed="open")');
    await idle(page);

    let streams = 0;
    let reads = 0;
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname === FEED_STREAM) streams += 1;
      if (pathname === `/api/runs/${id}`) reads += 1;
    });

    await storeLineOf(page, 'Waiting').click();
    await page.waitForURL(/\/runs$/);
    await page.locator(`a[href="/runs/${id}"]`).first().click();
    await page.waitForURL(new RegExp(`/runs/${id}$`));
    await idle(page);
    if (streams !== 0)
      throw new Refused(`one stream of the feed a page, kept across a navigation inside the board — ${streams} more opened`);
    if ((await footer.getAttribute('data-feed')) !== 'open')
      throw new Refused(
        `the feed is still followed after the navigation — the gauges button says ${await footer.getAttribute('data-feed')}`,
      );

    const gate = page.locator(`section[aria-label="The gate of ${gated}"]`);
    const approve = gate.getByRole('button', { name: 'Approve', exact: true });
    const approval = (await openedPart(page, gated)).locator(`section[aria-label="The approval of ${gated}"]`);
    await expectVisible(approve, `${gated} waits at its gate`);

    const approvePath = `${await runPath(page, id)}/steps/${gated}/approve`;
    try {
      reads = 0;
      await page.waitForTimeout(OLD_POLL_WINDOW_MS);
      if (reads !== 0)
        throw new Refused(
          `with nothing said, the run is not polled every 5 s while the feed is followed — it was read ${reads} times in ${OLD_POLL_WINDOW_MS} ms`,
        );

      const answered = await page.request.post(new URL(approvePath, page.url()).href, {
        data: { message: GATED.words },
      });
      if (answered.status() !== 202)
        throw new Refused(`the api takes the approval — it answered ${answered.status()}: ${await answered.text()}`);
      await expectVisible(approval, `the approval shows under ${gated} within ${LIVE_MS} ms, before any line of the feed says so`, LIVE_MS);
      await expectCount(gate, 0, 'and the gate is gone', LIVE_MS);
      if (reads < 1) throw new Refused('the run was read again as the stream said it was asked');
      await idle(page);

      const again = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/runs/${id}`, { timeout: LIVE_MS });
      fed(id, gated, 'approved, try 1');
      await again;
      await idle(page);
      await settled(page);
      await photograph(page, path.join(OUT, `live-approved-${await themeOf(page)}.png`), { fullPage: true });
    } finally {
      dropStoredAsks(id);
      fed(id, gated, 'awaiting approval');
    }
    await expectVisible(
      approve,
      `with the approval taken back, ${gated} waits at its gate again within ${LIVE_MS} ms of the feed saying so`,
      LIVE_MS,
    );
    await expectCount(approval, 0, 'and its approval is gone from under it', LIVE_MS);
    if (streams !== 0) throw new Refused(`the page kept its one stream of the feed throughout — ${streams} more opened`);
  },
} satisfies PageSpec;
