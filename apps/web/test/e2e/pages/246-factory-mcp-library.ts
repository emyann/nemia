import fs from 'node:fs';
import path from 'node:path';
import { photographBothWidths } from '../board.ts';
import { expectCount, expectVisible, idle } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The server of the library the page adds: Nemia's own builtin, which every library lists. */
const SERVER = 'github';

export default {
  /**
   * A factory's MCP page, on FACTORIES' `bare`, a factory with no adds recorded: From your library says nothing is added yet. Add an MCP
   * server opens the Add box with no server chosen and Add held; `github` is chosen and Add is free (pictured at both widths). Added,
   * its row is in the section with a Remove (pictured at both widths), the Library says the factory uses it, and the factory's settings
   * hold no section from the library. Remove takes the row away and the empty line is back; the factory's record of adds is then taken
   * back, so each visit reads the store as seeded.
   */
  name: 'factory-mcp-library',
  route: `/factories/${FACTORIES.bare}/mcp`,
  expect: async (page) => {
    const factory = FACTORIES.bare;
    const record = path.join(store!, 'factories', factory, 'library.json');
    const section = page.locator('[data-factory-library-servers]');
    try {
      await expectVisible(section, "From your library, on the factory's MCP page");
      await expectVisible(section.locator('[data-server-add-none]'), 'nothing is added from the library yet');
      await page.locator('[data-add-server-open]').click();
      const box = page.locator('[data-add-server]');
      await expectVisible(box, 'Add an MCP server opens the Add box');
      await expectCount(box.locator('input[type="radio"]:checked'), 0, 'no server is chosen at first');
      await expectCount(box.locator('[data-add-server-press][data-disabled]'), 1, 'and Add waits');
      await box.locator(`[data-add-server-choice="${SERVER}"]`).click();
      await expectCount(box.locator('[data-add-server-press]:not([data-disabled])'), 1, 'Add is free once a server is chosen');
      await photographBothWidths(page, OUT, 'factory-mcp', 'add');
      await box.locator('[data-add-server-press]').click();
      const row = section.locator(`[data-library-server="${SERVER}"]`);
      await expectVisible(row, `${SERVER} is in From your library`);
      await expectCount(row.locator('[data-add-state]'), 0, 'and resolves');
      await expectVisible(section.locator(`[data-server-remove="${SERVER}"]`), 'and has a Remove');
      await photographBothWidths(page, OUT, 'factory-mcp', 'added');

      await page.goto(new URL('/library', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const link = page.locator(`[data-library-item="McpServer.${SERVER}"]`).getByRole('link', { name: factory });
      await expectVisible(link, `the Library says ${factory} uses ${SERVER}`);
      await link.click();
      await idle(page);
      await expectVisible(section, "the Library's link leads to the factory's MCP page");

      await page.goto(new URL(`/factories/${factory}/settings`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('article'), "the factory's settings are drawn");
      await expectCount(page.locator('[data-library-adds]'), 0, 'and hold no section from the library');
      await expectCount(page.getByRole('heading', { name: 'From the library' }), 0, 'under no such heading');

      await page.goto(new URL(`/factories/${factory}/mcp`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await section.locator(`[data-server-remove="${SERVER}"]`).click();
      await expectCount(section.locator(`[data-library-server="${SERVER}"]`), 0, `Remove takes ${SERVER} away`);
      await expectVisible(section.locator('[data-server-add-none]'), 'and the empty line is back');
    } finally {
      fs.rmSync(record, { force: true });
    }
  },
} satisfies PageSpec;
