import path from 'node:path';
import type { Page } from 'playwright';
import { stepAnchor } from '../../../src/lib/asks.ts';
import { cancelledAt, openReceipt, photograph, themeOf } from '../board.ts';
import { expectOnScreen, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { DIAMOND, UNMERGED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, keptSteps, OUT, storedRecord, storeRecord } from '../world.ts';

/** The run the page writes, its one step signed off and judged by the condition `jobs`, and what a writer says of that condition. */
const STOPPED = {
  id: 'stopped-by-its-jobs-e2e',
  title: 'Stopped by its jobs',
  step: 'implement',
  condition: 'jobs',
  message: 'Two jobs failed on the commit that was pushed.\n\ntest: a total of no lines is 0\ntypes: total.ts, 14:3',
  fix: 'Push the branch again',
};

/** Writes STOPPED beside the seed, a copy of UNMERGED whose step waits on its condition, and its condition False through the api. */
async function stop(page: Page) {
  const { handedOff: _, ...step } = (storedRecord(UNMERGED.id) as { steps: { implement: Record<string, unknown> } }).steps.implement;
  const checks = [{ name: STOPPED.condition, condition: STOPPED.condition }];
  const stepsFiles = keptSteps([{ name: STOPPED.step, after: [], body: 'Implement what was asked.', harness: 'claude', checks }]);
  const record = { ...storedRecord(UNMERGED.id), id: STOPPED.id, brief: STOPPED.title, stepsFiles, steps: { [STOPPED.step]: step } };
  storeRecord(STOPPED.id, JSON.stringify(record));
  const at = `/api/namespaces/default/runs/${STOPPED.id}/steps/${STOPPED.step}/conditions/${STOPPED.condition}`;
  const remedies = [{ name: STOPPED.fix, hint: 'Push it once the total is right.' }];
  const data = { status: 'False', try: 1, message: STOPPED.message, unblock: 'person', remedies };
  const wrote = await page.request.put(new URL(at, page.url()).href, { data });
  if (!wrote.ok()) throw new Refused(`the condition is written False — the api answers ${wrote.status()}: ${await wrote.text()}`);
}

/** A step stopped by a condition written False is listed on Home with its reason and its fix's name, and its link lands on its row. */
async function homeSaysWhy(page: Page) {
  const back = page.url();
  try {
    await stop(page);
    await page.goto(new URL('/', back).href, { waitUntil: 'load' });
    await idle(page);
    const row = page.locator(`li[data-home-waiting="${STOPPED.id}"]`);
    const why = row.locator(`[data-blocks="${STOPPED.step}"] [data-reason-short]`);
    await expectVisible(why, `Home says why ${STOPPED.id} waits`);
    const said = await why.textContent();
    if (said !== STOPPED.message) throw new Refused(`Home says the whole of what the condition says — it says ${JSON.stringify(said)}`);
    await expectVisible(row.locator('[data-fix]', { hasText: STOPPED.fix }), "with the recommended fix's name");
    await settled(page);
    await photograph(row, path.join(OUT, `waits-why-${await themeOf(page)}.png`));
    await row.getByRole('link').click();
    const anchor = stepAnchor(STOPPED.step);
    await page.waitForURL((url) => url.pathname === `/runs/${STOPPED.id}` && url.hash === `#${anchor}`, { timeout: WAIT_MS });
    await expectOnScreen(page.locator(`article[id="${anchor}"]`).first(), "its link lands on the step's row of the run's page");
  } finally {
    await page.goto(back, { waitUntil: 'load' });
    dropStoredRun(STOPPED.id);
  }
  await idle(page);
}

export default {
  /**
   * A run that waits on a run that was called off: its page says what `wf decide` says of it, and offers nothing else. Then a step stopped
   * by a condition written False, in a run written beside the seed and taken back: Home says why, and its link lands on the step.
   */
  name: 'waits',
  route: `/runs/${DIAMOND.orphan.id}`,
  expect: async (page) => {
    const { cancelled, orphan } = DIAMOND;
    const banner = page.locator('section[aria-label="Waiting on runs"][data-on-you="true"]');
    await expectVisible(
      banner.getByText(DIAMOND.words.orphan, { exact: true }),
      `the page says what wf get runs says of ${orphan.id}: ${DIAMOND.words.orphan}`,
    );
    const advice = `${cancelled.id} was cancelled at ${cancelledAt()}, and a cancelled run never succeeds — yours to resolve: nemia release ${cancelled.id}, or nemia cancel ${orphan.id}, or start the work again without --after ${cancelled.id}`;
    await expectVisible(banner.locator('[data-advice]', { hasText: advice }), 'and what wf decide leaves you to do, word for word');
    await expectVisible(banner.locator(`a[href="/runs/${cancelled.id}"]`), `${cancelled.id} is linked to its page`);
    await expectVisible(
      (await openReceipt(page, 'where')).locator('[data-fact="started"] dd', {
        hasText: /^not yet$/,
      }),
      `${orphan.id} has not started, whatever time has passed since it was created: nothing of it is filed`,
    );
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    await expectVisible(graph.locator('[data-step="implement"]'), 'its root is drawn on the graph, still to come');
    await settled(page);
    await homeSaysWhy(page);
  },
} satisfies PageSpec;
