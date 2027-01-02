import { litOf, storeLineOf, widthPast } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import type { PageSpec } from '../visit.ts';

export default {
  /**
   * Storage, a line of the sidebar between Files and Stats: pressed, it opens /storage, lit alone, over the real api. Nothing sweeps the
   * disk here, so the page says it is not measured and draws no figure, and at 360 pixels it does not scroll sideways. What a reading
   * looks like is its stories' (`Pages/StoragePage`).
   */
  name: 'storage',
  route: '/files',
  expect: async (page) => {
    await storeLineOf(page, 'Storage').click();
    await page.waitForURL((url) => url.pathname === '/storage');
    await expectVisible(storeLineOf(page, 'Storage').and(litOf(page)), 'the sidebar lights Storage on its page');
    await expectCount(litOf(page), 1, 'and no other line');
    await expectVisible(page.getByText('Not measured yet.', { exact: true }), 'the page says nothing was measured');
    await expectCount(page.locator('[data-storage-figure]'), 0, 'and draws no figure');
    const size = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 800 });
    await idle(page);
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`the page does not scroll sideways at 360 pixels: it runs ${past} past`);
    if (size) await page.setViewportSize(size);
  },
} satisfies PageSpec;
