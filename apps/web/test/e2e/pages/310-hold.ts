import path from 'node:path';
import type { Page } from 'playwright';
import { fed, openFold, partOf, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, literal, Refused, settled } from '../checks.ts';
import { DIAMOND, GATED, HELD } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredMarker, OUT, plantStoredMarker, storedMarker } from '../world.ts';

export default {
  /**
   * A run a person holds until another lands (`wf hold`), on the board: GATED, at plan's gate, held until HELD, a run in flight
   * on the same repository and branch, which `wf hold` takes (`holdRefusal`).
   * Its page says the hold and how to lift it, links HELD, and
   * offers no answer. The hold is written as `wf hold` writes it, then taken back as `wf hold --off` does and said on the feed, so every
   * page after reads the store as seeded — and the card, read again, offers its gate as it did. That hold is one older code wrote, with
   * no why and no name, and reads the plain line; the one written next has both (`heldWithWords`). Last, a held run nothing of which has
   * started (`heldNotStarted`).
   */
  name: 'hold',
  route: '/runs',
  expect: async (page) => {
    const { id, gated } = GATED;
    const until = HELD.id;
    const word = `held until ${until} succeeds`;
    const advice = `nothing of ${id} is filed, and nothing is asked of you, until ${until} has succeeded; to go on before then: nemia hold ${id} --off`;
    try {
      if (storedMarker(id, 'hold') !== null) throw new Refused(`no hold on ${id} before the page writes one — the hold record is there`);
      plantStoredMarker(id, 'hold', JSON.stringify({ at: new Date().toISOString(), until: [until] }, null, 2));
      fed(id, 'held');

      await settled(page);
      const theme = await themeOf(page);
      await photograph(page, path.join(OUT, `hold-held-${theme}.png`), { fullPage: true });

      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const section = page.locator('section[aria-label="Held"]');
      await expectVisible(section.locator('p.font-mono', { hasText: new RegExp(`^${literal(word)}$`) }), `the run's page says ${word}`);
      await expectVisible(section.locator('[data-advice]', { hasText: new RegExp(`^${literal(advice)}$`) }), 'and how to lift it');
      await expectVisible(section.getByRole('link', { name: until, exact: true }), `and links ${until}`);
      const step = partOf(page, gated);
      await expectVisible(
        page.locator(`section[aria-label="The run's steps as a graph"] .react-flow__node[data-id="${gated}"] [data-state="held"]`),
        `${gated}'s chip is held on its page's graph`,
      );
      await expectVisible(step.locator('[data-step-tag]', { hasText: /^held$/i }), `and its part's tag says held`);
      await expectCount(step.getByRole('button', { name: 'Approve', exact: true }), 0, `and ${gated}'s part offers no Approve`);
      await expectCount(page.locator('[data-fold="decide"]'), 0, 'and the page no Decide fold');
      await expectCount(page.locator('[data-run-state="waiting"], [data-waits-on-you]'), 0, 'and nothing on it says it waits on you');
      await expectCount(page.locator('[data-gate-band]'), 0, 'and no step of it has a gate band');
      await settled(page);
      await photograph(page, path.join(OUT, `hold-run-${theme}.png`), { fullPage: true });
    } finally {
      dropStoredMarker(id, 'hold');
      dropStoredMarker(id, 'unheld');
      fed(id, gated, 'awaiting approval');
    }

    await expectCount(page.locator('section[aria-label="Held"]'), 0, 'with the hold lifted, the run page says no hold');
    await expectVisible(partOf(page, gated).getByRole('button', { name: 'Approve', exact: true }), `and offers ${gated}'s Approve again`);
    await heldWithWords(page);
    await heldNotStarted(page);
  },
} satisfies PageSpec;

/**
 * GATED held until HELD as `wf hold --why … --by operator` writes it: its row on Runs, its page and its gate's
 * note each say the hold's why and who put it beside `held until`, in the package's words; the note names HELD off the hold
 * alone. The hold is then taken back, and the run's page says no hold.
 */
