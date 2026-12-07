import type { Page } from 'playwright';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { DIAMOND, FAKE } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, storedRecord, storeRecord } from '../world.ts';

/** The run this page plants, started after FAKE and not begun. */
const CHILD = { id: 'waits-on-a-run-that-asks-e2e57', title: 'Waits on a run that asks' };

/** A section of the Runs page, by its name. */
const section = (page: Page, name: 'waiting' | 'in-flight') => page.locator(`section[data-section="${name}"]`);

/** What the count chip of a section says: the count the api answered. */
const countOf = async (page: Page, name: 'waiting' | 'in-flight') =>
  Number(await section(page, name).locator('[data-count-chip]').getAttribute('data-count-chip'));

export default {
  /**
   * A run that waits on a run that itself waits on a person does not wait on you: the person acts on the run it waits on, once. FAKE
   * failed, and two of its steps ask a person (one signed off blocked, one whose check refused): its card is under Waiting on you. The page
   * plants CHILD, started `--after` FAKE and not begun, from the record of DIAMOND's orphan. CHILD gets no card under Waiting on you, the
   * count there does not move, and CHILD is a row in flight that names FAKE. CHILD is taken back after.
   */
  name: 'runs-after-waiting',
  route: '/runs',
  expect: async (page) => {
    const waiting = section(page, 'waiting');
    const flight = section(page, 'in-flight');
    await expectVisible(waiting.locator(`article[data-run="${FAKE.id}"]`), `${FAKE.id} waits on you: a card under Waiting on you`);
    const before = await countOf(page, 'waiting');
    const orphan = storedRecord(DIAMOND.orphan.id);
    try {
      storeRecord(CHILD.id, JSON.stringify({ ...orphan, id: CHILD.id, brief: CHILD.title, after: [FAKE.id] }, null, 2));
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const row = flight.locator(`tr[data-run="${CHILD.id}"]`);
      await expectVisible(row, `${CHILD.id} waits on ${FAKE.id}, which asks its own person: a row in flight`);
      await expectVisible(row.locator(`a[href*="${FAKE.id}"]`), `and the row names ${FAKE.id}, linked to its page`);
      await expectCount(waiting.locator(`article[data-run="${CHILD.id}"]`), 0, `${CHILD.id} has no card under Waiting on you`);
      await expectVisible(waiting.locator(`article[data-run="${FAKE.id}"]`), `${FAKE.id} still waits on you, once`);
      const after = await countOf(page, 'waiting');
      if (after !== before)
        throw new Refused(`the Waiting on you count does not move for ${CHILD.id}: it says ${after}, and said ${before} before it`);
    } finally {
      dropStoredRun(CHILD.id);
    }
  },
} satisfies PageSpec;
