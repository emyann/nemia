import { cancelledAt, openReceipt } from '../board.ts';
import { expectVisible, settled } from '../checks.ts';
import { DIAMOND } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

export default {
  /** A run that waits on a run that was called off: its page says what `wf decide` says of it, and offers nothing else. */
  name: 'waits',
  route: `/runs/${DIAMOND.orphan.id}`,
  expect: async (page) => {
    const { cancelled, orphan } = DIAMOND;
    const banner = page.locator('section[aria-label="Waiting on runs"][data-on-you="true"]');
    await expectVisible(
      banner.getByText(DIAMOND.words.orphan, { exact: true }),
      `the page says what wf get runs says of ${orphan.id}: ${DIAMOND.words.orphan}`,
    );
    const fixes = banner.locator('[data-wait-fixes]');
    await expectVisible(fixes.locator('[data-blocked-message]', { hasText: cancelledAt() }), 'and why it never succeeds');
    await expectVisible(fixes.locator('[data-fix-press]').first(), 'with a fix to press');
    await expectVisible(banner.locator(`a[href="/runs/${cancelled.id}"]`), `${cancelled.id} is linked to its page`);
    await expectVisible(
      (await openReceipt(page, 'where')).locator('[data-fact="started"] dd', {
        hasText: /^not yet$/,
      }),
      `${orphan.id} has not started, whatever time has passed since it was created: nothing of it is filed`,
    );
    const graph = page.locator(`section[aria-label="The run's steps as a graph"]`);
    await expectVisible(graph.locator('[data-step="implement"]'), 'its root is drawn on the graph, still to come');
    await settled(page);
  },
} satisfies PageSpec;
