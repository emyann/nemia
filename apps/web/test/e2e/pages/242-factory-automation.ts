import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { heldWrite, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FACTORIES, FOLDER, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { fireWord } from '../../../src/lib/schedules.ts';
import { cronWords } from '../../../src/lib/triggers.ts';
import { OUT, photographing, store, storeFactory, storedFactory } from '../world.ts';

/** The factory the page schedules a workflow in, and the workflow attached to it that it schedules. */
const FACTORY = FACTORIES.hiring.name;
const WORKFLOW = WORKFLOWS.good.name;
/** A factory the seed gives no schedule. */
const NONE = FACTORIES.bare;
/** Once a year, on the first of January at 9 in UTC: no fire falls between the page's write and its end, so the tick starts nothing. */
const CRON = '0 9 1 1 *';
const BRIEF = 'Sweep the year: what the factory left behind.';
/** The labels of the trigger the page adds. */
const LABELS = 'e2e=automation';

/** The next fire of CRON after `now`, as the api answers it. */
function nextFire(now: number) {
  const year = new Date(now).getUTCFullYear();
  const thisYear = Date.UTC(year, 0, 1, 9);
  return new Date(thisYear > now ? thisYear : Date.UTC(year + 1, 0, 1, 9)).toISOString();
}

/** The latest fire of CRON at or before `now`: the one the listing says a kept refusal of is still standing. */
function latestFire(now: number) {
  const year = new Date(now).getUTCFullYear();
  const thisYear = Date.UTC(year, 0, 1, 9);
  return new Date(thisYear <= now ? thisYear : Date.UTC(year - 1, 0, 1, 9)).toISOString();
}

/** Go to `factory`'s settings page and wait for it to settle. */
async function settingsOf(page: Page, factory: string) {
  await page.goto(new URL(`/factories/${factory}/settings?tab=automation`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** How many times its size the line of the next run is pictured at, so the gap between a far fire's year and its hour is judged by eye. */
const ENLARGED = 3;

/**
 * Pictures the line of the next run by itself, named factory-automation-next and its theme: its label and `next`'s words, drawn
 * `ENLARGED` times their size by a transform on their list, which lays no text out again, with the room it takes under it, and
 * taken back after the shot. Only when the page is pictured: nothing is touched otherwise.
 */
async function photographNext(page: Page, next: Locator) {
  if (!photographing) return;
  const list = next.locator('xpath=..');
  await list.scrollIntoViewIfNeeded();
  const style = await list.getAttribute('style');
  await list.evaluate((el, by) => {
    (el as HTMLElement).style.transformOrigin = 'top left';
    (el as HTMLElement).style.transform = `scale(${by})`;
    (el as HTMLElement).style.marginBottom = `${(el as HTMLElement).offsetHeight * (by - 1)}px`;
  }, ENLARGED);
  try {
    const clip = await next.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const [label, words] = [el.previousElementSibling!.getBoundingClientRect(), range.getBoundingClientRect()];
      const [left, top] = [Math.floor(label.left) - 16, Math.floor(Math.min(label.top, words.top)) - 16];
      const right = Math.min(window.innerWidth, Math.ceil(words.right) + 16);
      return { x: left, y: top, width: right - left, height: Math.ceil(Math.max(label.bottom, words.bottom)) + 16 - top };
    });
    await photograph(page, path.join(OUT, `factory-automation-next-${await themeOf(page)}.png`), { clip });
  } finally {
    await list.evaluate((el, was) => (was === null ? el.removeAttribute('style') : el.setAttribute('style', was)), style);
  }
}

/**
 * The scheduled factory's Schedules card, where its schedule is a trigger of the time kind: its cron in words, its workflow and brief, who
 * keeps it, the next fire as the api answers it and as `fireWord` writes it, and the last run, a link to the run's page; no refusal,
 * since the kept try started its run.
 */
async function expectScheduled(page: Page) {
  const card = page.locator('[data-automation="schedules"]');
  await expectVisible(card.getByRole('heading', { name: /^Schedules/ }), 'the settings page draws the Schedules card');
  const row = card.locator(`[data-factory-schedule="${WORKFLOW}"]`);
  await expectVisible(row, `its time trigger ${WORKFLOW} draws its schedule`);
  await expectVisible(row.getByText(CRON, { exact: true }), 'the row says its cron');
  await expectVisible(row.getByText(cronWords(CRON, 'UTC'), { exact: true }), 'in words, with the time zone it is read in');
  await expectVisible(row.getByText(BRIEF, { exact: true }), 'and what each run is asked');
  const next = nextFire(Date.now());
  const shown = await row.locator('[data-schedule-next]').getAttribute('title');
  if (shown !== next) throw new Refused(`the next run is the cron's next fire, ${next} — the row says ${JSON.stringify(shown)}`);
  const timeZone = await page.evaluate(() => new Intl.DateTimeFormat().resolvedOptions().timeZone);
  const words = fireWord(new Date(next), new Date(), timeZone);
  const said = await row.locator('[data-schedule-next]').textContent();
  if (said !== words) throw new Refused(`the next run reads as the board writes a far fire, ${words} — it reads ${JSON.stringify(said)}`);
  const last = row.locator('[data-schedule-last]').getByRole('link', { name: FOLDER.id });
  await expectVisible(last, 'the last run is a link named by the run');
  const href = await last.getAttribute('href');
  if (href !== `/runs/${FOLDER.id}`) throw new Refused(`the last run links to its page, /runs/${FOLDER.id} — it links to ${href}`);
  await expectCount(row.locator('[data-schedule-refused]'), 0, 'a fire that started its run says no refusal');
  await expectVisible(row.getByRole('button', { name: `Actions on ${WORKFLOW}` }), 'and the menu that takes it back');
  await settled(page);
  await photograph(page, path.join(OUT, `factory-automation-scheduled-${await themeOf(page)}.png`), { fullPage: true });
  await photographNext(page, row.locator('[data-schedule-next]'));
  await last.click();
  await page.waitForURL((url) => url.pathname === `/runs/${FOLDER.id}`);
  await idle(page);
}

/** The Schedules card of a factory with no schedule: it says so, and tells no command to type. */
async function expectNone(page: Page) {
  await settingsOf(page, NONE);
  const card = page.locator('[data-automation="schedules"]');
  await expectVisible(card.locator('[data-no-schedules]'), 'a factory with no schedule says it has none');
  await expectCount(card.locator('code'), 0, 'and tells no command to type');
  await expectVisible(card.getByRole('button', { name: 'Add a schedule' }), 'and offers to add one');
  await settled(page);
  await photograph(page, path.join(OUT, `factory-automation-none-${await themeOf(page)}.png`), { fullPage: true });
}

/**
 * The time trigger of a schedule whose latest fire the package refused, its workflow detached by hand from the factory's file: the refusal,
 * in the package's words, in the failure ink, and no last run, since the fire started none.
 */
async function expectRefused(page: Page, why: string) {
  await settingsOf(page, FACTORY);
  const row = page.locator(`[data-factory-schedule="${WORKFLOW}"]`);
  const alert = row.locator('[data-schedule-refused]');
  await expectVisible(alert, 'a refused fire says so');
  const said = await alert.textContent();
  if (said !== `Last start refused: ${why}`)
    throw new Refused(`the refusal reads whole, in the words the tick kept — it reads ${JSON.stringify(said)}`);
  await expectCount(row.locator('[data-schedule-last]'), 0, 'a refused fire is no last run');
  await settled(page);
  await photograph(page, path.join(OUT, `factory-automation-refused-${await themeOf(page)}.png`), { fullPage: true });
}

/**
 * Detach WORKFLOW from FACTORY by hand, keeping its schedule, and keep the tick's refusal of the cron's latest fire, in the words the
 * package refuses such a start with. Returns those words.
 */
function refuseLatest(factoryName: string, factory: Record<string, unknown>, schedule: object, tries: string) {
  const workflows = (factory.workflows as string[]).filter((w) => w !== WORKFLOW).sort();
  const offers = workflows.length ? `it offers: ${workflows.join(', ')}` : 'it offers none yet';
  const attach = `nemia edit factories/${FACTORY}`;
  const why = `${WORKFLOW}: the factory ${FACTORY} does not offer this workflow — ${offers}. Attach it: ${attach}. Nothing was started.`;
  storeFactory(factoryName, `${JSON.stringify({ ...factory, workflows, schedules: { [WORKFLOW]: schedule } }, null, 2)}\n`);
  const kept = { due: latestFire(Date.now()), at: new Date().toISOString(), why, refused: true };
  fs.writeFileSync(path.join(tries, FACTORY, `${WORKFLOW}.json`), `${JSON.stringify(kept, null, 2)}\n`);
  return why;
}

/** The Add dialog that `name` opens, once it is open. */
const dialog = (page: Page) => page.getByRole('dialog');

/** Picks `option` in the select labelled `label` of the open dialog. */
async function pick(page: Page, label: RegExp, option: string) {
  await dialog(page).getByRole('button', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Removes the row's own through its ⋯ menu, `name` being the label of that menu. */
async function removeThrough(page: Page, name: string) {
  await page.getByRole('button', { name: `Actions on ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
}

/**
 * The card's own proof: a trigger added through the dialog shows as a row (its labels as chips, what it starts, kept by this factory,
 * idle), then taken back, its menu button waiting while the removal is out; a schedule added through the dialog shows its cron in words
 * and its next fire, then taken back, and the empty line is back.
 */
async function addAndRemove(page: Page) {
  await settingsOf(page, FACTORY);
  const triggers = page.locator('[data-automation="triggers"]');
  const schedules = page.locator('[data-automation="schedules"]');
  await expectCount(triggers.locator('[data-factory-trigger]'), 0, 'the hiring factory has no card trigger to begin with');
  await expectVisible(schedules.locator('[data-no-schedules]'), 'and no schedule');
  await triggers.getByRole('button', { name: 'Add a trigger' }).click();
  await dialog(page).getByRole('textbox', { name: 'Labels' }).fill(LABELS);
  await pick(page, /Starts/, WORKFLOW);
  await photograph(page, path.join(OUT, `factory-automation-add-trigger-${await themeOf(page)}.png`));
  await dialog(page).getByRole('button', { name: 'Add', exact: true }).click();
  const added = triggers.locator(`[data-factory-trigger="${WORKFLOW}-cards"]`);
  await expectVisible(added, 'the trigger the board named for its workflow is a row');
  await expectVisible(added.getByText(LABELS, { exact: true }), 'with its labels as a chip');
  await expectVisible(added.getByRole('link', { name: WORKFLOW, exact: true }), 'and the workflow it starts, linked');
  await expectVisible(added.getByText('This factory', { exact: true }), 'kept by this factory');
  await expectVisible(added.locator('[data-trigger-now="idle"]'), 'and idle');
  const release = await heldWrite(page, 'DELETE', `/api/namespaces/${FACTORY}/triggers/${WORKFLOW}-cards`);
  await removeThrough(page, `${WORKFLOW}-cards`);
  const more = added.getByRole('button', { name: `Actions on ${WORKFLOW}-cards` });
  await expectVisible(more.locator('[data-pending]'), "while its removal is out, the row's menu button waits");
  await expectCount(page.getByRole('menu'), 0, 'its menu closed');
  await more.click({ force: true });
  await expectCount(page.getByRole('menu'), 0, 'and it opens no menu');
  release();
  await expectCount(triggers.locator('[data-factory-trigger]'), 0, 'a trigger removed is gone');
  await expectVisible(triggers.locator('[data-no-triggers]'), 'and its empty line is back');
  await schedules.getByRole('button', { name: 'Add a schedule' }).click();
  await pick(page, /Workflow/, WORKFLOW);
  await dialog(page).getByRole('textbox', { name: 'When (cron)' }).fill(CRON);
  await dialog(page).getByRole('textbox', { name: 'Brief' }).fill(BRIEF);
  await dialog(page).getByRole('button', { name: 'Add', exact: true }).click();
  const row = schedules.locator(`[data-factory-schedule="${WORKFLOW}"]`);
  await expectVisible(row.getByText(cronWords(CRON), { exact: true }), 'the schedule added says its cron in words');
  const shown = await row.locator('[data-schedule-next]').getAttribute('title');
  if (shown !== nextFire(Date.now()))
    throw new Refused(`its next fire is the cron's, ${nextFire(Date.now())} — it says ${JSON.stringify(shown)}`);
  await removeThrough(page, WORKFLOW);
  await expectCount(schedules.locator('[data-factory-schedule]'), 0, 'a schedule removed is gone');
  await expectVisible(schedules.locator('[data-no-schedules]'), 'and its empty line is back');
}

export default {
  /**
   * A factory's Automation tab. On FACTORIES' `hiring`, a trigger is added through the dialog and taken back, then a schedule, each shown
   * as a row and then gone. Then the page writes a schedule of the workflow attached to it into the factory's file, as `nemia apply -f
   * schedule.yaml -n <factory>` writes it, and the tick's kept try of it, naming FOLDER's run as the run its last fire started: the
   * Schedules card says the cron in words, the brief, the next fire and the last run, a link to its page. A factory with no schedule says
   * so, with no command to type. Then the workflow is detached by hand and the kept try is the tick's refusal of the latest fire: its row
   * says it, whole. The factory's file and the kept try are taken back whatever happens.
   */
  name: 'factory-automation',
  route: '/',
  expect: async (page) => {
    const factoryName = FACTORY;
    const tries = path.join(store!, 'schedules');
    const factoryText = storedFactory(factoryName);
    if (fs.existsSync(tries)) throw new Refused(`the seed keeps no schedule's try — ${tries} is there`);
    const since = new Date().toISOString();
    const factory = JSON.parse(factoryText) as Record<string, unknown>;
    const schedule = { cron: CRON, brief: BRIEF, tz: 'UTC', since };
    try {
      await addAndRemove(page);
      storeFactory(factoryName, factoryText);
      storeFactory(factoryName, `${JSON.stringify({ ...factory, schedules: { [WORKFLOW]: schedule } }, null, 2)}\n`);
      fs.mkdirSync(path.join(tries, FACTORY), { recursive: true });
      const kept = { due: '2026-01-01T09:00:00.000Z', at: '2026-01-01T09:00:03.000Z', run: FOLDER.id };
      fs.writeFileSync(path.join(tries, FACTORY, `${WORKFLOW}.json`), `${JSON.stringify(kept, null, 2)}\n`);
      await settingsOf(page, FACTORY);
      await expectScheduled(page);
      await expectNone(page);
      await expectRefused(page, refuseLatest(factoryName, factory, schedule, tries));
    } finally {
      storeFactory(factoryName, factoryText);
      fs.rmSync(tries, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
