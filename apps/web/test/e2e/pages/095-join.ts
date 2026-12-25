import path from 'node:path';
import { passTaken, photograph, themeOf, widthPast } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { JOIN, partRunOf, seedJoin, type JoinStage } from '../seedJoin.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** A narrow column, as a phone gives. */
const NARROW = { width: 360, height: 844 };

/** What the join says at each stage: its count under its name, how its run stands, and the part that needs the person. */
const SAYS = {
  split: { count: '0 of 5 done', needs: [] },
  asks: { count: '3 of 5 done', needs: [`${JOIN.asks}waits on you`] },
  joined: { count: '5 of 5 done', needs: [] },
} as const satisfies Record<JoinStage, { count: string; needs: readonly string[] }>;

export default {
  /**
   * The page of a run of the example workflow `join`, written by the page and taken back (`seedJoin`), at three stages: split, with three
   * parts done and one waiting on the person, and joined. The api counts the parts, and the graph says them under the join's name, a bar
   * for each before it. While it is open the runs page lists it under Joining, with its count, and the part that asks among what waits on
   * the person, once. At 360 px the count is beside the join's glyph, and neither page scrolls sideways.
   */
  name: 'join',
  route: '/runs',
  expect: async (page) => {
    const was = page.viewportSize();
    const at = (route: string) => page.goto(new URL(route, page.url()).href, { waitUntil: 'load' });
    let back = () => {};
    try {
      const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
      const join = graph.locator('[data-named="join"]');
      for (const stage of ['split', 'asks', 'joined'] as const) {
        back = seedJoin(store!, stage);
        await passTaken(page);
        const { count, needs } = SAYS[stage];
        await at(`/runs/${JOIN.id}`);
        await idle(page);
        const theme = await themeOf(page);
        await expectTexts(join.locator('[data-join-count]'), [count], `${stage}: how many parts are done, as the api counts them`);
        await expectTexts(join.locator('[data-part-needs]'), [...needs], `${stage}: the part that needs the person, by name`);
        await expectCount(graph.locator('[data-bar]'), JOIN.parts.length, `${stage}: a bar for each part`);
        await settled(page);
        await photograph(page, path.join(OUT, `join-${stage}-wide-${theme}.png`), { fullPage: true });
        if (stage === 'joined') continue;

        await page.setViewportSize(NARROW);
        await expectTexts(graph.locator('[data-figure="join"]'), [`${count[0]}/5`], 'narrow, the count is beside the glyph');
        const past = await widthPast(page);
        if (past > 0) throw new Refused(`the run's page at ${NARROW.width} px scrolls no way sideways — it runs ${past} px past`);
        await settled(page);
        await photograph(page, path.join(OUT, `join-${stage}-narrow-${theme}.png`), { fullPage: true });
        if (was) await page.setViewportSize(was);

        await at('/runs');
        await idle(page);
        const joining = page.locator('[data-section="joining"]');
        await expectVisible(joining.locator(`[data-run="${JOIN.id}"]`).filter({ hasText: count }), 'the run is listed under Joining');
        await expectCount(page.locator(`[data-section="in-flight"] [data-run="${JOIN.id}"]`), 0, 'and not in flight');
        await expectCount(page.locator(`article[data-run="${JOIN.id}"]`), 0, 'nor among what waits on the person');
        const asking = partRunOf(JOIN.asks);
        await expectCount(page.locator(`article[data-run="${asking}"]`), needs.length, 'where its part is, once');
        if (needs.length > 0)
          await expectCount(
            joining.locator(`[data-part-needs="${JOIN.asks}"] a[href="/runs/${asking}"]`),
            1,
            "its row names that part, linked to the part's run",
          );
        await settled(page);
        await photograph(page, path.join(OUT, `join-${stage}-runs-${theme}.png`), { fullPage: true });
      }
    } finally {
      if (was) await page.setViewportSize(was);
      back();
    }
    await at('/runs');
    await idle(page);
  },
} satisfies PageSpec;
