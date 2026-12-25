import path from 'node:path';
import { photograph, themeOf, widthPast } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { seedSplit, SPLIT } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** A narrow column, as a phone gives. */
const NARROW = { width: 360, height: 844 };

export default {
  /**
   * The page of a run that split, the run written by the page and taken back (`seedSplit`): the api counts the lists its first step signed
   * off with and names the field each lane hands on, and the graph says them. Wide, the lane into the node that starts a run for each
   * chapter says its route and the count, the node how many it started; the card node, handed an empty list, says no card and no count.
   * At 360 px the graph falls to a size with no words on its lanes, the count is beside the node, and the page scrolls no way sideways.
   */
  name: 'split',
  route: '/runs',
  expect: async (page) => {
    const back = seedSplit(store!);
    const was = page.viewportSize();
    try {
      await page.goto(new URL(`/runs/${SPLIT.id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const theme = await themeOf(page);
      const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
      const lane = (to: string) => graph.locator(`[data-lane-label="${to}"]`);
      const named = (step: string) => graph.locator(`[data-named="${step}"]`);
      const count = String(SPLIT.chapters.length);
      await expectTexts(lane(SPLIT.parts).locator('[data-lane-word]'), [SPLIT.taken], 'the lane says the route that was taken');
      await expectTexts(lane(SPLIT.parts).locator('[data-lane-count]'), [count], 'and how many chapters it hands on');
      await expectVisible(named(SPLIT.parts).filter({ hasText: `${count} runs` }), 'the node says how many runs it started');
      await expectTexts(lane(SPLIT.cards).locator('[data-lane-word]'), ['cards'], 'the lane into the card node says its field');
      await expectCount(lane(SPLIT.cards).locator('[data-lane-count]'), 0, 'an empty list is quiet');
      await expectVisible(named(SPLIT.cards).filter({ hasText: 'no card' }), 'and its node says it filed none');
      await expectTexts(
        lane(SPLIT.condition).locator('[data-lane-word]'),
        ['handsOver'],
        'the lane into the condition says the field it reads',
      );
      await settled(page);
      await photograph(graph, path.join(OUT, `split-graph-${theme}.png`));
      await photograph(page, path.join(OUT, `split-wide-${theme}.png`), { fullPage: true });

      await page.setViewportSize(NARROW);
      await expectTexts(graph.locator(`[data-figure="${SPLIT.parts}"]`), [count], 'narrow, the count is beside the node');
      await expectCount(graph.locator('[data-lane-label]'), 0, 'and no lane says a word');
      const past = await widthPast(page);
      if (past > 0) throw new Refused(`the run's page at ${NARROW.width} px scrolls no way sideways — it runs ${past} px past`);
      await settled(page);
      await photograph(page, path.join(OUT, `split-narrow-${theme}.png`), { fullPage: true });
    } finally {
      if (was) await page.setViewportSize(was);
      back();
    }
    await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
