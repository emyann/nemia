import fs from 'node:fs';
import path from 'node:path';
import { photographBothWidths } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { AGENTS, FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * A factory's Agents page, on FACTORIES' `bare`, a factory with no adds recorded: From your library says nothing is added yet. Add an
   * agent opens the Add box with no agent chosen and Add held; the seeded library agent is chosen and Add is free (pictured at both
   * widths). Added, its card is in the section with a Remove (pictured at both widths), the Library says the factory uses it, and the
   * factory's settings list no agent. Remove takes the card away and the empty line is back; the factory's record of adds is then taken
   * back, so each visit reads the store as seeded.
   */
  name: 'factory-agents',
  route: `/factories/${FACTORIES.bare}/agents`,
  expect: async (page) => {
    const factory = FACTORIES.bare;
    const { name } = AGENTS.seeded;
    const record = path.join(store!, 'factories', factory, 'library.json');
    const section = page.locator('[data-factory-library-agents]');
    try {
      await expectVisible(section, "From your library, on the factory's Agents page");
      await expectVisible(section.locator('[data-agent-none]'), 'nothing is added from the library yet');
      await page.locator('[data-add-agent-open]').click();
      const box = page.locator('[data-add-agent]');
      await expectVisible(box, 'Add an agent opens the Add box');
      await expectCount(box.locator('input[type="radio"]:checked'), 0, 'no agent is chosen at first');
      await expectCount(box.locator('[data-add-agent-press][data-disabled]'), 1, 'and Add waits');
      await box.locator(`[data-add-agent-choice="${name}"]`).click();
      await expectCount(box.locator('[data-add-agent-press]:not([data-disabled])'), 1, 'Add is free once an agent is chosen');
      await photographBothWidths(page, OUT, 'factory-agents', 'add');
      await box.locator('[data-add-agent-press]').click();
      const card = section.locator(`[data-agent="${name}"]`);
      await expectVisible(card, `${name} is in From your library`);
      await expectVisible(section.locator(`[data-agent-remove="${name}"]`), 'and has a Remove');
      await photographBothWidths(page, OUT, 'factory-agents', 'added');

      await page.goto(new URL('/library', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(
        page.locator(`[data-library-item="Agent.${name}"]`).getByRole('link', { name: factory }),
        `the Library says ${factory} uses ${name}`,
      );
      await page.goto(new URL(`/factories/${factory}/settings`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('[data-library-adds]'), `${factory}'s settings draw the adds from the library`);
      await expectCount(page.locator('[data-library-adds] [data-library-add^="Agent."]'), 0, 'and list no agent');

      await page.goto(new URL(`/factories/${factory}/agents`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await section.locator(`[data-agent-remove="${name}"]`).click();
      await expectCount(section.locator(`[data-agent="${name}"]`), 0, `Remove takes ${name} away`);
      await expectVisible(section.locator('[data-agent-none]'), 'and the empty line is back');
    } finally {
      fs.rmSync(record, { force: true });
    }
  },
} satisfies PageSpec;
