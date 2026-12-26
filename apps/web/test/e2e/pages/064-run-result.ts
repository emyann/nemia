import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { fed, openedPart, photograph, readCloseout, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, settled } from '../checks.ts';
import { heldRead } from '../held.ts';
import { DIAMOND, SHAPED, writeShaped } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, taskJournalDropped } from '../world.ts';

/** The step of DIAMOND's running run at work. */
const AT_WORK = 'implement';

/** Presses Read the thing of what the step `made` made, its read held: the press says it waits; once read, one reader opens, and closes. */
async function opensWhatWasMade(page: Page, made: string) {
  const letGo = await heldRead(page, `/api/runs/${SHAPED.id}/steps/${made}`);
  const press = page.locator(`[data-read-made="${made}"]`);
  await press.click();
  await expectVisible(press.locator('[data-pending]'), 'while its step is read the press says so');
  letGo();
  const reader = page.locator(`[data-closeout-reader="${made}"]`);
  await expectVisible(reader, `Read the thing opens what ${made} made once its step is read`);
  await page.keyboard.press('Escape');
  await expectCount(reader, 0, 'and Escape closes it');
}

export default {
  /**
   * The run's result, under its title: DIAMOND's running run has given nothing yet, and its result says it is at work, naming the step
   * at work as a link to its part. DIAMOND's run called off before anything of it was filed says it was called off, never what is to
   * come. SHAPED, whose final step `build` has given, draws that step's fields as their widgets — its link, its
   * commit, its table and its list — and its files, under its name linked to its part, and says nothing of where it stands; SHAPED is
   * written for the visit and taken back.
   */
  name: 'run-result',
  route: `/runs/${DIAMOND.running.id}`,
  expect: async (page) => {
    const stands = page.locator('[data-run-line][data-result-stands="working"]');
    await expectVisible(stands, 'a running run says its result is still at work');
    await expectVisible(
      stands.locator(`a[data-result-step="${AT_WORK}"][href$="#step-${AT_WORK}"]`),
      `naming ${AT_WORK}, at work, as a link to its part`,
    );
    await settled(page);
    await photograph(page.locator('[data-run-line]'), path.join(OUT, `run-result-working-${await themeOf(page)}.png`));

    await page.goto(new URL(`/runs/${DIAMOND.cancelled.id}`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    const off = page.locator('[data-run-line][data-result-ended="calledOff"]');
    await expectVisible(off.getByText('cancelled'), 'a run called off before its final steps gave says it was called off');
    await expectCount(page.locator('[data-run-line][data-result-stands]'), 0, 'and never that they are still to come');
    await settled(page);
    await photograph(page.locator('[data-run-line]'), path.join(OUT, `run-result-called-off-${await themeOf(page)}.png`));

    const written = writeShaped(store!);
    const { id, step } = SHAPED;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const result = page.locator('[data-run-line]');
      await opensWhatWasMade(page, SHAPED.giver);
      const part = await openedPart(page, step);
      const gave = part.locator('[data-part-gave="L"]');
      await expectVisible(gave, `the step's part draws what ${step} gave`);
      await expectCount(page.locator('[data-run-line][data-result-stands]'), 0, 'and says nothing of where the run stands: it has given');
      await expectVisible(part.getByText(SHAPED.summary).first(), 'what it said, in a line');
      await readCloseout(gave, 'pr', (read) =>
        expectVisible(read.locator(`[data-field="pr"][data-widget="link"] a[href="${SHAPED.pr}"]`), 'its link, a link'),
      );
      await readCloseout(gave, 'head', (read) =>
        expectVisible(read.locator('[data-field="head"][data-widget="commit"]').getByText(SHAPED.head), 'its commit'),
      );
      await readCloseout(gave, 'findings', (read) =>
        expectCount(
          read.locator('[data-field="findings"][data-widget="items"] [data-item]'),
          SHAPED.findings.length,
          'its findings, a row each',
        ),
      );
      await readCloseout(gave, 'touched', (read) =>
        expectCount(read.locator('[data-field="touched"][data-widget="list"] li'), SHAPED.touched.length, 'its list'),
      );
      await settled(page);
      await photograph(result, path.join(OUT, `run-result-gave-${await themeOf(page)}.png`));
    } finally {
      await page.goto(new URL('/runs', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(SHAPED.id);
      fed(id, 'removed');
    }
  },
} satisfies PageSpec;
