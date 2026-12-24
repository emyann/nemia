import fs from 'node:fs';
import path from 'node:path';
import { expectVisible, idle, Refused } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, dropStoredProposals, numberedDefinitions, store, storeFactory } from '../world.ts';

/** The factory the page files, made from a template, its workflow in its own tree. */
const FACTORY = 'editor-tree';
const TEMPLATE = { source: '/drafts/team', version: '0.1.0', params: {} };
/** The workflow only its tree has, its one step, and the words the page adds to the step's note. */
const OWN = { name: 'tree-flow', step: 'plan' };
const ADDED = 'Say so when it is done.';

export default {
  /**
   * Editing a step of a factory's own workflow on the board. On a factory whose tree holds its own workflow, Edit on the step's page
   * opens its file; a line added to its note, the check answers clean, Save writes the file on disk and links the proposal the api filed
   * and applied. The page puts back the file, the proposals and the factory.
   */
  name: 'step-edit-factory',
  route: '/agents',
  expect: async (page) => {
    const folder = path.join(store!, 'factories', FACTORY);
    const tree = path.join(folder, 'tree');
    const file = path.join(tree, 'workflows', OWN.name, `${OWN.step}.md`);
    const put = (to: string, text: string) => {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, text);
    };
    put(path.join(tree, 'factory.json'), `${JSON.stringify({ workflows: [OWN.name], hires: {} }, null, 2)}\n`);
    put(path.join(tree, 'workflows', OWN.name, 'WORKFLOW.md'), '---\ndescription: A workflow only this factory has.\n---\n');
    put(file, '---\nkind: step\nharness: claude\nmodel: sonnet\nplace: git\n---\nPlan the change.\n');
    storeFactory(FACTORY, `${JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), template: TEMPLATE }, null, 2)}\n`);
    numberedDefinitions();
    try {
      await page.goto(new URL(`/factories/${FACTORY}/workflows/factory/${OWN.name}/${OWN.step}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await page.getByRole('link', { name: 'Edit', exact: true }).click();
      const editor = page.locator('.cm-content');
      await expectVisible(editor, "the factory's own step opens in the editor");
      await expectVisible(page.locator('[data-edit-way]', { hasText: 'approved proposal' }), 'and says Save files an approved proposal');
      await editor.click();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(ADDED);
      await expectVisible(page.locator('[data-check-word]', { hasText: 'Valid' }), "Nemia's check answers the text clean");
      await page.getByRole('button', { name: 'Save' }).click();
      await expectVisible(page.locator('[data-check-word]', { hasText: 'Saved' }), 'Save writes it');
      if (!fs.readFileSync(file, 'utf8').includes(ADDED)) throw new Refused(`the file on disk holds what was typed — ${file} does not`);
      const link = page.locator('[data-saved-as] a');
      await expectVisible(link, 'and links the proposal the api filed');
      if (!(await link.getAttribute('href'))?.includes(`/factories/${FACTORY}/proposals/`))
        throw new Refused("the link leads to the factory's proposal");
      await page.goto(new URL('/agents', page.url()).href, { waitUntil: 'load' });
      await idle(page);
    } finally {
      dropStoredProposals(FACTORY);
      dropStoredFactory(FACTORY);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
