import { bindNemiaIn, photograph, themeOf, unbindNemiaIn } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';
import path from 'node:path';

export default {
  /**
   * Nemia's bindings on a factory's settings page: with no binding naming her the factory is left alone, and says so; bound to Edit in
   * it, the settings list her binding with its role, and the same binding in another factory is not shown; the default factory's
   * settings hold the section too and say the same. The binding is written by the page and taken back after.
   */
  name: 'factory-binding',
  route: `/factories/${FACTORIES.bare}/settings`,
  expect: async (page) => {
    const factory = FACTORIES.bare;
    const other = FACTORIES.others[0];
    const section = page.locator('[data-nemia-factory-binding]');
    try {
      await idle(page);
      await expectVisible(section.locator('[data-nemia-unbound]'), `${factory} is left alone while no binding names her`);
      await bindNemiaIn(page, factory, 'edit');
      await bindNemiaIn(page, other, 'admin');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(section.locator('[data-nemia-binding="nemia"][data-role="edit"]'), `${factory} lists her binding, to Edit`);
      await expectCount(section.locator('[data-role="admin"]'), 0, "and not another factory's");
      await photograph(section, path.join(OUT, `factory-binding-${await themeOf(page)}.png`));
      await page.goto(new URL('/factories/default/settings', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('[data-nemia-factory-binding]'), 'the default factory has her section on its settings');
      if (await page.locator('[data-nemia-factory-binding] [data-nemia-binding]').count())
        throw new Refused('a binding of another factory is not the default factory\'s');
    } finally {
      await unbindNemiaIn(page, factory);
      await unbindNemiaIn(page, other);
    }
  },
} satisfies PageSpec;
