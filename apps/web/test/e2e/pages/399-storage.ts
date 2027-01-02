import type { Page } from 'playwright';
import { litOf, storeLineOf, widthPast } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { mountedBeside } from '../world.ts';

/** The folder the page mounts outside the store, for its scan to find. */
const BESIDE = 'attic';

/** A scan started on the page, which is left for Files at once: coming back, its result is there, and the press for another. */
async function expectScanned(page: Page) {
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  await expectCount(page.getByRole('button', { name: 'Scan', exact: true }), 0, 'the press goes once the scan has started');
  await storeLineOf(page, 'Files').click();
  await page.waitForURL((url) => url.pathname === '/files');
  await storeLineOf(page, 'Storage').click();
  await page.waitForURL((url) => url.pathname === '/storage');
  await expectVisible(page.getByRole('button', { name: 'Scan again' }), 'the scan ended without the page, and its result is kept');
  await expectVisible(
    page.locator('[data-space-side="beside"]').getByRole('img', { name: new RegExp(BESIDE) }),
    'the folder beside the store is a block of its map',
  );
}

export default {
  /**
   * Storage, a line of the sidebar between Files and Stats: pressed, it opens /storage, lit alone, over the real api. Nothing sweeps the
   * disk here, so the page says it is not measured and draws no figure. A scan of what is beside the store is
   * started, left and come back to, and with its result the page does not scroll sideways at 360 pixels. What each state looks like is
   * its stories' (`Pages/StoragePage`).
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
    const putBack = mountedBeside(FACTORIES.bare, BESIDE);
    try {
      await expectScanned(page);
    } finally {
      putBack();
    }
    const size = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 800 });
    await idle(page);
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`the page does not scroll sideways at 360 pixels: it runs ${past} past`);
    if (size) await page.setViewportSize(size);
  },
} satisfies PageSpec;
