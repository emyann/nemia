import path from 'node:path';
import type * as RunObject from 'objects';
import { partOf, photograph, themeOf } from '../board.ts';
import { expectTexts, expectVisible, idle, settled } from '../checks.ts';
import { FAKE } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';
import { PERSON } from '../../../src/lib/words.ts';

/** What FAKE's other waiting step reads as once done, so that its refused check is the one step that waits on you. */
const DONE_WORDS = {
  phase: 'succeeded',
  reason: 'CheckPassed',
  on: null,
  via: null,
  verdict: null,
  note: null,
} as const satisfies Partial<RunObject.RunStepStatus>;

/** Whether `url` is the read of FAKE's run, never one of its steps'. */
const fakeRead = (url: URL) => url.pathname === `/api/runs/${FAKE.id}`;

export default {
  /**
   * A step whose check failed, on its run's page, with the run's other waiting step read as done: the api's read of FAKE's run held with
   * `route`. The step waits on you, as the package says, so its chip is the yellow of a wait and its tag says its check failed, the run's
   * result says the run waits and links the step, and Try again is offered for it. The page writes nothing to the store.
   */
  name: 'failed-check',
  route: '/factories/default',
  expect: async (page) => {
    const theme = await themeOf(page);
    await page.route(fakeRead, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const read = (await (await route.fetch()).json()) as RunObject.Run;
      const steps = read.status.steps.map((s) => (s.name === FAKE.blocked ? { ...s, ...DONE_WORDS } : s));
      const waitingOnYou = (read.status.waitingOnYou ?? []).filter((name) => name !== FAKE.blocked);
      return route.fulfill({ json: { ...read, status: { ...read.status, steps, waitingOnYou } } });
    });
    try {
      await page.goto(new URL(`/runs/${FAKE.id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
      const chip = graph.locator(`.react-flow__node[data-id="${FAKE.refused}"] [data-state="failed-check"]`);
      await expectTexts(chip, [PERSON['failed-check'].rail], 'a step whose check failed is drawn as work to retry');
      const result = page.locator('section[data-run-result]');
      await expectVisible(
        result.locator(`[data-result-stands="yours"] a[data-result-step="${FAKE.refused}"]`),
        `the run's result says it waits on you, at ${FAKE.refused}`,
      );
      await expectVisible(partOf(page, FAKE.refused).locator('[data-offer="try-again"]'), `Try again is offered for ${FAKE.refused}`);
      await settled(page);
      await photograph(result, path.join(OUT, `failed-check-run-${FAKE.refused}-${theme}.png`));
    } finally {
      await page.unroute(fakeRead);
    }
    await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    const card = page.locator(`[data-section="waiting"] [data-run="${FAKE.id}"]`);
    await expectVisible(card.locator('[data-wait-tag]', { hasText: 'check failed' }), 'the waiting card says the check failed');
    await settled(page);
    await photograph(card, path.join(OUT, `failed-check-card-${FAKE.refused}-${theme}.png`));
  },
} satisfies PageSpec;
