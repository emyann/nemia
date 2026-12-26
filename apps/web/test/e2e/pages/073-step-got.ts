import fs from 'node:fs';
import path from 'node:path';
import type { Locator } from 'playwright';
import { fed, readOn, openFold, photograph, themeOf, openedPart } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import { SHAPED, writeShaped } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, taskJournalDropped } from '../world.ts';

/** The sources Got draws a line for, in the one order it draws them, of those SHAPED's `build` was told by. */
const SOURCES = ['you', 'step', 'check', 'other-run'];

/** The line of `got` from `source`, opened to what it said. */
const opened = (got: Locator, source: string) =>
  openFold(got.locator(`li[data-got="${source}"]`), `got-${source}`) satisfies Promise<Locator>;

export default {
  /**
   * What a step got, a line a source: SHAPED's `build`, told under the headings the run writes, draws in its Got a line from you (what
   * was asked for), one from `plan` named by its packet, beside the packet the graph draws for the step opened, one from
   * `plan`'s check, and one from the run it was handed as context, with what that run was asked and how it was handed; each in that
   * order, and each opening to what it said. The run is written for the visit and taken back.
   */
  name: 'step-got',
  route: '/runs',
  expect: async (page) => {
    const written = writeShaped(store!);
    const { id, giver, step } = SHAPED;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await page.locator(`#step-${step} [data-step-open]`).click();
      const edge = page.locator(`section[aria-label="The run's steps as a graph"] [data-packet="${giver}"]`).first();
      await expectVisible(edge, `the graph draws the packet ${giver} hands ${step}, beside the step opened`);
      const part = await openedPart(page, step);
      await readOn(part, 'told', async () => {});
      const got = part.locator('[data-part-got]');
      await expectVisible(got, `${step}'s instructions open with what it got`);
      const drawn = await got.locator('li[data-got]').evaluateAll((all) => all.map((li) => li.getAttribute('data-got')));
      const seen = drawn.filter((source) => source !== null && SOURCES.includes(source));
      if (seen.join() !== SOURCES.join())
        throw new Refused(`Got draws a line from ${SOURCES.join(', ')}, in that order — it draws ${drawn.join(', ')}`);

      const you = await opened(got, 'you');
      await expectVisible(you.getByText(SHAPED.asked), 'the line from you says what was asked for');

      const chip = got.locator(`li[data-got="step"] [data-packet="${giver}"]`);
      await expectVisible(chip, `the line from ${giver} is named by its packet`);
      const handed = await opened(got, 'step');
      await expectVisible(handed.getByText(SHAPED.handed), `and opens to what ${giver} handed it`);
      await expectVisible(handed.getByRole('link', { name: `What ${giver} gave` }), `with a link to what ${giver} gave`);

      const check = await opened(got, 'check');
      await expectVisible(check.locator('[data-slot="disclosure-trigger"]', { hasText: `From the check of ${giver}` }), 'a check line');
      await expectVisible(check.getByText('The check passed', { exact: false }), "that opens to the check's verdict");

      const other = await opened(got, 'other-run');
      await expectVisible(
        other.locator('[data-slot="disclosure-trigger"]', { hasText: `From the run ${SHAPED.other.id}` }),
        'a line from the other run',
      );
      await expectVisible(other.getByText(`asked: ${SHAPED.other.asked}`, { exact: false }), 'saying what it was asked');
      await expectVisible(other.getByText('handed read', { exact: false }), 'and that it was handed as context');
      await settled(page);
      await photograph(got, path.join(OUT, `step-got-lines-${await themeOf(page)}.png`));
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
