import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { expectVisible, idle, Refused } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, dropStoredProposals, numberedDefinitions, store, storeFactory } from '../world.ts';

/** The factory the page files, made from no template, and the workflow of yours it attaches, whose one step reads the setting. */
const FACTORY = 'settings-e2e';
const FLOW = { name: 'settings-flow', step: 'plan' };
/** The setting, its default, and the value the page gives it. */
const SETTING = { name: 'memory', default: '2G', to: '3G' };

/** The settings the factory holds, read from the api. */
async function held(page: Page) {
  const answer = await page.request.get(new URL(`/api/factories/${FACTORY}`, page.url()).href);
  const { spec } = (await answer.json()) as { spec: { settings?: Record<string, unknown> } };
  return spec.settings ?? {};
}

export default {
  /**
   * A factory's setting changed from a step that reads it. The step's page lists the setting at its default; opened, it says who reads it
   * and takes a value; the old and the new stand over Save, Save writes it, and the api reads the new value back. The step's edit page
   * then shows it folded over the editor. The page takes back the proposal, the factory and the workflow.
   */
  name: 'step-settings',
  route: '/agents',
  expect: async (page) => {
    const flow = path.join(store!, 'workflows', FLOW.name);
    const open = async (rest = '') => {
      await page.goto(new URL(`/factories/${FACTORY}/workflows/user/${FLOW.name}/${FLOW.step}${rest}`, page.url()).href, {
        waitUntil: 'load',
      });
      await idle(page);
    };
    fs.mkdirSync(flow, { recursive: true });
    fs.writeFileSync(
      path.join(flow, 'WORKFLOW.md'),
      `---\ndescription: A workflow with a setting.\nsettings: { ${SETTING.name}: { type: string, description: The memory a step asks., default: ${SETTING.default} } }\n---\n`,
    );
    fs.writeFileSync(
      path.join(flow, `${FLOW.step}.md`),
      `---\nkind: step\nharness: claude\nmodel: sonnet\nplace: git\nmemoryRequest: "\${{ settings.${SETTING.name} }}"\n---\nPlan the change.\n`,
    );
    storeFactory(FACTORY, `${JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), workflows: [FLOW.name] }, null, 2)}\n`);
    numberedDefinitions();
    try {
      await open();
      const row = page.locator(`[data-setting="${SETTING.name}"]`);
      await expectVisible(
        row.locator('[data-setting-value]', { hasText: SETTING.default }),
        'the step lists the setting it reads, at its default',
      );
      await row.getByRole('button').first().click();
      await expectVisible(row.locator('[data-setting-readers]', { hasText: `${FLOW.name}/${FLOW.step}` }), 'opened, it says who reads it');
      await row.getByRole('textbox').fill(SETTING.to);
      await expectVisible(row.locator('[data-setting-change]', { hasText: SETTING.default }), 'the old value stands beside the new one');
      if (Object.keys(await held(page)).length > 0) throw new Refused('nothing is written before Save');
      await row.getByRole('button', { name: 'Save' }).click();
      await expectVisible(row.locator('[data-setting-outcome="saved"] a'), 'Save says so, and links the proposal it was filed as');
      const now = await held(page);
      if (now[SETTING.name] !== SETTING.to) throw new Refused(`the api reads the new value back — it reads ${JSON.stringify(now)}`);
      await open('/edit');
      await page.getByRole('button', { name: /^Settings/ }).click();
      await expectVisible(
        row.locator('[data-setting-value]', { hasText: SETTING.to }),
        'the edit page shows the new value over the editor',
      );
      await page.goto(new URL('/agents', page.url()).href, { waitUntil: 'load' });
      await idle(page);
    } finally {
      dropStoredProposals(FACTORY);
      dropStoredFactory(FACTORY);
      fs.rmSync(flow, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
