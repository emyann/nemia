import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, store, storeFactory, storeReconciled, storeStatus } from '../world.ts';

/** The factory the page adds the add-on to and takes it from, made from the builtin template, and takes back at its end. */
const EXTENDED = 'extended';
/** The factory made with no template, whose Add the api refuses. */
const HAND_MADE = 'handmade';
/** The factory whose other add-on is at an older version than Nemia ships, which an Add must move too. */
const BEHIND = 'behind-add-on';
/** That other add-on, and the version it is held at, below every version Nemia ships. */
const HELD = { name: 'local-landing', version: '1.0.0' };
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

/** An add-on as a factory's record pins it. */
type Pinned = { name: string; version: string };

/** The add-ons the api says the factory `BEHIND` has, asked from the board `there`. */
const addOnsHeld = (there: Page) =>
  there.evaluate(async (name) => {
    const read = await fetch(`/api/factories/${name}`);
    return ((await read.json()) as { spec: { template?: { addOns?: Pinned[] } } }).spec.template?.addOns ?? [];
  }, BEHIND);

/**
 * Plants the factory `BEHIND` at `version` of sdlc with `HELD`: the api attaches the version Nemia ships and a pass applies it, then its
 * record and its status are written again as if that had been the older one.
 */
async function plantBehind(there: Page, version: string, volumes: unknown) {
  const written = (addOns?: readonly Pinned[]) =>
    storeFactory(BEHIND, `${JSON.stringify({ volumes, template: { source: 'sdlc', version, addOns } }, null, 2)}\n`);
  written();
  storeReconciled();
  const upgrade = new URL(`/api/factories/${BEHIND}/upgrade`, there.url()).href;
  const ask = { addOns: [{ name: HELD.name }] };
  const plan = await there.request.post(`${upgrade}?dryRun=All`, { data: ask });
  if (!plan.ok()) throw new Refused(`${HELD.name} is attached — the api answered ${plan.status()} ${await plan.text()}`);
  const { next } = (await plan.json()) as { next: { digest: string } };
  const filed = await there.request.post(upgrade, { data: { ...ask, plan: next.digest } });
  if (!filed.ok()) throw new Refused(`${HELD.name} is attached — the api answered ${filed.status()} ${await filed.text()}`);
  storeReconciled();
  const addOns = (await addOnsHeld(there)).map((one) => ({ ...one, version: HELD.version }));
  written(addOns);
  const message = `The base holds sdlc at ${version}; the tree is yours to change.`;
  storeStatus(BEHIND, {
    version,
    template: 'sdlc',
    digest: 'sha256:e2e',
    params: {},
    addOns,
    observedGeneration: 1,
    conditions: [{ type: 'Applied', status: 'True', reason: 'Rendered', message }],
  });
}

/** Add on the factory `BEHIND`: the sheet names the add-on that must move, previews with it, and files the add and the move together. */
async function movedWith(page: Page, there: Page) {
  await there.goto(new URL(`/add-ons/${ADD_ON}`, page.url()).href, { waitUntil: 'load' });
  await idle(there);
  await rowOf(there, BEHIND, 'add').getByRole('button', { name: 'Add', exact: true }).click();
  const sheet = there.locator('[data-add-on-sheet]');
  const refusal = sheet.locator('[data-refused="upgrade"]');
  await expectVisible(refusal.locator('[data-fix-press]'), 'the sheet offers to move the add-on that must move too');
  const why = await refusal.locator('[data-blocked-message]').innerText();
  if (!why.includes(HELD.name)) throw new Refused(`the refusal names ${HELD.name}: ${why}`);
  if ((await sheet.locator('[data-upgrade-press]').count()) !== 0) throw new Refused('nothing is filed before the move was previewed');
  await refusal.locator('[data-fix-press]').click();
  const said = sheet.locator('[data-plan-section="addons"]');
  await expectVisible(said, 'the way out draws a plan');
  const lines = await said.innerText();
  for (const line of [`Attach ${ADD_ON}`, `Move ${HELD.name} ${HELD.version}`])
    if (!lines.includes(line)) throw new Refused(`the plan says "${line}", it says "${lines}"`);
  const filed = there.waitForResponse(
    (r) => r.request().method() === 'POST' && !r.url().includes('dryRun') && new URL(r.url()).pathname.endsWith('/upgrade'),
  );
  await sheet.locator('[data-upgrade-press]').click();
  const answer = await filed;
  if (answer.status() !== 200) throw new Refused(`Add files both — the api answered ${answer.status()} ${await answer.text()}`);
  const held = await addOnsHeld(there);
  if (!held.some((one) => one.name === ADD_ON)) throw new Refused(`the factory's record has ${ADD_ON}`);
  if (!held.some((one) => one.name === HELD.name && one.version !== HELD.version)) throw new Refused(`and ${HELD.name} moved`);
  await idle(there);
}

export default {
  /**
   * An add-on's page lists every factory with its press. Add on a factory made from sdlc opens the sheet, which asks the api's real dry
   * run and draws what it attaches; its press files the plan's digest, and the row turns to Remove with the version it holds. Remove does
   * the same the other way and the row is back to Add. On a hand-made factory the api refuses, and the sheet shows its words, no press.
   * On a factory whose other add-on is behind, the sheet names it, previews with it, and files the add and the move together.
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
      await plantBehind(refused, version, volumes);
      await movedWith(page, refused);
    } finally {
      await refused?.close();
      dropStoredFactory(EXTENDED);
      dropStoredFactory(HAND_MADE);
      dropStoredFactory(BEHIND);
      for (const name of [EXTENDED, HAND_MADE, BEHIND]) fs.rmSync(path.join(store!, 'factories', name), { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
