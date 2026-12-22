import fs from 'node:fs';
import path from 'node:path';
import { photograph, photographBothWidths, themeOf } from '../board.ts';
import { expectCount, expectNone, expectVisible, idle } from '../checks.ts';
import { AGENTS, FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * A factory's Skills page, on FACTORIES' `hiring`, the one factory on the checkout: one list, a row for each skill it uses with
   * where it is stored, who gets it and who names it. The first skill that only the runs in its repository get is set to Only
   * where named from its control, and the row says so and keeps it after the page is read again. Add a skill opens the Add box with
   * neither choice made and Add held; a library skill the list lacks is added choosing Every run, its row reads so and has a Remove
   * (pictured in the box and added, at both widths), and Remove takes the row away; the factory's skill list is then put back as it
   * was. A factory skill's own page draws its stats. The default factory, which has no list of its own, says so and draws none.
   * Pictured in either theme.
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

      const namers = page.locator('[data-factory-skill] [data-skill-namer]');
      await expectVisible(namers.first(), 'an agent or a step that names a skill is said by name');
      const broken = await namers.evaluateAll((all) =>
        all
          .filter((one) => {
            const text = document.createRange();
            text.selectNodeContents(one);
            return new Set([...text.getClientRects()].map((line) => Math.round(line.top))).size > 1;
          })
          .map((one) => one.textContent),
      );
      await expectNone(async () => broken.join(' ') || null, 'no agent or step is split across two lines');
      for (const shipped of ['read-the-stats', 'groom-the-inbox'])
        await expectVisible(
          page.locator(`[data-factory-skill="${shipped}"][data-skill-state="listed"] [data-builtin-tag]`),
          `${shipped}, which a built-in workflow ships, reads Built in and not Missing`,
        );

      const own = page.locator('[data-factory-skill] a[href^="/factories/"]').first();
      await own.click();
      await expectVisible(page.locator('[data-skill-stats]'), "a factory skill's own page draws its stats under the header");
      await page.goto(new URL(`/factories/${FACTORIES.hiring.name}/skills`, page.url()).href, { waitUntil: 'load' });
      await idle(page);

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

      const id = AGENTS.made.skill.id;
      await expectCount(page.locator('[data-skill-remove]'), 0, 'no row of the factory has Remove before a skill is added');
      await page.locator('[data-add-skill-open]').click();
      const box = page.locator('[data-add-skill]');
      await expectVisible(box, 'Add a skill opens the Add box');
      await expectCount(box.locator('input[type="radio"]:checked'), 0, 'neither a skill nor who gets it is chosen at first');
      await expectCount(box.locator('[data-add-skill-press][data-disabled]'), 1, 'and Add waits');
      await expectVisible(box.locator(`[data-add-skill-choice="${id}"]`), `${id}, which the list lacks, is offered`);
      await box.locator(`[data-add-skill-choice="${id}"]`).click();
      await box.locator('[data-add-skill-gets="every-run"]').click();
      await expectCount(box.locator('[data-add-skill-press]:not([data-disabled])'), 1, 'Add is held until both are chosen, then free');
      await photographBothWidths(page, OUT, 'factory-skills', 'add');
      await box.locator('[data-add-skill-press]').click();
      const added = page.locator(`[data-factory-skill="${id}"][data-skill-gets="every-run"]`);
      await expectVisible(added, `${id} is in the list, read Every run`);
      await expectVisible(added.locator('[data-skill-remove]'), 'and has a Remove');
      await photographBothWidths(page, OUT, 'factory-skills', 'added');
      await added.locator('[data-skill-remove]').click();
      await expectCount(page.locator(`[data-factory-skill="${id}"]`), 0, `Remove takes ${id} off the list`);
      await expectCount(
        page.locator('[data-factory-skill]:has([data-skill-remove])'),
        0,
        "and no skill of the factory's folders has a Remove",
      );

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
