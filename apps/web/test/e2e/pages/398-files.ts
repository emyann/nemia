import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import type { ProductList } from 'objects';
import { fed, litOf, photograph, runPath, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { SHAPED, writeShaped } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredRun, OUT, statusPass, storedRuns, store, taskJournalDropped } from '../world.ts';

/** What the api answers of `route` to `method`, refusing an answer that is not 200. */
async function asked(page: Page, method: 'GET' | 'DELETE', route: string) {
  const answered = await page.request.fetch(new URL(route, page.url()).href, { method, ...(method === 'DELETE' ? { data: {} } : {}) });
  if (answered.status() !== 200)
    throw new Refused(`${method} ${route} is answered — it answered ${answered.status()}: ${await answered.text()}`);
  return (await answered.json()) as unknown;
}

/** Opens `route` on the board the page is on, and waits for its reads. */
async function open(page: Page, route: string) {
  await page.goto(new URL(route, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** The row of the file `name` on the Files page. */
const rowOf = (page: Page, name: string) => page.locator('[data-files-page] li[data-file]').filter({ hasText: name });

export default {
  /**
   * The files of every run, over the api's own rows: SHAPED's `build` left a note, listed once the step's files are read, since nothing
   * sweeps here. The page shows it by its run and opens it in the viewer's sheet, its text read at its own address. The run is then deleted
   * with its files kept, as `nemia delete runs/<id> --products keep` leaves them: Origin's Deleted runs still finds the note, which opens
   * as before, and Remove, asked twice, takes it off the list and out of the store; a picture
   * removed from the sheet leaves the focus on the list. SHAPED is written for the visit, and it and every
   * file it left are taken back.
   */
  name: 'files',
  route: '/files',
  expect: async (page) => {
    const theme = await themeOf(page);
    const { id, step, named } = SHAPED;
    const note = path.join(store!, 'runs', id, 'artifacts', step, named.markdown);
    const written = writeShaped(store!);
    const ofRun = `/files?run=${id}`;
    const opens = async (where: string) => {
      await rowOf(page, named.markdown).getByRole('link', { name: named.markdown, exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'File', exact: true });
      await expectVisible(sheet.getByRole('heading', { name: 'Notes', exact: true }), `${where}: the note opens, its text drawn`);
      await settled(page);
      return sheet;
    };
    try {
      statusPass();
      await asked(page, 'GET', `/api/runs/${id}/steps/${step}?include=files`);
      await open(page, ofRun);
      await expectVisible(litOf(page).filter({ hasText: 'Files' }), 'the sidebar lights Files');
      await expectVisible(rowOf(page, named.markdown).getByRole('link', { name: id }), 'a row links to the run its file came from');
      await photograph(page, path.join(OUT, `files-${theme}.png`), { fullPage: true });
      await opens('its run there');
      await photograph(page, path.join(OUT, `files-open-${theme}.png`));

      await asked(page, 'DELETE', `${await runPath(page, id)}?whole=true&products=keep`);
      await open(page, ofRun);
      await page.getByRole('button', { name: /Origin/ }).click();
      await page.getByRole('option', { name: 'Deleted runs', exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get('owner') === 'removed');
      await idle(page);
      const row = rowOf(page, named.markdown);
      await expectVisible(row, 'Deleted runs lists the note of the run deleted');
      await expectCount(row.getByRole('link', { name: id }), 0, 'and its run is no link');
      await settled(page);
      await photograph(page, path.join(OUT, `files-deleted-run-${theme}.png`), { fullPage: true });
      const sheet = await opens('its run deleted');
      await page.keyboard.press('Escape');
      await expectCount(sheet, 0, 'Escape closes it');

      await row.getByRole('button', { name: `Remove ${named.markdown}` }).click();
      const question = page.getByRole('dialog', { name: `Remove ${named.markdown}?` });
      await expectVisible(question, 'Remove asks first');
      if (!fs.existsSync(note)) throw new Refused('the first press removes nothing');
      await question.getByRole('button', { name: 'Remove', exact: true }).click();
      await expectCount(row, 0, 'removed, the note leaves the list');
      if (fs.existsSync(note)) throw new Refused(`and the store — ${note} is still there`);
      await expectVisible(rowOf(page, named.picture), 'the others stay');

      const shot = rowOf(page, named.picture);
      await shot.getByRole('link', { name: named.picture, exact: true }).click();
      await sheet.getByRole('button', { name: `Remove ${named.picture}` }).click();
      await page
        .getByRole('dialog', { name: `Remove ${named.picture}?` })
        .getByRole('button', { name: 'Remove', exact: true })
        .click();
      await expectCount(sheet, 0, 'removed from the sheet, it closes');
      await expectCount(shot, 0, 'and its row goes');
      await expectVisible(page.locator('[data-files-list]:focus, [data-files-list] :focus'), 'the focus on the list');
    } finally {
      await open(page, '/runs');
      if (!storedRuns().includes(id)) {
        const left = (await asked(page, 'GET', `/api/products?limit=500&fieldSelector=spec.run=${id}`)) as ProductList;
        for (const { metadata } of left.items)
          await asked(page, 'DELETE', `/api/namespaces/${metadata.namespace}/products/${encodeURIComponent(metadata.name)}`);
      }
      for (const file of written.files) fs.rmSync(file, { recursive: true, force: true });
      for (const task of written.tasks) taskJournalDropped(store!, task);
      dropStoredRun(id);
      fed(id, 'removed');
    }
  },
} satisfies PageSpec;
