import fs from 'node:fs';
import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * A factory's Skills page, on FACTORIES' `hiring`, the one factory on the checkout: one list, a row for each skill it uses with
   * where it is stored, who gets it and who names it. The first skill that only the runs in its repository get is set to Only where named from its
   * control,
   * and the row says so and keeps it after the page is read again; the factory's skill list is then put back as it was. The default
   * factory, which has no list of its own, says so and draws none. Pictured in either theme.
   */
  name: 'factory-skills',
  route: `/factories/${FACTORIES.hiring.name}/skills`,
  expect: async (page) => {
    const theme = await themeOf(page);
    const record = path.join(store!, 'factories', FACTORIES.hiring.name, 'skills.json');
    const was = fs.existsSync(record) ? fs.readFileSync(record, 'utf8') : null;
    try {
      const list = page.locator('[data-factory-skills] ul[aria-label="Skills"]');
      await expectVisible(list, 'the Skills page draws one list');
      await expectVisible(page.locator('[data-factory-skill]').first(), 'a row for each skill the factory uses');
      await expectVisible(page.locator('[data-factory-skill] [data-skill-stored]').first(), 'each row says where its skill is stored');
      await expectVisible(page.locator('[data-factory-skill] [data-skill-gets-control]').first(), 'and who gets it');
      await expectVisible(page.locator('[data-factory-skill] [data-skill-named]').first(), 'and who names it');

      const every = page.locator('[data-factory-skill][data-skill-gets="one-repository"]').first();
      await expectVisible(every, 'at least one skill goes to the runs in one repository');
      const name = (await every.getAttribute('data-factory-skill')) ?? '';
      const row = page.locator(`[data-factory-skill="${name}"]`);
      await row.getByRole('button', { name: /Who gets/ }).click();
      await page.getByRole('option', { name: 'Only where named' }).click();
      await expectVisible(
        page.locator(`[data-factory-skill="${name}"][data-skill-gets="named"]`),
        `${name}, set to Only where named, reads so`,
      );
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(
        page.locator(`[data-factory-skill="${name}"][data-skill-gets="named"]`),
        'and stays so once the page is read again',
      );
      await photograph(page, path.join(OUT, `factory-skills-${theme}.png`), { fullPage: true });

      await page.goto(new URL('/factories/default/skills', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('[data-default-factory]'), 'the default factory has no list of its own here, and says so');
      await expectCount(page.locator('[data-factory-skills]'), 0, 'and draws no list');
      await page.goto(new URL(`/factories/${FACTORIES.hiring.name}/skills`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    } finally {
      if (was === null) fs.rmSync(record, { force: true });
      else fs.writeFileSync(record, was);
    }
  },
} satisfies PageSpec;
