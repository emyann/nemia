import path from 'node:path';
import type * as RunObject from 'objects';
import { photograph, themeOf, openedPart } from '../board.ts';
import { expectVisible, idle, settled } from '../checks.ts';
import { FAKE } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** What FAKE's other waiting step reads as once done, so that its refused check is the one step that waits on you. */
const DONE_WORDS = {
  phase: 'succeeded',
  reason: 'CheckPassed',
  on: null,
  via: null,
  verdict: null,
  note: null,
} as const satisfies Partial<RunObject.RunStepStatus>;

/** FAKE's run read with its other waiting step done: the refused check is then the one step that waits on you. */
const onlyRefused = (read: RunObject.Run) => ({
  ...read,
  status: {
    ...read.status,
    status: 'waiting',
    steps: read.status.steps.map((s) => (s.name === FAKE.blocked ? { ...s, ...DONE_WORDS } : s)),
    waitingOnYou: read.status.waitingOnYou.filter((name) => name !== FAKE.blocked),
  },
});

/** Whether `url` is the list of the runs, which the waiting cards are drawn from. */
const listRead = (url: URL) => url.pathname === '/api/runs';

/** Whether `url` is the read of FAKE's run, never one of its steps'. */
const fakeRead = (url: URL) => url.pathname === `/api/runs/${FAKE.id}`;

export default {
  /**
   * A step whose check failed, on its run's page, with the run's other waiting step read as done: the api's read of FAKE's run held with
   * `route`. The step waits on you, as the package says, so its chip is the yellow of a wait and its card names the check and the last
   * line it printed, the run's result says the run waits and links the step, and its part offers the fixes the api gives, as the card's
   * Fix it does. The page writes nothing to the store.
   */
  name: 'failed-check',
  route: '/factories/default',
  expect: async (page) => {
    const theme = await themeOf(page);
    await page.route(fakeRead, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      return route.fulfill({ json: onlyRefused((await (await route.fetch()).json()) as RunObject.Run) });
    });
    await page.route(listRead, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const list = (await (await route.fetch()).json()) as { items: RunObject.Run[] };
      const items = list.items.map((run) => (run.metadata.name === FAKE.id ? onlyRefused(run) : run));
      return route.fulfill({ json: { ...list, items } });
    });
    try {
      await page.goto(new URL(`/runs/${FAKE.id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
      const chip = graph.locator(`[data-step="${FAKE.refused}"][data-state="failed-check"]`);
      await expectVisible(chip, 'a step whose check failed is drawn as work to retry');
      const result = page.locator('[data-run-line]');
      await expectVisible(
        page.locator(`[data-run-line][data-result-stands="yours"] a[data-result-step="${FAKE.refused}"]`),
        `the run's result says it waits on you, at ${FAKE.refused}`,
      );
      await expectVisible(
        (await openedPart(page, FAKE.refused)).locator(`[data-fixes="${FAKE.refused}"] [data-fix-press]`).first(),
        `a fix is offered for ${FAKE.refused}`,
      );
      await settled(page);
      await photograph(result, path.join(OUT, `failed-check-run-${FAKE.refused}-${theme}.png`));
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const card = page.locator(`[data-section="waiting"] [data-run="${FAKE.id}"]`);
      await expectVisible(
        card.getByText('check: npm error code 1', { exact: true }),
        'the waiting card says which check failed and the last line it printed',
      );
      await expectVisible(card.locator(`[data-fix="${FAKE.refused}"]`), 'and its button opens the fixes');
      await settled(page);
      await photograph(card, path.join(OUT, `failed-check-card-${FAKE.refused}-${theme}.png`));
    } finally {
      await page.unroute(fakeRead);
      await page.unroute(listRead);
    }
  },
} satisfies PageSpec;
