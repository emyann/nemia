import fs from 'node:fs';
import path from 'node:path';
import { expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { WORKFLOWS, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, store, storeFactory } from '../world.ts';

/** The factory the page writes, on the checkout, so that the repository's `dev` is read in it. */
const FACTORY = 'editor-e2e';

/** The words the page adds to the step's note, and the file it writes: `mine`'s step, as the seed writes it. */
const ADDED = 'Say so when it is done.';

export default {
  /**
   * Editing a step's file on the board. The step's page loads no editor code; Edit opens the editor's chunk and the file as written. A
   * line added to the note of `mine`'s step, the check answers clean, Save turns on and writes the file on disk, which the page puts
   * back. The repository's own `dev` opens read only, with its reason and no Save.
   */
  name: 'step-edit',
  route: `/workflows/user/${WORKFLOWS.yours.name}/plan`,
  expect: async (page) => {
    const { yours, good } = WORKFLOWS;
    const file = path.join(store!, 'workflows', yours.name, 'plan.md');
    const was = fs.readFileSync(file, 'utf8');
    storeFactory(
      FACTORY,
      JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]), workflows: [yours.name, good.name] }, null, 2),
    );
    const chunks: string[] = [];
    page.on('request', (request) => {
      if (/MarkdownEditorView/.test(request.url())) chunks.push(request.url());
    });
    try {
      await page.goto(new URL(`/workflows/user/${yours.name}/plan`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      if (chunks.length) throw new Refused(`the step's page loads no editor code — it asked for ${chunks.join(', ')}`);
      await page.getByRole('link', { name: 'Edit', exact: true }).click();
      await page.waitForURL((url) => url.pathname.endsWith('/plan/edit'), { timeout: WAIT_MS });
      const editor = page.locator('.cm-content');
      await expectVisible(editor, 'Edit opens the file in the editor');
      if (!chunks.length) throw new Refused("Edit loads the editor's own chunk, and no request for it was seen");
      await expectVisible(page.locator('[data-edit-way]', { hasText: 'Yours' }), 'and says the workflow is yours');
      await editor.click();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(ADDED);
      const save = page.getByRole('button', { name: 'Save' });
      await expectVisible(page.locator('[data-check-word]', { hasText: 'Valid' }), "Nemia's check answers the text clean");
      await save.click();
      await expectVisible(page.locator('[data-check-word]', { hasText: 'Saved' }), 'Save writes it');
      if (!fs.readFileSync(file, 'utf8').includes(ADDED)) throw new Refused(`the file on disk holds what was typed — ${file} does not`);
      fs.writeFileSync(file, was);
      await page.goto(new URL(`/factories/${FACTORY}/workflows/repo/${good.name}/review/edit`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('[data-edit-way]', { hasText: 'repository' }), "the repository's step says why it is read only");
      if (!(await page.getByRole('button', { name: 'Save' }).isDisabled())) throw new Refused('a file of the repository offers no Save');
    } finally {
      fs.writeFileSync(file, was);
      dropStoredFactory(FACTORY);
    }
    await page.goto(new URL(`/workflows/user/${yours.name}/plan`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
