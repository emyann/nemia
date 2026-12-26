import path from 'node:path';
import { fed, isRunAction, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, Refused, settled, WAIT_MS } from '../checks.ts';
import { GATED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredAsks, OUT, storedAsks } from '../world.ts';

export default {
  /**
   * What the run asks of you, at the top, and where it is answered: GATED's ask, approve plan, is the one frame at the top of the page,
   * holding its gate and Approve; pressed there, the api takes the approval (`useApprove`) and writes it as `nemia approve`
   * does, and the ask goes from the top. The approval is taken back.
   */
  name: 'run-asks',
  route: `/runs/${GATED.id}`,
  expect: async (page) => {
    const { id, gated } = GATED;
    const framed = page.locator(`section[aria-label="Waits on you"][data-step="${gated}"]`);
    await expectVisible(framed, `the top of the page, in one frame, asks you to approve ${gated}`);
    const gate = framed.locator(`section[aria-label="The gate of ${gated}"]`);
    const approve = gate.getByRole('button', { name: 'Approve', exact: true });
    await expectVisible(approve, `the whole gate is in the frame`);
    await settled(page);
    await photograph(framed, path.join(OUT, `run-asks-part-${await themeOf(page)}.png`));

    try {
      const [answered] = await Promise.all([
        page.waitForResponse(
          (r) => r.request().method() === 'POST' && isRunAction(new URL(r.url()).pathname, id, `/steps/${gated}/approve`),
          { timeout: WAIT_MS },
        ),
        approve.click(),
      ]);
      if (answered.status() !== 202) throw new Refused(`the api takes the approval made in the part — it answered ${answered.status()}`);
      if (storedAsks(id)[`approve-${gated}-1`] === undefined)
        throw new Refused(`the approval is written in the run's asks, as nemia approve does, as approve-${gated}-1`);
      await expectCount(framed, 0, 'approved, the top asks nothing more, and the frame offers the gate no more');
      const sent = page.locator(`section[aria-label="Sent"] [data-sent-ask="${gated}"] button:disabled`);
      await expectVisible(sent, 'and says the approval is sent, its button greyed, until the run picks it up');
    } finally {
      dropStoredAsks(id);
      fed(id, gated, 'awaiting approval');
    }
    await expectVisible(approve, `taken back, ${gated} waits at its gate again`);
  },
} satisfies PageSpec;
