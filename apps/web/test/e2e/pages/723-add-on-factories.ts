import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, store, storeFactory, storeReconciled } from '../world.ts';

/** The factory the page adds the add-on to and takes it from, made from the builtin template, and takes back at its end. */
const EXTENDED = 'extended';
/** The factory made with no template, whose Add the api refuses. */
const HAND_MADE = 'handmade';
/** The add-on: one that goes into sdlc. */
const ADD_ON = 'security-review';

/** The row of the factory `name` on the add-on's page, with the offer it holds. */
const rowOf = (page: Page, name: string, offer?: 'add' | 'remove') =>
  page.locator(`[data-add-on-factory="${name}"]${offer === undefined ? '' : `[data-offer="${offer}"]`}`);

/** Press `label` on `row`, read the real dry run in the sheet, photograph it, and file it: the filing must be answered 200. */
async function pressAndFile(page: Page, row: Locator, label: 'Add' | 'Remove', plan: string) {
  await row.getByRole('button', { name: label, exact: true }).click();
  const sheet = page.locator('[data-add-on-sheet]');
  await expectVisible(sheet.locator('[data-add-on-note]'), 'the sheet says the change is approved and started runs keep what they have');
  await expectVisible(sheet.locator('[data-plan-section="addons"]'), `the real dry run's ${plan}`);
  const said = (await sheet.locator('[data-plan-section="addons"]').innerText()).trim();
  if (!said.includes(plan)) throw new Refused(`the dry run says "${plan}", it says "${said}"`);
  await settled(page);
  await photograph(page, path.join(OUT, `add-on-factories-${label.toLowerCase()}-${await themeOf(page)}.png`));
  const filed = page.waitForResponse(
    (r) => r.request().method() === 'POST' && !r.url().includes('dryRun') && new URL(r.url()).pathname.endsWith('/upgrade'),
  );
  await sheet.locator('[data-upgrade-press]').click();
  const answer = await filed;
  if (answer.status() !== 200)
    throw new Refused(`${label} files the plan's digest — the api answered ${answer.status()} ${await answer.text()}`);
}

/** The refused path, on a page of its own since the board is told the api's 409: Add on a hand-made factory shows the api's words. */
async function refusedFor(page: Page, there: Page) {
  await there.goto(new URL(`/add-ons/${ADD_ON}`, page.url()).href, { waitUntil: 'load' });
  await idle(there);
  const row = rowOf(there, HAND_MADE, 'add');
  await expectVisible(row, 'a factory made by hand is offered Add');
  await row.getByRole('button', { name: 'Add', exact: true }).click();
  const sheet = there.locator('[data-add-on-sheet]');
  await expectVisible(sheet.locator('[data-refused]'), "the api's own refusal of the dry run, in its words");
  if (!(await sheet.locator('[data-refused]').innerText()).includes('sdlc'))
    throw new Refused('the dry run names the template the add-on goes into');
  if ((await sheet.locator('[data-upgrade-press]').count()) !== 0) throw new Refused('a refused dry run offers no press');
}

export default {
  /**
   * An add-on's page lists every factory with its press. Add on a factory made from sdlc opens the sheet, which asks the api's real dry
   * run and draws what it attaches; its press files the plan's digest, and the row turns to Remove with the version it holds. Remove does
   * the same the other way and the row is back to Add. On a hand-made factory the api refuses, and the sheet shows its words, no press.
   */
  name: 'add-on-factories',
  route: '/',
  expect: async (page) => {
    let refused: Page | undefined;
    try {
      const listed = await page.evaluate(async () => (await fetch('/api/templates')).json());
      const version = (listed as { items: { metadata: { name: string }; spec?: { version?: string } }[] }).items.find(
        (t) => t.metadata.name === 'sdlc',
      )?.spec?.version;
      if (version === undefined) throw new Refused('/api/templates lists no sdlc version to make the factory from');
      const volumes = worked([path.join(store!, 'checkout')]);
      storeFactory(EXTENDED, `${JSON.stringify({ volumes, template: { source: 'sdlc', version } }, null, 2)}\n`);
      storeFactory(HAND_MADE, `${JSON.stringify({ volumes }, null, 2)}\n`);
      storeReconciled();
      await page.goto(new URL(`/add-ons/${ADD_ON}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(rowOf(page, EXTENDED, 'add'), 'a factory without it offers Add');
      await pressAndFile(page, rowOf(page, EXTENDED), 'Add', `Attach ${ADD_ON}`);
      await expectVisible(rowOf(page, EXTENDED, 'remove'), 'the row turns to Remove once filed');
      storeReconciled();
      await idle(page);
      await pressAndFile(page, rowOf(page, EXTENDED), 'Remove', `Detach ${ADD_ON}`);
      await expectVisible(rowOf(page, EXTENDED, 'add'), 'the row is back to Add');
      await idle(page);
      refused = await page.context().newPage();
      await refusedFor(page, refused);
    } finally {
      await refused?.close();
      dropStoredFactory(EXTENDED);
      dropStoredFactory(HAND_MADE);
      for (const name of [EXTENDED, HAND_MADE]) fs.rmSync(path.join(store!, 'factories', name), { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
