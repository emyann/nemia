import fs from 'node:fs';
import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { AGENTS } from '../seed.ts';
import type { Page } from 'playwright';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

const IMPORTED = 'importee';

/** The workflow Nemia ships, and the other kinds of builtin the Library lists beside it, which a store with no factory holds. */
const BUILT_IN_WORKFLOW = 'stats-review';
const BUILT_IN = [`Workflow.${BUILT_IN_WORKFLOW}`, 'Agent.argus', 'Skill.grilling', 'McpServer.github', 'Place.git'];

/**
 * The agents the harness keeps for its user, offered to import: a file the page plants where the api's harness keeps them (its config
 * folder, `CLAUDE_CONFIG_DIR` in `apiEnvOf`), listed by the api's own read. Its Import copies it through the api into the user library,
 * the Library then lists it as the user library's, and the row says it is held; the page takes back the file, the copy and its record.
 */
async function imports(page: Page) {
  const dir = path.join(store!, 'claude', 'agents');
  const file = path.join(dir, `${IMPORTED}.md`);
  const copied = [path.join(store!, 'workflows', 'agents', `${IMPORTED}.md`), path.join(store!, 'agent-sources', `${IMPORTED}.json`)];
  const planted = !fs.existsSync(dir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, `---\nname: ${IMPORTED}\ndescription: Imports things.\n---\nImport them.\n`);
  try {
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    const row = page.locator(`[data-harness-import] [data-harness-agent="${IMPORTED}"]`);
    await expectVisible(row, `${IMPORTED} offered to import`);
    await row.locator('[data-harness-import-press]').click();
    await expectVisible(row.locator('[data-harness-held]'), 'imported, it is in the library');
    await expectVisible(
      page.locator(`[data-block-source="user"][data-library-item="Agent.${IMPORTED}"]`),
      `${IMPORTED} listed as the user library's`,
    );
    await photograph(page.locator('[data-harness-import]'), path.join(OUT, `library-import-${await themeOf(page)}.png`));
  } finally {
    for (const one of [...copied, planted ? dir : file]) fs.rmSync(one, { recursive: true, force: true });
  }
}

export default {
  /**
   * The store's library, lit in the rail: every kind in one list, the Places filter leaving the git place alone, the seeded agent and
   * skill as the user library's. And the agents the harness keeps for its user are offered to import (`imports`).
   */
  name: 'library',
  route: '/library',
  expect: async (page) => {
    const { seeded, made } = AGENTS;
    await expectVisible(page.locator('[data-blocks-page]'), 'the Library page');
    await expectVisible(
      page.locator(`[data-block-source="user"][data-library-item="Agent.${seeded.name}"]`),
      `${seeded.name} listed as the user library's`,
    );
    await expectVisible(
      page.locator(`[data-block-source="user"][data-library-item="Skill.${made.skill.id}"]`),
      `${made.skill.id} listed as the user library's`,
    );
    const built = (item: string) => page.locator(`[data-block-source="builtin"][data-library-item="${item}"]`);
    for (const item of BUILT_IN) await expectVisible(built(item), `${item} listed as built in`);
    await page.getByRole('radio', { name: 'Places' }).click();
    await page.waitForURL((url) => url.searchParams.get('kind') === 'place');
    await expectCount(page.locator('[data-library-item], [data-block]'), 1, 'the Places filter leaves the git place alone');
    await expectVisible(built('Place.git'), 'the git place under the Places filter');
    await page.getByRole('radiogroup', { name: 'Kind' }).getByRole('radio', { name: 'All' }).click();
    await page.waitForURL((url) => !url.searchParams.has('kind'));
    await built(`Workflow.${BUILT_IN_WORKFLOW}`).locator('a').first().click();
    await page.waitForURL((url) => url.pathname === `/workflows/builtin/${BUILT_IN_WORKFLOW}`);
    await idle(page);
    await expectVisible(
      page.locator(`article[aria-label="Workflow ${BUILT_IN_WORKFLOW}"]`),
      'a builtin workflow opens read only, with its steps',
    );
    await page.goBack({ waitUntil: 'load' });
    await idle(page);
    await built('Agent.argus').locator('a').first().click();
    await page.waitForURL((url) => url.pathname === '/agents/builtin/argus');
    await idle(page);
    await expectVisible(page.locator('article [data-agent-role]'), 'a builtin agent opens read only, with its definition');
    await page.goBack({ waitUntil: 'load' });
    await idle(page);
    await page.goto(new URL('/workflows/builtin/no-such-workflow', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('[data-not-listed]'), 'a builtin name Nemia does not come with says it is not listed');
    await page.goBack({ waitUntil: 'load' });
    await idle(page);
    await photograph(page, path.join(OUT, `library-page-${await themeOf(page)}.png`), { fullPage: true });
    await imports(page);
  },
} satisfies PageSpec;
