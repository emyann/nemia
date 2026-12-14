import fs from 'node:fs';
import path from 'node:path';
import { expectFileKeys, expectRendered, expectSource, filesIn, servedMeanings, sidebarPlaceLitOf, sidebarPlaceOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { store } from '../world.ts';

export default {
  /**
   * A step's page, from its block on the Workflows page, its tabs in a row with the counts, and on its File tab: what it is told,
   * rendered, then every key a step may set — set or not — with its value as the loader reads it and what it means, and Source: the
   * file as written. It writes nothing: the checkout's folder is as it was.
   * The checkout's step is read in FACTORIES' `hiring`, the factory on the checkout, made to offer `dev` and taken back after.
   */
  name: 'workflow-step',
  route: '/workflows',
  expect: async (page) => {
    const takeBack = checkoutIn(store!, [WORKFLOWS.good.name]);
    try {
      const at = `/factories/${FACTORIES.hiring.name}/workflows/repo/${WORKFLOWS.good.name}/review?tab=file`;
      await page.goto(new URL(at, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(sidebarPlaceLitOf(page).and(sidebarPlaceOf(page, 'Workflows')), "the sidebar lights Workflows on a step's page");
      const { good } = WORKFLOWS;
      const folder = path.join(store!, 'checkout', 'workflows', good.name);
      const before = filesIn(folder);
      await expectVisible(page.locator('h1', { hasText: /^review$/ }), 'the page names the step');
      await expectVisible(
        page.locator('nav[aria-label="Where you are"]').getByText(good.name, { exact: true }),
        `and the workflow it is a step of (${good.name}), in its trail`,
      );
      for (const tab of ['Overview', 'Agent', 'Skills', 'MCP', 'Tools', 'File'])
        await expectVisible(
          page.getByRole('tab', { name: new RegExp(`^${tab}`) }),
          `the tab row has ${tab}, and the File tab is the one open`,
        );
      await expectVisible(page.getByText("the factory's", { exact: true }), "marked as the factory's, read on its repository");
      await expectCount(page.getByText('this repository', { exact: true }), 0, "and not as this repository's");

      const file = page.locator('section[data-file-view]');
      const body = file.locator('[data-markdown]').first();
      await expectRendered(body, good.review, 3);
      await expectFileKeys(
        file,
        good.review.keys,
        await servedMeanings(page, `/api/namespaces/${FACTORIES.hiring.name}/workflows/${good.name}/steps/review?origin=repo`),
      );
      await expectSource(file, body, path.join(folder, 'review.md'), fs.readFileSync(path.join(folder, 'review.md'), 'utf8'));
      if (JSON.stringify(filesIn(folder)) !== JSON.stringify(before))
        throw new Refused(`a step's page writes nothing — ${folder} changed while it was open`);
    } finally {
      takeBack();
    }
  },
} satisfies PageSpec;
