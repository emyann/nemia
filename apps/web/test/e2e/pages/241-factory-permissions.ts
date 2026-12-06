import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

export default {
  /**
   * A factory's Permissions page, on FACTORIES' `hiring`, the one factory on the checkout: the rules of the checkout's settings file under
   * its volume, saying which sessions read it, and a row for each step of the workflows the factory runs, or why one did not load
   * (the seed's `dev` hires an agent twice). The default factory, which has no home or volume, says so and draws no rules.
   * Pictured in either theme.
   */
  name: 'factory-permissions',
  route: `/factories/${FACTORIES.hiring.name}/permissions`,
  expect: async (page) => {
    const theme = await themeOf(page);
    await expectVisible(page.locator('[data-factory-permissions] [data-permission-rules]'), 'the page draws its rules');
    await expectVisible(
      page.locator('[data-permission-source] [data-permission-rule]').first(),
      'a rule of the volume, under where it comes from',
    );
    await expectVisible(page.locator('[data-permission-source] [data-read-by-words]').first(), 'each file says which sessions read it');
    await expectVisible(
      page.locator('[data-permission-step], [data-unloaded]').first(),
      "a row for each step of the factory's workflows, or the line that says why a workflow did not load",
    );
    await photograph(page, path.join(OUT, `factory-permissions-${theme}.png`), { fullPage: true });

    await page.goto(new URL('/factories/default/permissions', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('[data-default-factory]'), 'the default factory has no settings of its own, and says so');
    await expectCount(page.locator('[data-factory-permissions]'), 0, 'and draws no rules');
    await page.goto(new URL(`/factories/${FACTORIES.hiring.name}/permissions`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
