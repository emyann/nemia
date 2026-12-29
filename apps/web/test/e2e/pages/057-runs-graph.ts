import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { DIAMOND } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

/** The factory whose runs the seeded diamond is among. */
const ROUTE = '/factories/default/runs';

export default {
  /**
   * The runs in flight as a graph, picked beside the tabs: every open run the api lists is on it, and the finished run the diamond's bottom
   * waited for, which the list has not. It is still the graph after a reload, a press on a run picks it, the action
   * under it opens its page, and the runs of every factory have no such choice.
   */
  name: 'runs-graph',
  route: ROUTE,
  expect: async (page) => {
    const run = (id: string) => page.locator(`[data-graph-run="${id}"]`);
    const views = page.getByRole('radiogroup', { name: 'View' });
    await views.getByRole('radio', { name: 'Graph' }).click();
    await expectVisible(run(DIAMOND.bottom.id), 'the graph draws the run at the foot of the diamond');
    const answered = await page.request.get(
      new URL('/api/namespaces/default/runs?fieldSelector=status.state!%3Dfinished', page.url()).href,
    );
    const { items } = (await answered.json()) as { items: { metadata: { name: string } }[] };
    if (items.length === 0) throw new Refused('the api lists the open runs of the default factory: it lists none');
    for (const { metadata } of items) await expectCount(run(metadata.name), 1, `${metadata.name} is open, and on the graph`);
    await expectVisible(run(DIAMOND.landed.id), `${DIAMOND.landed.id} is over, and on the graph since ${DIAMOND.bottom.id} waited for it`);
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    await expectVisible(run(DIAMOND.bottom.id), 'the graph is still the view after a reload');
    await run(DIAMOND.landed.id).click();
    await expectVisible(page.locator(`[data-graph-run="${DIAMOND.landed.id}"][aria-pressed="true"]`), 'the run pressed is picked');
    await page.locator('[data-graph-action]').getByRole('link', { name: 'Open the run' }).click();
    await page.waitForURL((url) => url.pathname.endsWith(DIAMOND.landed.id));
    await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('[data-runs-page="loaded"]'), "every factory's runs are listed");
    await expectCount(views, 0, 'with no choice of a view');
  },
} satisfies PageSpec;
