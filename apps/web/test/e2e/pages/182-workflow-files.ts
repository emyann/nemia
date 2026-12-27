import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { widthPast } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { store } from '../world.ts';

const { hiring } = FACTORIES;
const FILER = 'filer-e2e';

/** The address's search parameters, as the page holds them now. */
const searchOf = (page: Page) => new URL(page.url()).searchParams;

/** Waits for the address to carry `key` as `value`, or none for `null`. */
const addressHas = (page: Page, key: string, value: string | null) =>
  page
    .waitForURL((url) => url.searchParams.get(key) === value, { timeout: WAIT_MS })
    .catch(() => {
      throw new Refused(`the address carries ${key}=${value} — it is ${page.url()}`);
    });

export default {
  /**
   * A workflow's Files tab, the checkout's `dev`, read in FACTORIES' `hiring`, which hires an agent that declares an output into
   * `review`, whose own schema adds a field. About opens by default; Files is a tab of the address (`tab=files`), WORKFLOW.md open.
   * A step's file opens by its row in the folder's tree and by its node of the map, each in the address (`file=`), so Back reopens the
   * one before; the node whose file is open is pressed, a file that is no node's marks none. Source is the file as written. A step's
   * file in Read says what it signs off with: the agent's fields, then the step's, a rule between the two declarers. Narrow, the tree
   * is a picker, and the page does not scroll sideways. Nothing in the folder is written.
   */
  name: 'workflow-files',
  route: `/workflows/repo/${WORKFLOWS.good.name}?factory=${hiring.name}`,
  expect: async (page) => {
    const { good } = WORKFLOWS;
    const checkout = path.join(store!, 'checkout', 'workflows');
    const filerFile = path.join(checkout, 'agents', `${FILER}.md`);
    const filerSchema = path.join(checkout, 'agents', `${FILER}.schema.json`);
    fs.writeFileSync(
      filerFile,
      `---\ndescription: Use this when a review is to be filed.\noutput: ${FILER}.schema.json\n---\nYou file the review.\n`,
    );
    fs.writeFileSync(
      filerSchema,
      JSON.stringify({
        type: 'object',
        properties: { notes: { type: 'string', description: 'What was found.' } },
        required: ['notes'],
        additionalProperties: false,
      }),
    );
    const takeBack = checkoutIn(store!, [good.name], { [`${good.name}/review`]: FILER });
    const reviewPath = path.join(checkout, good.name, 'review.md');
    const before = fs.readFileSync(reviewPath, 'utf8');
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const dev = page.locator(`article[aria-label="Workflow ${good.name}"]`);
      const tabs = dev.getByRole('tablist');
      await expectVisible(tabs.getByRole('tab', { name: 'About', selected: true }), 'About opens by default');
      await expectCount(dev.locator('[data-file-tree]'), 0, 'with no tree on About');

      await tabs.getByRole('tab', { name: 'Files' }).click();
      await addressHas(page, 'tab', 'files');
      const tree = dev.locator('[data-file-tree]');
      await expectVisible(tree, 'Files shows the folder tree');
      await expectVisible(dev.getByText('Press a node to open its file.'), 'and the map caption');
      await expectVisible(dev.locator('section[aria-label="WORKFLOW.md"]'), 'WORKFLOW.md is open first');
      await expectCount(dev.locator('[data-graph-mark] [data-tile][aria-pressed="true"]'), 0, 'the map marks no node for WORKFLOW.md');
      const listed = [
        'WORKFLOW.md',
        'implement.md',
        'implementer.md',
        'review.md',
        'review.schema.json',
        `${FILER}.md`,
        `${FILER}.schema.json`,
      ];
      const names = tree.locator('[data-file-row] [data-file-name]');
      await expectCount(names, listed.length, 'the tree lists WORKFLOW.md, then each node with the files it uses');
      const titles = await names.evaluateAll((all) => all.map((one) => one.getAttribute('title')));
      if (titles.join() !== listed.join()) throw new Refused(`the tree lists ${listed.join()} in that order: it lists ${titles.join()}`);

      await tree.locator('[data-file-row="review.md"]').click();
      await addressHas(page, 'file', 'review.md');
      const reader = dev.locator('section[data-file-view][aria-label="review.md"]');
      await expectVisible(reader, 'pressing review.md opens its file');
      await expectVisible(dev.locator('[data-tile="review"][aria-pressed="true"]'), "the map's review node is pressed");

      const signs = reader.locator('[data-signs-off]');
      await expectTexts(
        signs.locator('[data-signs-row] [data-field]'),
        ['notes', 'again'],
        'Signs off with: the agent’s field, then the step’s',
      );
      await expectCount(signs.locator('[data-signs-row][data-ruled]'), 1, 'a rule stands between the two declarers');
      if ((await signs.locator('[data-signs-row]').nth(1).getAttribute('data-ruled')) === null)
        throw new Refused('the rule stands above the step’s first field, again — it does not');

      await reader.getByRole('button', { name: 'Source' }).click();
      const lines = await reader.locator('[data-source] [data-line]').allTextContents();
      if (lines.join('\n').trimEnd() !== before.trimEnd()) throw new Refused('Source of review.md is the file as written — it differs');

      await dev.locator('[data-tile="implement"]').click();
      await addressHas(page, 'file', 'implement.md');
      await expectVisible(
        dev.locator('section[data-file-view][aria-label="implement.md"]'),
        "pressing the map's implement node opens its file",
      );
      await page.goBack();
      await addressHas(page, 'file', 'review.md');
      await expectVisible(dev.locator('section[data-file-view][aria-label="review.md"]'), 'Back reopens review.md');

      await tree.locator(`[data-file-row="review.md>${FILER}.md"]`).click();
      await addressHas(page, 'agent', FILER);
      const agent = dev.locator(`section[data-file-view][aria-label="${FILER}.md"]`);
      await expectVisible(agent, "the agent's file opens");
      await expectCount(dev.locator('[data-graph-mark] [data-tile][aria-pressed="true"]'), 0, 'a file that is no node marks none');
      await agent.getByRole('button', { name: 'Source' }).click();
      const agentLines = await agent.locator('[data-source] [data-line]').allTextContents();
      if (agentLines.join('\n').trimEnd() !== fs.readFileSync(filerFile, 'utf8').trimEnd())
        throw new Refused("Source of the agent's file is the file as written — it differs");

      await page.setViewportSize({ width: 400, height: 900 });
      await idle(page);
      await expectVisible(dev.locator('[data-file-picker]'), 'narrow, the File picker shows');
      if (await tree.isVisible()) throw new Refused('narrow, the tree folds into the picker — it is still shown');
      const past = await widthPast(page);
      if (past > 0) throw new Refused(`the page never scrolls sideways — at 400 px it runs ${past} px past its window`);
      if (searchOf(page).get('tab') !== 'files') throw new Refused('the tab is still in the address');

      if (fs.readFileSync(reviewPath, 'utf8') !== before) throw new Refused('the folder is unchanged — review.md was written');
    } finally {
      takeBack();
      fs.rmSync(filerFile, { force: true });
      fs.rmSync(filerSchema, { force: true });
    }
  },
} satisfies PageSpec;
