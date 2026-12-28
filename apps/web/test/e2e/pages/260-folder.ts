import { closeReceipt, openFold, openedPart, openReceipt } from '../board.ts';
import { expectCount, expectVisible, Refused, settled, WAIT_MS } from '../checks.ts';
import { FOLDER } from '../seed.ts';
import type { PageSpec } from '../visit.ts';

/** A word about git, which nothing on a folder run's page may say: it has no repository, no branch and nothing to merge. */
const GIT_WORD = /\b(branch|base|merge|merged|merging|diff|commit|committed|worktree|repository|repo|git)\b/i;

export default {
  /**
   * A run that worked in folders, with no repository: its facts say where its work is, copyable; the Decide section says what `wf decide`
   * says of such a run, and offers the one command it offers; every step says the mode it ran in, unmarked, since every step of a folder
   * team runs in dontAsk; each step says how many files its folder holds, and its link opens the sheet, whose tree lists each with its
   * size, served as text and never cached; and it says its place (`place: folder`). Nowhere on the page is there a word about git: the
   * run's brief, summaries and verdict say none either (`seedFolder`), so a word found there comes from the board.
   */
  name: 'folder',
  route: `/runs/${FOLDER.id}`,
  expect: async (page) => {
    const article = page.locator('article').first();

    const where = await openReceipt(page, 'where');
    const work = where.locator('[data-path]', { hasText: `/runs/${FOLDER.id}/work` }).first();
    await expectVisible(
      work,
      `the run's receipt of where it ran says where its work is (runs/${FOLDER.id}/work), where a repository run's say repo, base and branch`,
    );
    await expectCount(work.locator('button[data-copy]'), 1, 'and a button that copies the path');

    await closeReceipt(page);
    for (const step of FOLDER.steps) {
      const opened = await openFold(await openFold(await openedPart(page, step), 'detail'), 'spec');
      const mode = opened.locator('[data-fact="permission mode"] dd').first();
      await expectVisible(
        mode.getByText('dontAsk', { exact: true }),
        'a step of a folder team says the mode it ran in (dontAsk), the one mode that never asks',
      );
      await expectCount(
        mode.locator('[data-mark]'),
        0,
        'and it is marked neither default nor this try: the run filed the mode the workflow says',
      );
    }

    for (const step of FOLDER.steps) {
      const opened = await openedPart(page, step);
      await openFold(await openFold(opened, 'detail'), 'spec');
      const section = opened.locator('[data-part-detail]');
      await expectVisible(
        section.locator('[data-path]', { hasText: `/work/write` }),
        `${step}'s facts say the folder it worked in, where a git step's say its branch`,
      );
      await expectVisible(
        section.locator('[data-fact="place"] dd').getByText('folder', { exact: true }),
        `${step}'s facts say place: folder — the seed froze its former spelling, workspace: folder, which reads as the key`,
      );
      const files = section.locator('[aria-label="Files"]');
      await expectVisible(files.getByText(/2 files · \d+ B/), `${step}'s folder holds two files, and the page says so with their size`);
    }

    const noted = await openFold(await openedPart(page, FOLDER.steps[0]), 'detail');
    await noted.locator('[aria-label="Files"] [data-opens-view]').click();
    const tree = page.locator('[data-viewer-sheet] [data-file-tree]');
    const rowOf = (file: string) => tree.locator(`[data-file-row="${file}"]`);
    for (const file of [FOLDER.note, FOLDER.outline])
      await expectVisible(rowOf(file).locator('[data-file-word]', { hasText: /^\d+ B$/ }), `the sheet's tree lists ${file} with its size`);
    await rowOf(FOLDER.outline).click();
    await expectVisible(page.locator(`[data-viewer-sheet$="/${FOLDER.outline}"]`), `a press on ${FOLDER.outline} opens it`);
    await page.reload({ waitUntil: 'load' });
    const [served] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === 'GET' && decodeURIComponent(new URL(r.url()).pathname).endsWith(`/${FOLDER.note}`),
        {
          timeout: WAIT_MS,
        },
      ),
      rowOf(FOLDER.note).click(),
    ]);
    await expectVisible(
      page.locator('[data-viewer-sheet] [data-file-view] [data-markdown]', { hasText: FOLDER.line }),
      `a press on ${FOLDER.note} opens it in the viewer's sheet, drawn as markdown`,
    );
    const headers = served.headers();
    if (served.status() !== 200 || !headers['content-type']?.startsWith('text/plain') || headers['cache-control'] !== 'private, no-cache') {
      throw new Refused(
        `the api serves ${FOLDER.note} as text, asked again each time — it answered ${served.status()}, ${headers['content-type']}, cache-control ${headers['cache-control']}`,
      );
    }
    const body = await served.text();
    if (!body.includes(FOLDER.line))
      throw new Refused(`the api serves what ${FOLDER.note} holds — it answered ${JSON.stringify(body.slice(0, 120))}`);
    await page.goBack();
    await expectCount(page.locator('[data-viewer-sheet]'), 0, 'Back closes the sheet');
    const said = (await article.innerText()).replace(/\s+/g, ' ');
    const met = GIT_WORD.exec(said);
    if (met)
      throw new Refused(
        `a folder run's page says no word about git, and its seeded brief, summaries and verdict say none, so this one comes from the board — it says '${met[0]}': …${said.slice(Math.max(0, met.index - 60), met.index + 60)}…`,
      );
    await settled(page);
  },
} satisfies PageSpec;