async function heldWithWords(page: Page) {
  const { id, gated } = GATED;
  const why = `merge conflicts in five files with ${HELD.id}'s branch: rebase on it once it lands, then go on`;
  const word = `held until ${HELD.id} succeeds (why: ${why}; by operator)`;
  const noted = `held until ${HELD.id} succeeds (why: ${why}; by operator); its approval is asked once the hold lifts`;
  const whole = new RegExp(`^${literal(word)}$`);
  try {
    if (storedMarker(id, 'hold') !== null)
      throw new Refused(`no hold on ${id} before the page writes one with words — the hold record is there`);
    plantStoredMarker(id, 'hold', JSON.stringify({ at: new Date().toISOString(), until: [HELD.id], why, by: 'operator' }, null, 2));
    fed(id, 'held');
    const theme = await themeOf(page);

    await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(
      page.locator(`[data-runs-page] [data-run="${id}"] [data-run-steps][aria-label*=" held"]`),
      `on Runs, which says less, ${id} is drawn with its steps held on its rail`,
    );
    await expectVisible(
      page.locator(`[data-runs-page] [data-run="${id}"] [data-now-words]`, { hasText: /^held\b/i }),
      'and its row says the hold in its few words, as the card does: a row says what a card at md does',
    );
    await settled(page);
    await photograph(page, path.join(OUT, `hold-said-runs-${theme}.png`), { fullPage: true });

    await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('section[aria-label="Held"] p.font-mono', { hasText: whole }), `the run's page says ${word}`);
    await expectVisible(
      (await openFold(partOf(page, gated), 'detail')).locator('[data-note]', {
        hasText: new RegExp(`^${literal(noted)}$`),
      }),
      `and ${gated}'s note, at the gate the hold keeps back, says it too`,
    );
    await settled(page);
    await photograph(page, path.join(OUT, `hold-said-run-${theme}.png`), { fullPage: true });
  } finally {
    dropStoredMarker(id, 'hold');
    dropStoredMarker(id, 'unheld');
    fed(id, gated, 'awaiting approval');
  }
  await expectCount(page.locator('section[aria-label="Held"]'), 0, 'with the hold with words lifted, the run page says no hold');
}

/**
 * DIAMOND's bottom, nothing of it filed, held until HELD: on Runs its row's Now says held, and its one step is drawn as any step to
 * come, never grey as if nearly done; on its page the step's chip is to come too, its hover saying the hold. The hold is then taken
 * back.
 */
async function heldNotStarted(page: Page) {
  const { id } = DIAMOND.bottom;
  try {
    if (storedMarker(id, 'hold') !== null) throw new Refused(`no hold on ${id} before the page writes one — the hold record is there`);
    plantStoredMarker(id, 'hold', JSON.stringify({ at: new Date().toISOString(), until: [HELD.id] }, null, 2));
    fed(id, 'held');
    const theme = await themeOf(page);

    await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    const rail = page.locator(`[data-runs-page] [data-run="${id}"] [data-run-steps]`);
    await expectVisible(
      rail.locator('[data-step="implement"][data-state="waiting"]'),
      `on Runs, ${id}'s step not started is drawn to come`,
    );
    await expectCount(rail.locator('[data-state="held"]'), 0, 'and none of its steps is drawn held');
    await expectVisible(
      page.locator(`[data-runs-page] [data-run="${id}"] [data-now-word]`, { hasText: /^implement$/ }),
      'its chip names the step the hold keeps from starting',
    );
    await expectVisible(
      page.locator(`[data-runs-page] [data-run="${id}"] [data-now-words]`, { hasText: /^held\b/i }),
      'and what it does now is the hold, said by the run',
    );
    await settled(page);
    await photograph(page, path.join(OUT, `hold-not-started-runs-${theme}.png`), { fullPage: true });

    await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('section[aria-label="Held"]'), `${id}'s page says it is held`);
    const chip = page
      .locator(`section[aria-label="The run's steps as a graph"] .react-flow__node[data-id="implement"] [data-state="waiting"]`)
      .first();
    await expectVisible(chip, 'and its step not started has the chip of a step to come, on its graph');
    await expectVisible(partOf(page, 'implement').locator('[data-step-tag]', { hasText: /^pending$/i }), 'and its part says pending');
    if (!(await chip.getAttribute('title'))?.includes('holds the run'))
      throw new Refused(`the chip says on hover that it waits on the hold — it says ${JSON.stringify(await chip.getAttribute('title'))}`);
    await settled(page);
    await photograph(page, path.join(OUT, `hold-not-started-run-${theme}.png`), { fullPage: true });
  } finally {
    dropStoredMarker(id, 'hold');
    dropStoredMarker(id, 'unheld');
    fed(id, 'waiting');
  }
}
