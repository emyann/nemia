import fs from 'node:fs';
import path from 'node:path';
import { expectVisible, idle, Refused, WAIT_MS, watch } from '../checks.ts';
import { WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { store } from '../world.ts';

export default {
  /**
   * A refusal made on purpose: a key no step has typed into `mine`'s step. Nemia's check answers 422 to the dry run, the editor puts a
   * dot on the line, the check lists the problem, and Save stays off. A press on its fix mends the line, and the problem goes. Nothing is
   * written, and the page leaves without saving. Its refusals are the point, so its page counts exactly them: the dry run's 422s.
   */
  name: 'step-edit-refused',
  route: '/workflows',
  expect: async (page) => {
    const { yours } = WORKFLOWS;
    const file = path.join(store!, 'workflows', yours.name, 'plan.md');
    const was = fs.readFileSync(file, 'utf8');
    const refused = await page.context().newPage();
    try {
      const { problems } = watch(refused);
      await refused.goto(new URL(`/workflows/user/${yours.name}/plan/edit`, page.url()).href, { waitUntil: 'load' });
      await idle(refused);
      const editor = refused.locator('.cm-content');
      await expectVisible(editor, 'the file opens in the editor');
      await editor.click();
      await refused.keyboard.press('Control+Home');
      await refused.keyboard.press('ArrowDown');
      await refused.keyboard.type('retry: 2\n');
      await expectVisible(refused.locator('.cm-lint-marker-error').first(), 'the problem has a dot on its line');
      await expectVisible(refused.locator('[data-problem]').first(), 'and a place in the check');
      if (!(await refused.getByRole('button', { name: 'Save' }).isDisabled())) throw new Refused('Save is off while a problem stands');
      await refused.getByRole('button', { name: 'Write retries' }).click();
      await expectVisible(editor.getByText('retries: 2'), 'the fix is written in the line');
      await refused.locator('[data-problem]').first().waitFor({ state: 'hidden', timeout: WAIT_MS });
      if (fs.readFileSync(file, 'utf8') !== was) throw new Refused('a refused check and a fix write nothing');
      const dry = new RegExp(`^request answered 422: PUT .*/api/workflows/${yours.name}\\?dryRun=All$`);
      const seen = problems();
      const others = seen.filter(
        (p) => !dry.test(p) && !/^console error: Failed to load resource: the server responded with a status of 422\b/.test(p),
      );
      if (!seen.some((p) => dry.test(p)) || others.length)
        throw new Refused(`the page saw the dry run's 422 and nothing else — it saw:\n    ${seen.join('\n    ')}`);
    } finally {
      await refused.close();
    }
    await page.reload({ waitUntil: 'load', timeout: WAIT_MS });
    await idle(page);
  },
} satisfies PageSpec;
