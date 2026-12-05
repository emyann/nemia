import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeFactory, storedFactory } from '../world.ts';

export default {
  /**
   * A factory's Skills page, on FACTORIES' `hiring`, the one factory on the checkout: one table, a row for each skill it reaches with
   * where it is held and which sessions are offered it. The first skill that is on is turned off from its switch, and the row says off
   * and keeps it after the page is read again; it is turned on again, which puts the record back as it was. The default factory, which
   * has no file, says so and draws no table. Pictured in either theme with a skill off.
   */
  name: 'factory-skills',
  route: `/factories/${FACTORIES.hiring.name}/skills`,
  expect: async (page) => {
    const theme = await themeOf(page);
    const was = storedFactory(FACTORIES.hiring.name);
    try {
      const table = page.locator('[data-factory-skills] table');
      await expectVisible(table, 'the Skills page draws one table');
      const rows = page.locator('[data-factory-skill]');
      await expectVisible(rows.first(), 'a row for each skill the factory reaches');
      await expectVisible(page.locator('[data-factory-skill] [data-skill-held]').first(), 'each row says where its skill is held');
      await expectVisible(page.locator('[data-factory-skill] [data-skill-reaches]').first(), 'and which sessions are offered it');

      const on = page.locator('[data-factory-skill][data-skill-off="on"]').first();
      await expectVisible(on, 'at least one skill is on');
      const name = (await on.getAttribute('data-factory-skill')) ?? '';
      const row = page.locator(`[data-factory-skill="${name}"]`);
      await row.locator('[data-skill-switch] input').evaluate((input: HTMLInputElement) => input.click());
      await expectVisible(page.locator(`[data-factory-skill="${name}"][data-skill-off="factory"]`), `${name}, switched off, reads off`);
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(
        page.locator(`[data-factory-skill="${name}"][data-skill-off="factory"]`),
        'and stays off once the page is read again',
      );
      await photograph(page, path.join(OUT, `factory-skills-${theme}.png`), { fullPage: true });

      await page.locator(`[data-factory-skill="${name}"] [data-skill-switch] input`).evaluate((input: HTMLInputElement) => input.click());
      await expectVisible(page.locator(`[data-factory-skill="${name}"][data-skill-off="on"]`), `${name}, switched on, reads on again`);

      await page.goto(new URL('/factories/default/skills', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('[data-default-factory]'), 'the default factory has no file to switch a skill in, and says so');
      await expectCount(page.locator('[data-factory-skills]'), 0, 'and draws no table');
      await page.goto(new URL(`/factories/${FACTORIES.hiring.name}/skills`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    } finally {
      storeFactory(FACTORIES.hiring.name, was);
    }
  },
} satisfies PageSpec;
