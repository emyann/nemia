import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { factoriesAnswered, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, storeFactory, storedFactory } from '../world.ts';

/** The factory the page gives two volumes besides the repository it works on, and one the page files with none. */
const FACTORY = FACTORIES.hiring.name;
const NONE = 'unmounted';

/** `factory` as the board draws it from the api's Factory and its lines (`factoriesAnswered`): its volumes and the line that adds one. */
async function listed(page: Page, factory: string) {
  const found = (await factoriesAnswered(page)).find((f) => f.name === factory);
  if (!found) throw new Refused(`GET /api/factories answers ${factory} — it answers no factory of that name`);
  return found;
}

/** Go to `factory`'s settings page and wait for it to settle. */
async function settingsOf(page: Page, factory: string) {
  await page.goto(new URL(`/factories/${factory}/settings`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/**
 * The Folders card of FACTORY, given a read-only folder beside its repository: each path in the api's order, its
 * mark, a writable one worked on and a read-only one read, and the api's line that takes each back; drawn after the trust caution's
 * place and before the rules.
 */
async function expectListed(page: Page, ...given: string[]) {
  const { volumes } = await listed(page, FACTORY);
  const paths = volumes.map((v) => v.path);
  if (!given.every((p) => paths.includes(p)) || paths.length !== given.length + 1)
    throw new Refused(
      `the api answers ${FACTORY}'s volumes, ${given.join(' and ')} beside its repository — it answers ${JSON.stringify(paths)}`,
    );
  await settingsOf(page, FACTORY);
  const card = page.locator(`[data-factory-volumes="${FACTORY}"]`);
  await expectVisible(card.getByText('Folders', { exact: false }), 'the settings page draws the Folders card');
  const rows = card.locator('[data-factory-volume]');
  await expectCount(rows, paths.length, 'a row for each volume');
  const shown = await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-factory-volume')));
  if (JSON.stringify(shown) !== JSON.stringify(paths))
    throw new Refused(`the rows are the api's volumes in its order, ${JSON.stringify(paths)} — they are ${JSON.stringify(shown)}`);
  for (const v of volumes) {
    const row = card.locator(`[data-factory-volume="${v.path}"]`);
    const mark = v.readOnly ? 'ro' : 'rw';
    await expectVisible(
      row.locator(`[data-volume-mark="${mark}"]`, { hasText: v.readOnly ? 'Read only' : 'Worked on' }),
      `${v.path}: a writable folder is worked on, a read-only one read`,
    );
    await expectVisible(row.locator('[data-volume-menu]'), `${v.path} has its menu`);
  }
  await settled(page);
  if ((await themeOf(page)) === 'dark') await photograph(page, path.join(OUT, 'factory-volumes-listed-dark.png'), { fullPage: true });
}

/**
 * The switches of FACTORY's read-only volume `ro`: CLAUDE.md off and skills on, as a volume that sets neither; its CLAUDE.md switch
 * pressed, the api answers the volume with it on, the factory's file holds it on the same path, its mark unmoved, and the page drawn
 * again reads it on.
 * @param factoryName The factory's file.
 */
async function expectSwitched(page: Page, ro: string, factoryName: string) {
  await settingsOf(page, FACTORY);
  const row = page.locator(`[data-factory-volumes="${FACTORY}"] [data-factory-volume="${ro}"]`);
  const input = (key: string) => row.locator(`[data-volume-switch="${key}"] input`);
  if ((await input('claudeMd').isChecked()) || !(await input('skills').isChecked()))
    throw new Refused(`${ro} sets neither switch, so it draws CLAUDE.md off and skills on — it draws otherwise`);
  await row.locator('[data-volume-switch="claudeMd"]').click();
  await expectCount(page.locator('[data-volume-refused]'), 0, 'the switch is not refused');
  await idle(page);
  const answered = (await listed(page, FACTORY)).volumes.find((v) => v.path === ro);
  if (answered?.claudeMd !== true)
    throw new Refused(`the api answers ${ro} with CLAUDE.md on once its switch is pressed — it answers ${JSON.stringify(answered)}`);
  const filed = (
    JSON.parse(storedFactory(factoryName)) as { volumes: Array<{ path: string; readOnly: boolean; claudeMd?: boolean }> }
  ).volumes.find((v) => v.path === ro);
  if (filed?.claudeMd !== true || filed.readOnly !== true)
    throw new Refused(`the factory's file holds ${ro} read-only with claudeMd true — it holds ${JSON.stringify(filed)}`);
  await settingsOf(page, FACTORY);
  if (!(await input('claudeMd').isChecked())) throw new Refused(`${ro}'s CLAUDE.md switch reads on once the page is drawn again`);
}

/** The card of a factory with no volume: an empty state that shows the api's line to add one. */
async function expectNone(page: Page) {
  await settingsOf(page, NONE);
  const empty = page.locator(`[data-factory-volumes="${NONE}"] [data-no-volumes]`);
  await expectVisible(empty, 'a factory with no volume says it has none');
  await expectVisible(
    page.locator(`[data-factory-volumes="${NONE}"]`).getByRole('link', { name: 'Add a folder' }),
    'and offers Add a folder',
  );
  await expectCount(page.locator('[data-factory-volume]'), 0, 'and lists none');
}

/**
 * Add a folder is a link to the page that adds one; a folder in the factory's file is listed, and its menu's Remove takes it back, its
 * row gone, the api answering the factory without it.
 */
async function expectAddedThenRemoved(page: Page, folder: string, factoryName: string) {
  const filed = JSON.parse(storedFactory(factoryName)) as { volumes: unknown[] };
  storeFactory(factoryName, `${JSON.stringify({ ...filed, volumes: [...filed.volumes, { path: folder, readOnly: true }] }, null, 2)}\n`);
  await settingsOf(page, FACTORY);
  const card = page.locator(`[data-factory-volumes="${FACTORY}"]`);
  const row = card.locator(`[data-factory-volume="${folder}"]`);
  await expectVisible(row.locator('[data-volume-mark="ro"]'), `${folder} is listed read only`);
  await row.locator('[data-volume-menu]').click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expectCount(row, 0, `${folder}, removed through its menu, is listed no more`);
  await expectCount(card.locator('[data-volume-refused]'), 0, 'and nothing is refused');
  await idle(page);
  if ((await listed(page, FACTORY)).volumes.some((v) => v.path === folder))
    throw new Refused(`the api answers ${FACTORY} without ${folder} once it is removed — it still answers it`);
  await card.getByRole('link', { name: 'Add a folder' }).click();
  await page.waitForURL((url) => url.pathname === `/factories/${FACTORY}/volume`);
}

export default {
  /**
   * A factory's volumes on its settings page. The page makes folders where the pictures go (`OUT`), outside the store and every factory's
   * repositories, as `nemia apply -f volume.yaml -n <factory>` requires, and writes one into the file of FACTORIES' `hiring`
   * beside its repository as the
   * verb writes it, `:ro`: the card lists each, in the api's order, with its mark, what it is, and the line that takes it back; its
   * CLAUDE.md switch, pressed, is written to the file and read again on. A third is given through the card's form, read only, and taken
   * back by its Remove. A factory it files with none shows the api's line to add one. It is pictured once, in the dark theme. The factory's
   * file is put back, the one it filed removed, then the folders, whatever happens.
   */
  name: 'factory-volumes',
  route: '/',
  expect: async (page) => {
    const factoryName = FACTORY;
    const factoryText = storedFactory(factoryName);
    fs.mkdirSync(OUT, { recursive: true });
    const ro = fs.mkdtempSync(path.join(OUT, 'factory-volumes-ro-'));
    const formed = fs.mkdtempSync(path.join(OUT, 'factory-volumes-form-'));
    const noneName = NONE;
    try {
      const factory = JSON.parse(factoryText) as { volumes: unknown[] };
      const volumes = [...factory.volumes, { path: ro, readOnly: true }];
      storeFactory(factoryName, `${JSON.stringify({ ...factory, volumes }, null, 2)}\n`);
      storeFactory(noneName, `${JSON.stringify({ volumes: [], instruction: { store: true } }, null, 2)}\n`);
      await expectListed(page, ro);
      await expectSwitched(page, ro, factoryName);
      await expectAddedThenRemoved(page, formed, factoryName);
      await expectNone(page);
    } finally {
      storeFactory(factoryName, factoryText);
      dropStoredFactory(noneName);
      fs.rmSync(formed, { recursive: true, force: true });
      fs.rmSync(ro, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
