import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { fed, photograph, readOn, themeOf, openedPart } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { SHAPED, writeShaped } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, store, taskJournalDropped } from '../world.ts';

/** The sheet, open on `step`'s file `file`. */
const sheetOn = (page: Page, step: string, file: string) => page.locator(`[data-viewer-sheet="${step}/${file}"]`) satisfies Locator;

/**
 * Refuses unless the address names `step`'s file `file` as the one viewed (`?view=`), by its path from the step's folder, never the
 * store's.
 */
function viewing(page: Page, step: string, file: string) {
  const view = new URL(page.url()).searchParams.get('view');
  if (view?.includes(store!))
    throw new Refused(`the address names a file by the server's path, ${view}: it names it from its step's folder`);
  if (view !== `${step}/${file}`) throw new Refused(`the address names ${step}/${file} as the file viewed — it says view=${view}`);
}

/** The name a change is called by, and the path of its after. */
const [FIRST, SECOND] = SHAPED.changes.map(({ stem }) => ({ name: stem, path: `${stem}-after.png` }));

/** Refuses unless the pair shown in `holder`'s frame is compared, its two pictures drawn: the next one, held hidden, is not it. */
async function comparedIn(holder: Locator, where: string) {
  const pair = holder.locator(':not([data-ahead]) > [data-pair-state="compared"]');
  await expectVisible(pair, `${where} compares the pair`);
  await expectCount(pair.locator('img'), 2, `${where} draws its before and its after`);
}

export default {
  /**
   * A step's files are looked at in one frame, in its panel, wide and at its gate: SHAPED's `build`, waiting at a gate, named two changes,
   * a picture and a note. Its files chip compares the first change; Open wide sets `?view=build/<name>`, the after's path from the step's
   * folder, and the sheet compares it at the window's width. The right arrow, with no press first, shows the next picture and the address
   * follows; the note chosen in the tree of its files is read in the file reader, the address with it; one Back closes the sheet and leaves
   * the page, no file in its address. And on the run's page the gate shows the same frame before its questions. SHAPED is written for the
   * visit and taken back.
   */
  name: 'viewer-sheet',
  route: '/runs',
  expect: async (page) => {
    const written = writeShaped(store!, { gated: true });
    const { id, step } = SHAPED;
    try {
      await page.goto(new URL(`/runs/${id}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const gate = page.locator('[data-gate-view] [data-view-files]').first();
      await comparedIn(gate, "the gate on the run's page");
      await settled(page);
      await photograph(page, path.join(OUT, `viewer-sheet-gate-${await themeOf(page)}.png`));

      const part = await openedPart(page, step);
      await readOn(part, 'files', async () => {});
      const gave = part.locator('[data-step-main]');
      await comparedIn(gave, `${step}'s files chip`);
      await expectVisible(gave.getByText('2 changes · 5 pictures · 1 text'), 'and counts what it named');
      const before = page.url();
      await settled(page);
      await photograph(page, path.join(OUT, `viewer-sheet-panel-${await themeOf(page)}.png`));
      await gave.getByRole('link', { name: 'Open wide', exact: true }).click();
      const wide = sheetOn(page, step, FIRST.path);
      await comparedIn(wide, 'the sheet');
      viewing(page, step, FIRST.path);
      await settled(page);
      await photograph(page, path.join(OUT, `viewer-sheet-wide-${await themeOf(page)}.png`));

      await page.keyboard.press('ArrowRight');
      const next = sheetOn(page, step, SECOND.path);
      await comparedIn(next, 'the right arrow shows the next change, which');
      await expectVisible(next.locator('[data-file-line]', { hasText: SECOND.name }), 'and says its name');
      viewing(page, step, SECOND.path);

      const note = next.locator('[data-file-tree] [data-file-row$=".md"]');
      const noted = (await note.getAttribute('data-file-row'))!;
      await note.click();
      const read = sheetOn(page, step, noted);
      await expectVisible(read.locator('[data-file-view] [data-markdown]'), `${noted}, chosen in the tree, is drawn in the reader`);
      viewing(page, step, noted);
      await settled(page);
      await photograph(page, path.join(OUT, `viewer-sheet-note-${await themeOf(page)}.png`));

      await page.goBack();
      await expectCount(page.locator('[data-viewer-sheet]'), 0, 'one Back closes the sheet');
      if (page.url() !== before) throw new Refused(`closed, the page is where it was, ${before} — it is ${page.url()}`);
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
