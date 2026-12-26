import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, settled } from '../checks.ts';
import { ROUTED, seedRouted } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * A routed run's page, the run written by the page and taken back (`seedRouted`): its condition drawn as one, its routes listed with the
   * one it took marked and the one it ends on said; the route it took labelled; the node
   * it passed by reading `skipped`; its workflow node, whose row says it sent and whose run the panel at rest links. Then the
   * condition's own page, which lists what each route starts, taken or skipped. Then its workflow, a folder of
   * yours written beside it: the condition and the workflow node drawn as such, its route edges labelled. It ends back on the Workflows
   * page, the run and the folder taken back, which the runner's own picture shows.
   */
  name: 'run-routed',
  route: '/workflows',
  expect: async (page) => {
    const back = seedRouted(store!);
    try {
      await page.goto(new URL(`/runs/${ROUTED.id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
      const node = (name: string) => graph.locator(`[data-step="${name}"]`);
      await expectCount(graph.locator('[data-step]'), 6, 'the routed run has a node per step, its condition and workflow node among them');
      await expectVisible(
        node(ROUTED.condition).and(page.locator('[data-kind="condition"]')),
        `${ROUTED.condition} is drawn as a condition`,
      );
      await expectVisible(
        graph.locator('[data-lane-word]', { hasText: ROUTED.taken }),
        `the graph labels the route ${ROUTED.condition} took, ${ROUTED.taken}`,
      );
      await expectVisible(
        node(ROUTED.skipped).and(page.locator('[data-state="skipped"]')),
        `${ROUTED.skipped} is drawn passed by: it reads skipped`,
      );
      await expectVisible(
        node(ROUTED.workflowNode).and(page.locator('[data-kind="workflow"]')),
        `${ROUTED.workflowNode} is drawn as a workflow node`,
      );
      await expectVisible(
        page.locator(`#step-${ROUTED.workflowNode} [data-step-row-fact="sent"]`),
        `${ROUTED.workflowNode}'s row says it sent`,
      );
      await expectVisible(
        page.locator(`[data-run-at-rest] [data-result-sent="${ROUTED.child}"] a[href="/runs/${ROUTED.child}"]`),
        `the panel at rest links the run ${ROUTED.workflowNode} started, ${ROUTED.child}`,
      );
      const result = page.locator('[data-run-line]');
      await expectCount(
        page.locator('[data-run-line][data-result-ended], [data-run-line][data-result-stands]'),
        0,
        'and never that the run ended before it gave',
      );
      await settled(page);
      await photograph(result, path.join(OUT, `run-routed-result-${await themeOf(page)}.png`));
      await photograph(graph, path.join(OUT, `run-routed-graph-${await themeOf(page)}.png`));
      await photograph(page, path.join(OUT, `run-routed-page-${await themeOf(page)}.png`), { fullPage: true });

      await page.goto(new URL(`/runs/${ROUTED.id}/steps/${ROUTED.condition}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const row = (step: string, stands: string) => page.locator(`[data-route-row="${step}"][data-result="${stands}"]`);
      await expectVisible(row(ROUTED.ran[1], 'taken'), `${ROUTED.condition}'s page opens on its route: it took ${ROUTED.ran[1]}`);
      await expectVisible(row(ROUTED.workflowNode, 'taken'), `and ${ROUTED.workflowNode}, which the same route starts`);
      await expectVisible(row(ROUTED.skipped, 'skipped'), `and passed ${ROUTED.skipped} by`);
      await expectVisible(row('', 'skipped'), 'and did not end the run');

      await page.goto(new URL(`/workflows/user/${ROUTED.folder}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const shape = page.locator('[data-graph-mark="workflow"]');
      await expectVisible(shape.locator('div[data-kind="condition"]'), `the workflow draws ${ROUTED.condition} as a condition`);
      await expectVisible(
        shape.locator(`[data-named="${ROUTED.workflowNode}"]`, { hasText: ROUTED.workflow }),
        `and ${ROUTED.workflowNode} as a workflow node naming ${ROUTED.workflow}`,
      );
      await expectCount(shape.locator('div[data-kind]'), 6, 'a node per step of the workflow');
      await expectVisible(page.locator('[data-lane-word]', { hasText: 'backend' }), 'a route line is labelled with its route');
      await settled(page);
      await photograph(page, path.join(OUT, `run-routed-workflow-${await themeOf(page)}.png`), { fullPage: true });
    } finally {
      back();
    }
    await page.goto(new URL('/workflows', page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
