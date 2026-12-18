import {} from '../board.ts';
import { expectCount, settled, Refused } from '../checks.ts';
import { NEIGHBOUR } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

export default {
  /**
   * A run with a step at work: its graph has a node per step, the line into the step at work is walked and the line behind the failed step ahead, and
   * only the step at work rings. Once a person asks for reduced motion, with the page open, the ring stands still.
   */
  name: 'moving',
  route: `/runs/${NEIGHBOUR.id}`,
  expect: async (page) => {
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    await expectCount(
      graph.locator('[data-step]'),
      NEIGHBOUR.steps.length,
      `the run's graph has a node per step (${NEIGHBOUR.steps.join(', ')})`,
    );
    const arrow = (id: string) => graph.locator(`[data-arrow="${id}"]`);
    await expectCount(
      arrow(NEIGHBOUR.running).and(page.locator('[data-state="gone"]')),
      1,
      `the line ${NEIGHBOUR.running} is walked: plan is done, and draft's session is at work`,
    );
    await expectCount(
      arrow(NEIGHBOUR.still).and(page.locator('[data-state="ahead"]')),
      1,
      `${NEIGHBOUR.still} is to come: ship will not be filed`,
    );
    const pulse = graph.locator('[data-step="draft"] [data-step-pulse]');
    await expectCount(pulse, 1, "the one step at work rings: draft's mark pulses");
    await expectCount(graph.locator('[data-step-pulse]'), 1, 'and no other step pulses');
    const still = () => pulse.evaluate((el) => getComputedStyle(el).animationName);
    if ((await still()) === 'none') throw new Refused("draft's ring animates while the person has not asked for less motion");

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expectCount(pulse, 1, 'with reduced motion asked for, the ring is still drawn: the step is still at work');
    if ((await still()) !== 'none') throw new Refused('with reduced motion asked for, nothing pulses');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    if ((await still()) === 'none') throw new Refused('the ring pulses again once the person no longer asks, without a reload');
    await settled(page);
  },
} satisfies PageSpec;
