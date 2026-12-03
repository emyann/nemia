import type { Page } from 'playwright';
import { LIST_PAGE } from 'objects';
import { OPEN_SELECTOR, type OpenRuns } from '../../../src/lib/api/runs.ts';
import { atWork, atWorkWords } from '../../../src/lib/footer.ts';
import { gaugesOf, openAnswered, storeLineOf } from '../board.ts';
import { expectTexts, idle, Refused } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

/** The factory whose Workflows page the frame is read on: the one that holds a run. */
const FACTORY = FACTORIES.hiring.name;
/**
 * The whole list of the runs, the plain RunList, and the frame's, the RunList of the runs not finished, each by the path and query of its
 * first page on the api (every page asked of the most a page holds) as a request's address says them decoded.
 */
const [WHOLE, LIGHT] = [`/api/runs?limit=${LIST_PAGE.most}`, `/api/runs?limit=${LIST_PAGE.most}&fieldSelector=${OPEN_SELECTOR}`];

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** The sidebar's Waiting badge counts what `open`, the api's light answer across every factory, says waits; none for none. */
async function railCounts(page: Page, open: OpenRuns, where: string) {
  await expectTexts(
    storeLineOf(page, 'Waiting').locator('[data-slot="badge"]'),
    open.counts.waiting ? [String(open.counts.waiting)] : [],
    `${where}: the Waiting badge counts what the api says waits`,
  );
}

export default {
  /**
   * The frame's reads, on two pages that hold no reader of the whole list, Agents and a factory's Workflows: the sidebar's Waiting badge
   * and the gauges are drawn, the page asked for the light answer, and it made no request for the whole list of the runs. Home is then
   * heard asking for the light answer by the same listener, and still never for the whole list: the listener is not deaf.
   */
  name: 'frame-reads',
  route: '/agents',
  expect: async (page) => {
    const heard: string[] = [];
    const hear = (request: { url: () => string }) => {
      const url = new URL(request.url());
      heard.push(decodeURIComponent(`${url.pathname}${url.search}`));
    };
    page.on('request', hear);
    try {
      await visit(page, '/agents');
      const open = await openAnswered(page);
      await railCounts(page, open, 'Agents');
      await expectTexts(
        (await gaugesOf(page)).locator('[data-at-work-sentence]'),
        [atWorkWords(atWork(open)).title],
        'Agents: the gauges say what is at work',
      );

      await visit(page, `/factories/${FACTORY}/workflows`);
      await railCounts(page, await openAnswered(page), "a factory's Workflows");

      if (!heard.includes(LIGHT)) throw new Refused(`the frame asked for ${LIGHT} — the page asked for ${[...new Set(heard)].join(', ')}`);
      if (heard.includes(WHOLE))
        throw new Refused(
          `no page that holds no reader of the whole list asks for ${WHOLE} — one did, ${heard.filter((p) => p === WHOLE).length} times`,
        );

      heard.length = 0;
      await visit(page, '/');
      if (!heard.includes(LIGHT))
        throw new Refused(`Home asks for ${LIGHT}, which the listener hears — it heard ${[...new Set(heard)].join(', ')}`);
      if (heard.includes(WHOLE)) throw new Refused(`Home asks no more for ${WHOLE}`);
    } finally {
      page.off('request', hear);
      await visit(page, '/agents');
    }
  },
} satisfies PageSpec;
