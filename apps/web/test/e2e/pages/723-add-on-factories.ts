import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, store, storeFactory } from '../world.ts';

/** The factory the page files, made with no template, and takes back at its end. */
const HAND_MADE = 'handmade';
/** The add-on it asks for: one that goes into sdlc, which a factory made by hand does not have. */
const ADD_ON = 'security-review';

export default {
  /**
   * An add-on's page lists every factory with its press, a factory made by hand included: Add opens the sheet with its note, which asks
   * the api's real dry run. The api says this add-on goes into sdlc and the factory is made from blank, and the sheet shows those words
   * and offers no press: the board validates nothing. The sheet's close shuts it. It is pressed on a page of its own, since the board is
   * told the api's 409. (A dry run that succeeds, and its filing, are held by the story with the api's answers faked, and by the
   * orchestrator's own tests of the upgrade: a real attach needs a factory the daemon rendered.)
   */
  name: 'add-on-factories',
  route: '/',
  expect: async (page) => {
    let refused: Page | undefined;
    try {
      storeFactory(HAND_MADE, `${JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]) }, null, 2)}\n`);
      refused = await page.context().newPage();
      const there = refused;
      await there.goto(new URL(`/add-ons/${ADD_ON}`, page.url()).href, { waitUntil: 'load' });
      await idle(there);
      const row = there.locator(`[data-add-on-factory="${HAND_MADE}"]`);
      await expectVisible(row, 'the factory is listed');
      if ((await row.getAttribute('data-offer')) !== 'add') throw new Refused('a factory made by hand is offered Add');
      await row.getByRole('button', { name: 'Add', exact: true }).click();
      const sheet = there.locator('[data-add-on-sheet]');
      await expectVisible(
        sheet.locator('[data-add-on-note]'),
        'the sheet says the change is approved and started runs keep what they have',
      );
      await expectVisible(sheet.locator('[data-refused]'), "the api's own refusal of the dry run, in its words");
      const said = await sheet.locator('[data-refused]').innerText();
      if (!said.includes('sdlc')) throw new Refused(`the dry run's words name the template the add-on goes into, it says "${said}"`);
      if ((await sheet.locator('[data-upgrade-press]').count()) !== 0) throw new Refused('a refused dry run offers no press');
      await settled(there);
      await photograph(there, path.join(OUT, `add-on-factories-refused-${await themeOf(there)}.png`));
      await sheet
        .getByRole('button', { name: 'Cancel', exact: true })
        .or(there.getByRole('button', { name: 'Close' }))
        .first()
        .click();
      await there.locator('[data-add-on-sheet]').waitFor({ state: 'detached' });
    } finally {
      await refused?.close();
      dropStoredFactory(HAND_MADE);
    }
  },
} satisfies PageSpec;
