import path from 'node:path';
import type { Page } from 'playwright';
import { askRunAction, fed, photograph, themeOf, openedPart } from '../board.ts';
import { expectCount, expectVisible, idle, literal, Refused, settled } from '../checks.ts';
import { GATED, HELD } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredMarker, OUT, plantStoredMarker, storedMarker } from '../world.ts';

export default {
  /**
   * A hold lifted on the board, as `wf hold <run> --off` lifts it (`DELETE /api/namespaces/:namespace/runs/:runId/hold`): GATED held until
   * HELD, as the `hold` page holds it, lifted from its page, asked twice. The lift removes
   * the hold's file — the page does not — and the board reads the run again of itself: no hold said, and plan's gate offered
   * again. What the api refuses is proven in its own tests (`apps/api/test/hold.test.ts`), since the e2e's watch counts every 4xx.
   */
  name: 'lift',
  route: '/runs',
  expect: async (page) => {
    const { id, gated } = GATED;
    const until = HELD.id;
    const word = `held until ${until} succeeds`;
    const holdIt = () => {
      if (storedMarker(id, 'hold') !== null) throw new Refused(`no hold on ${id} before the page writes one — the hold record is there`);
      plantStoredMarker(id, 'hold', JSON.stringify({ at: new Date().toISOString(), until: [until] }, null, 2));
      fed(id, 'held');
    };
    const lifted = (where: string) => {
      if (storedMarker(id, 'hold') !== null)
        throw new Refused(`the lift from ${where} removed the hold record once the api answered — it is still there`);
    };
    const theme = await themeOf(page);
    try {
      holdIt();
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const section = page.locator('section[aria-label="Held"]');
      await expectVisible(section.locator('p.font-mono', { hasText: new RegExp(`^${literal(word)}$`) }), `the run's page says ${word}`);
      const menu = await askRunAction(page, 'Lift…', `Lift the hold on ${id}`);
      await expectVisible(menu.getByText(`Lift the hold on ${id}?`), "the press in the run's menu asks");
      if (!(storedMarker(id, 'hold') !== null)) throw new Refused('the first press lifts nothing: the hold is still on disk');
      await settled(page);
      await photograph(page, path.join(OUT, `lift-run-asking-${theme}.png`), { fullPage: true });
      await menu.getByRole('button', { name: 'Lift', exact: true }).click();
      await expectCount(section, 0, 'the second press lifts, and the page says no hold');
      lifted('the run page');
      await expectVisible(
        (await openedPart(page, gated)).getByRole('button', { name: 'Approve', exact: true }),
        `and offers ${gated}'s Approve again`,
      );
      await expectCount(page.locator('[role="alert"][data-lift-refused]'), 0, 'with no refusal said');
      await settled(page);
      await photograph(page, path.join(OUT, `lift-lifted-${theme}.png`), { fullPage: true });
    } finally {
      await takeBack(page, id, gated);
    }
  },
} satisfies PageSpec;

/** Whatever hold the page left, taken back as `wf hold --off` does and said on the feed, so every page after reads the store as seeded. */
async function takeBack(page: Page, id: string, gated: string) {
  const left = storedMarker(id, 'hold') !== null;
  dropStoredMarker(id, 'hold');
  dropStoredMarker(id, 'unheld');
  fed(id, gated, 'awaiting approval');
  if (left) await idle(page);
}
