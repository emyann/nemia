import path from 'node:path';
import { PATH_POLL_MS } from '../../../src/lib/lifecyclePath.ts';
import { openDebug, photograph, themeOf, openedPart } from '../board.ts';
import { expectCount, expectInView, expectVisible, idle, Refused, settled } from '../checks.ts';
import { SAYING } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, taskJournalWritten, taskJournalAppended, taskJournalOf } from '../world.ts';

/** How long a move of the task may take to show: a few of the sheet's polls. */
const POLLED_MS = 4 * PATH_POLL_MS;

/** A phone's window: narrower than the lifecycle drawing at its own size. */
const PHONE = { width: 390, height: 844 };

export default {
  /**
   * In a narrow window the Debug panel's Full width sheet draws the lifecycle at its own size (a state's name is shown as large as it is
   * drawn), scrolls sideways, and keeps the lit state in view. Draft's session, at work, is then asked to stop behind the page's back,
   * which changes no step's word, so nothing is said on the feed, and the open sheet lights stopping within a few polls and brings it into
   * view. The journal is put back as seeded, the window as it was, and working is lit again. The page follows a live session, whose
   * stream never finishes (`follows`).
   */
  name: 'debug-wide-polled',
  route: `/runs/${SAYING.run}`,
  follows: true,
  expect: async (page) => {
    const taskId = `${SAYING.run}-${SAYING.step}`;
    const seeded = taskJournalOf(store!, taskId);
    const was = page.viewportSize();
    await page.setViewportSize(PHONE);
    const { panel, lifecycle } = await openDebug(await openedPart(page, SAYING.step), taskId);
    await expectVisible(lifecycle.locator('[data-state="working"][data-lit]'), 'draft’s session is at work: working lit');
    try {
      await panel.getByRole('button', { name: 'Full width' }).click();
      const sheet = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: "The task's path through the runtime's lifecycle" }) });
      await expectVisible(
        sheet.getByRole('heading', { name: "The task's path through the runtime's lifecycle" }),
        'Full width opens a sheet',
      );
      const wide = sheet.locator('[data-machine="lifecycle"]');
      await expectVisible(wide, 'drawing the lifecycle');
      await expectCount(wide.locator('[data-state][data-lit]'), 1, 'one state lit in the sheet');
      const working = wide.locator('[data-state="working"][data-lit]');
      await expectVisible(working, 'the one the panel shows: working');
      await idle(page);
      await settled(page);

      const zoom = await working.locator('[data-state-name]').evaluate((e) => {
        const el = e as HTMLElement;
        return el.getBoundingClientRect().height / el.offsetHeight;
      });
      if (Math.abs(zoom - 1) > 0.01)
        throw new Refused(`in a narrow window the sheet draws the graph at its own size — its zoom is ${zoom.toFixed(2)}, not 1`);
      const body = sheet.locator('[data-wide-body]');
      const [across, shown] = await body.evaluate((e) => [e.scrollWidth, e.clientWidth] satisfies [number, number]);
      if (!(across > shown))
        throw new Refused(`the sheet scrolls sideways in a narrow window — its body is ${across} px wide in a view of ${shown} px`);
      await expectInView(working, body, 'the lit state lies in the sheet’s view, across as well as down');
      await photograph(sheet, path.join(OUT, `debug-wide-polled-narrow-${await themeOf(page)}.png`));

      taskJournalAppended(store!, taskId, `${JSON.stringify({ kind: 'stop-requested', at: new Date().toISOString() })}\n`);
      const stopping = wide.locator('[data-state="stopping"][data-lit]');
      await expectVisible(
        stopping,
        `asked to stop, with nothing said on the feed, the open sheet lights stopping within ${POLLED_MS} ms: it polls a task still moving`,
        POLLED_MS,
      );
      await expectCount(wide.locator('[data-state][data-lit]'), 1, 'and it alone');
      await expectVisible(wide.locator('[data-route="working->stopping"][data-taken]'), 'and its route, from working, is taken');
      const shownEntry = (await sheet.locator('[data-shown]').innerText()).trim();
      if (!shownEntry.endsWith(', the newest')) throw new Refused(`the sheet shows the newest entry — it says ${shownEntry}`);
      await expectInView(stopping, body, 'the sheet’s body follows the lit state into view');
      await settled(page);
      await photograph(sheet, path.join(OUT, `debug-wide-polled-stopping-${await themeOf(page)}.png`));
    } finally {
      taskJournalWritten(store!, taskId, seeded);
    }
    await expectVisible(
      page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: "The task's path through the runtime's lifecycle" }) })
        .locator('[data-machine="lifecycle"] [data-state="working"][data-lit]'),
      'with the journal put back, working is lit again in the sheet',
      POLLED_MS,
    );
    await page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: "The task's path through the runtime's lifecycle" }) })
      .getByRole('button', { name: 'Close' })
      .click();
    await expectCount(
      page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: "The task's path through the runtime's lifecycle" }) }),
      0,
      'the sheet closed',
    );
    if (was) await page.setViewportSize(was);
  },
} satisfies PageSpec;
