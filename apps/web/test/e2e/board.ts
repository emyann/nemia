/** What several pages of the e2e look for or do on the board, beyond checks.ts: the menu, a next visit, a page's files and markdown. */
import fs from 'node:fs';
import path from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from 'playwright';
import {
  atRest,
  expectCount,
  expectNone,
  expectTexts,
  expectUncut,
  expectVisible,
  facesLoaded,
  type Finding,
  idle,
  Refused,
  refusedBy,
  said,
  settled,
  WAIT_MS,
  watch,
} from './checks.ts';
import { type FactoryCommands, type FactoryList, LIST_PAGE, type RunList } from 'objects';
import { FINISHED_SELECTOR, FINISHED_SIZE, finishedOf, OPEN_SELECTOR, openOf, rowsOf } from '../../src/lib/api/runs.ts';
import { judged } from '../../src/lib/api/judged.ts';
import { factoryViewOf } from '../../src/lib/api/factories.ts';
import { instantWhole, instantWords } from 'ui/facts/instant';
import { attachedFiles, attachedRun, DIAMOND } from './seed.ts';
import { measure } from './contrast.ts';
import { bearer, seated } from './served.ts';
import {
  API,
  dropStoredUngranted,
  measuring,
  photographing,
  store,
  storedMarker,
  taskJournalDropped,
  taskJournalWritten,
} from './world.ts';
export { refusal } from '../../.storybook/fixtures/refusal.ts';

/**
 * The harness's own folder in the store (`CLAUDE_CONFIG_DIR`) as it stands, and a call that puts it back. Reading a state starts a
 * short-lived harness session, which writes its own files there — its config, a backup of it, its credentials, its cache of the servers
 * that need a sign-in — none of them the page's subject and none of them the store's seed: the page takes them back itself rather than
 * the e2e's leftover watch being told to ignore a folder another page asserts on.
 * @param dir The folder the harness writes: the store's `claude` by default, or a named factory's own harness folder.
 */
export function harnessFolder(dir: string = path.join(store!, 'claude')) {
  const was = new Map<string, Buffer>();
  const filesIn = () => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }) : []);
  for (const rel of filesIn()) {
    const file = path.join(dir, rel);
    if (fs.statSync(file).isFile()) was.set(rel, fs.readFileSync(file));
  }
  return (() => {
    for (const rel of filesIn()) {
      const file = path.join(dir, rel);
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) continue;
      const bytes = was.get(rel);
      if (bytes === undefined) fs.rmSync(file);
      else if (!bytes.equals(fs.readFileSync(file))) fs.writeFileSync(file, bytes);
    }
  }) satisfies () => void;
}
/** The two tabs of the Runs page, by the section each opens, and the words each says after its count. */
const RUNS_TABS = { 'in-flight': 'In flight', finished: 'Finished' } as const;

/** The tab of the Runs page that opens the section `name`: it says its count, `data-count-chip`, open or closed. */
export const runsTabOf = (page: Page, name: keyof typeof RUNS_TABS) =>
  page.locator('[data-runs-page]').getByRole('tab', { name: new RegExp(`^\\d+ ?${RUNS_TABS[name]}$`) }) satisfies Locator;

/** The count the tab of the section `name` says. */
export const runsTabCount = async (page: Page, name: keyof typeof RUNS_TABS) =>
  Number(await runsTabOf(page, name).getAttribute('data-count-chip'));

/**
 * The section `name` of the Runs page, its tab pressed where the other is open, the other's section gone and its own at rest: a tab's
 * panel stands 12 pixels off its place for a moment before it slides in, so a box measured or a pointer rested before then is off by them.
 */
export async function openRunsTab(page: Page, name: keyof typeof RUNS_TABS) {
  const tab = runsTabOf(page, name);
  await expectVisible(tab, `the Runs page has its tab ${RUNS_TABS[name]}`);
  if ((await tab.getAttribute('aria-selected')) !== 'true') await press(tab, `the tab ${RUNS_TABS[name]}`);
  const other = name === 'finished' ? 'in-flight' : 'finished';
  await expectVisible(page.locator(`section[data-section="${name}"]`), `${RUNS_TABS[name]} pressed, its runs are drawn`);
  await expectCount(page.locator(`section[data-section="${other}"]`), 0, `and ${RUNS_TABS[other]} is closed`);
  const opened = page.locator(`section[data-section="${name}"]`);
  await atRest(opened, `${RUNS_TABS[name]} has slid into its place`);
  return opened;
}

/** The sidebar: docked or folded at the left of a window not narrow, or the narrow screen's drawer. */
export const sidebarOf = (page: Page) => page.locator('aside[data-sidebar], [aria-label="Places"]') satisfies Locator;

/**
 * The store line of the sidebar named `name` (Home, Waiting, Library, Files or Stats), by its id, docked or folded, whatever its badge
 * adds.
 */
export const storeLineOf = (page: Page, name: string) =>
  sidebarOf(page).locator(`a[data-sidebar-line="${name.toLowerCase()}"]`) satisfies Locator;

/** The store line the sidebar lights: the page's own, one at most on every page of the board. */
export const litOf = (page: Page) => sidebarOf(page).locator('a[data-sidebar-line][aria-current="page"]') satisfies Locator;

/** The line of the factory `name` in the sidebar, whose press opens its Runs. */
export const factoryLineOf = (page: Page, name: string) => sidebarOf(page).locator(`a[data-sidebar-factory="${name}"]`) satisfies Locator;

/** The place of the open factory named `name` (Runs, Inbox, Proposals, Workflows, Agents or Skills), a line on its hairline. */
export const sidebarPlaceOf = (page: Page, name: string) =>
  sidebarOf(page).locator(`a[data-sidebar-place="${name.toLowerCase()}"]`) satisfies Locator;

/** The place of the open factory the sidebar lights: the one the page sits at. */
export const sidebarPlaceLitOf = (page: Page) => sidebarOf(page).locator('a[data-sidebar-place][aria-current="page"]') satisfies Locator;

/** The control at the end of the open factory's line, which opens its Settings. */
export const settingsOf = (page: Page) => sidebarOf(page).locator('a[data-sidebar-settings]') satisfies Locator;

/** The account block at the sidebar's foot, which opens the menu of Settings, Setup, Tokens, Roles and Audit log. */
export const accountOf = (page: Page) => sidebarOf(page).locator('[data-sidebar-account]') satisfies Locator;

/** The account block lit: the page is one of the Settings tabs. */
export const accountLitOf = (page: Page) => sidebarOf(page).locator('[data-sidebar-account="lit"]') satisfies Locator;

/**
 * The frame's strip of tabs named `place`, under the page's head and above the page.
 * @param page The page.
 * @param place The strip's name: Settings or Library.
 */
export const frameTabsOf = (page: Page, place: string) => page.getByRole('tablist', { name: place, exact: true }) satisfies Locator;

/**
 * A level of a deep page's trail, by its name: a link up to that level's page, or the page itself, the last.
 * @param page The page whose head draws the trail.
 * @param name The level's name.
 */
export const trailLevel = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Where you are' }).getByRole('link', { name, exact: true }) satisfies Locator;

/** The page's head, one line over the page's column. */
export const topBarOf = (page: Page) => page.locator('header[data-frame-header]') satisfies Locator;

/** The machine bar at the window's foot. */
export const machineBarOf = (page: Page) => page.locator('footer[data-machine-bar]') satisfies Locator;

/** The Start a run at the right of a factory's Runs page head, which opens the start of a run in the frame's side sheet. */
export const startOf = (page: Page) => topBarOf(page).getByRole('button', { name: 'Start a run' }) satisfies Locator;

/** The machine bar's line, which opens the machine's gauges in the frame's side sheet. */
export const gaugesButtonOf = (page: Page) => machineBarOf(page).locator('button[data-gauges-button]') satisfies Locator;

/**
 * Presses `part` once it is at rest (`atRest`): how every helper here that presses does it.
 * @param part The one part to press.
 * @param what What it is, for the refusal.
 */
async function press(part: Locator, what: string) {
  await atRest(part, `${what} comes to rest before it is pressed`);
  await part.click();
}

/**
 * Presses `trigger` unless what it opens is open, read once the trigger is at rest. The press is aimed at the trigger only while it says
 * closed: one that opened between the read and the press is left open, and is no failure. What is not held is a trigger that opens by
 * itself while Playwright, having found it closed, puts the pointer down.
 * @param trigger The button that says by `aria-expanded` whether what it opens is open.
 * @param what What it is, for the refusal.
 */
async function pressOpen(trigger: Locator, what: string) {
  await atRest(trigger, `${what} comes to rest before it is pressed`);
  const isOpen = async () => (await trigger.getAttribute('aria-expanded')) === 'true';
  if (await isOpen()) return;
  try {
    await trigger.and(trigger.page().locator(':not([aria-expanded="true"])')).click({ timeout: WAIT_MS });
  } catch (err) {
    if (!(await isOpen())) throw err;
  }
}

/** Opens the machine's gauges in the frame's side sheet, unless they are open, and returns the bar at rest. */
export async function gaugesOf(page: Page) {
  const bar = page.locator('aside[data-bar="gauges"]');
  await pressOpen(gaugesButtonOf(page), "the machine bar's line");
  await expectVisible(bar, 'the machine bar opens the gauges in the side sheet');
  await atRest(bar, 'the gauges come to rest in the side sheet');
  return bar;
}

/**
 * Opens the kit's Select `select`, its root as the page marks it, picks the option said `word` among its options, and waits for its
 * menu to leave the page, so the next Select opened finds its own menu alone.
 * @param page The page the Select's options open over.
 * @param select The Select's root.
 * @param word The option's words.
 */
export async function pickIn(page: Page, select: Locator, word: string) {
  await press(select.locator('[data-slot="select-trigger"]'), 'the Select');
  const menu = page.locator('[data-slot="select-popover"]');
  await press(menu.getByRole('option', { name: word, exact: true }), `the option ${word}`);
  await menu.waitFor({ state: 'detached' });
}

/**
 * The words of the option the kit's Select `select` holds picked, `''` while it holds none.
 * @param select The Select's root.
 */
export async function heldIn(select: Locator) {
  if ((await select.locator('[data-slot="select-trigger"]').getAttribute('data-populated')) === null) return '';
  return ((await select.locator('[data-slot="select-value"]').textContent()) ?? '').trim();
}

/**
 * Another visit to `page`'s address in the same browser, so what this browser kept, checked by `check` and
 * watched as the page itself is. A page of its own rather than a reload: a reload cuts off an in-flight
 * refetch, which the watch would rightly count as a failed request.
 */
export async function nextVisit(page: Page, check: (again: Page) => Promise<void>) {
  const again = await page.context().newPage();
  try {
    const { problems } = watch(again);
    await again.goto(page.url(), { waitUntil: 'load' });
    await idle(again);
    await check(again);
    await idle(again);
    const seen = problems();
    if (seen.length)
      throw new Refused(`no console error and no failed request on the next visit — ${seen.length} seen:\n    ${seen.join('\n    ')}`);
  } finally {
    await again.close();
  }
}

/**
 * A list of the runs read from Node in `page`'s browser context, under its token, and answered: the e2e's api takes a pass of the run
 * controller before it answers one, after every pass in flight (`served-api.ts`), so the store as it is when this is called is what
 * every list reads from then on. Read outside the page, so the page's watch sees none of it.
 * @param page The page whose context the list is read in.
 */
export async function passTaken(page: Page) {
  const answer = await page.request.get(new URL('/api/runs', page.url()).href);
  if (!answer.ok()) throw new Refused(`the list of the runs, read for a pass of the run controller, answers ${answer.status()}`);
}

/**
 * One line appended to the workflow feed, `$store/feed.jsonl`, in the shape the package's tick writes it (`FeedLine`:
 * `{ at, run, step?, word }`): for a page that edits the store by hand, where no tick runs to say so, and a board that reads the feed must
 * see the edit. `word` is what `wf get runs` says of the step after the edit — or of the run, given no step. A report and never an input,
 * as the package's own lines are: the api reads the feed only to stream it, so a line left behind changes no page after this one.
 */
export function fed(run: string, word: string): void;
export function fed(run: string, step: string, word: string): void;
export function fed(run: string, ...said: [string] | [string, string]) {
  const [step, word] = said.length === 2 ? said : [undefined, said[0]];
  const line = { at: new Date().toISOString(), run, ...(step !== undefined ? { step } : {}), word };
  fs.appendFileSync(path.join(store!, 'feed.jsonl'), `${JSON.stringify(line)}\n`);
}

/**
 * One daemon's line appended to the workflow feed, in the shape the package writes it once a daemon has taken the store (`DaemonLine`:
 * `{ at, daemon, word }`, the pid and `daemon started`): for a page that writes a `daemon.json` by hand, where no daemon runs to say so,
 * and a board that must see it on the feed rather than on the fallback a minute later. A report and never an input, as `fed`'s lines are.
 */
export function fedDaemon(pid: number = process.pid) {
  const line = { at: new Date().toISOString(), daemon: pid, word: 'daemon started' };
  fs.appendFileSync(path.join(store!, 'feed.jsonl'), `${JSON.stringify(line)}\n`);
}

/** When the run DIAMOND calls off was cancelled, as `wf cancel` wrote it beside its record. */
export const cancelledAt = () => (storedMarker(DIAMOND.cancelled.id, 'cancelled') ?? '').trim();

/** The frame's bar, in its side sheet, while it shows the step `step` of the run `run`, found by the address it carries (`data-bar`). */
export const stepBar = (page: Page, run: string, step: string) => page.locator(`aside[data-bar="step:${run}/${step}"]`) satisfies Locator;

/**
 * The page a bar shows, opened by its Open.
 * @param bar The bar.
 */
export async function openFromBar(bar: Locator) {
  await press(bar.getByRole('link', { name: 'Open', exact: true }), "the bar's Open");
}

/**
 * The Time cell's button of `row` — or the Cost cell's, by `cell` — reached by the table's own arrow keys from the row: the keyboard
 * alone, which is what makes the focus a visible one and so opens the preview — React Aria opens a tooltip on focus only where the focus
 * came from the keyboard. It waits for no rest: a key reaches what holds the focus wherever it stands. `where` names the table the row
 * is in, for the refusal.
 */
export async function reachClock(page: Page, row: Locator, where: string, cell: 'clock' | 'cost' = 'clock') {
  const button = row.locator(`[data-${cell}] button`);
  await row.scrollIntoViewIfNeeded();
  await row.focus();
  const elsewhere = () => button.evaluate((found) => found !== document.activeElement);
  for (let at = 0; at < 14 && (await elsewhere()); at += 1) await page.keyboard.press('ArrowRight');
  if (await elsewhere()) throw new Refused(`the arrow keys reach the ${cell} cell's button along a ${where} row — they do not`);
  return button;
}

/** The theme a page is in, as its browser prefers it: what names a photograph taken beside the visit's own. */
export const themeOf = (page: Page) =>
  page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) satisfies Promise<string>;

/**
 * Takes a picture of a page or of what a locator finds into `file`, with every CSS animation stilled for the shot and played again after
 * it: an agent's face, which moves at all times, is drawn at rest with its eyes open, the same in every run. `fullPage` as Playwright's,
 * but a page taller than its window is taken in a window as tall as the page (`grownToPage`), so its sticky header and footer and its fixed
 * sidebar are drawn once, where a person sees them, never where the window was; the window and the scroll are put back after the shot,
 * whether it was taken or refused. A page that fits its window, and a locator, are taken as Playwright takes them; `clip` takes that
 * part of a page's window alone.
 * Takes none, and writes nothing, unless the page being visited is pictured (`photographing`) or the picture is taken `always`: a
 * failure's. While the run measures (`measuring`), writes the text pairs of what it pictured beside the picture, as
 * `<file>.contrast.json`; never for a failure's.
 */
export async function photograph(
  target: Page | Locator,
  file: string,
  {
    always = false,
    ...options
  }: { fullPage?: boolean; always?: boolean; clip?: { x: number; y: number; width: number; height: number } } = {},
) {
  if (!photographing && !always) return;
  const putBack = options.fullPage && 'viewportSize' in target ? await grownToPage(target, file) : undefined;
  try {
    await target.screenshot({ ...options, path: file, animations: 'disabled' });
    if (measuring && !always) fs.writeFileSync(`${file}.contrast.json`, `${JSON.stringify(await measure(target))}\n`);
  } finally {
    await putBack?.();
  }
}

/** The tallest window a picture is taken in: Chromium draws no texture taller, and a page past it is taken as Playwright takes it. */
const TALLEST_WINDOW = 16_384;

/** The page's column, the one thing of the frame that scrolls: the window itself never does. */
const COLUMN = 'main[data-frame-page]';

/** How tall `page`'s document is, measured as Playwright measures a full-page picture, with what its column holds past its window. */
const pageHeight = (page: Page) =>
  page.evaluate((column) => {
    const { body, documentElement: root } = document;
    const over = Math.max(0, (document.querySelector(column)?.scrollHeight ?? 0) - (document.querySelector(column)?.clientHeight ?? 0));
    return (
      Math.max(body.scrollHeight, root.scrollHeight, body.offsetHeight, root.offsetHeight, body.clientHeight, root.clientHeight) + over
    );
  }, COLUMN) satisfies Promise<number>;

/** Scrolls `page`'s column to `to` pixels from its top (to its end where `to` is `'end'`). */
export const scrollFrame = (page: Page, to: number | 'end') =>
  page.evaluate(
    ([column, at]) => {
      const main = document.querySelector(column as string);
      if (main) main.scrollTop = at === 'end' ? main.scrollHeight : at;
    },
    [COLUMN, to] as const,
  );

/** How far `page`'s column is scrolled from its top. */
export const frameScrolled = (page: Page) => page.evaluate((column) => document.querySelector(column)?.scrollTop ?? 0, COLUMN);

/**
 * How many pixels `page`'s width runs past its window: the larger of the root's and the column's, which scrolls sideways in its place.
 * It is read two frames on (`twoFrames`): a window just resized still holds the layout of its old width, a sidebar docked in it, until
 * the board has heard its media queries change and drawn again.
 * @param page The page measured.
 */
export async function widthPast(page: Page) {
  await twoFrames(page);
  return page.evaluate((column) => {
    const main = document.querySelector(column);
    return Math.max(
      0,
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main ? main.scrollWidth - main.clientWidth : 0,
    );
  }, COLUMN);
}

/** The page `from` is on, opened in a window of `browser` in the same theme, `scale` times as fine, once its reads are answered. */
export async function sameIn(browser: Browser, from: Page, width: number, height: number, scale = 1) {
  const theme = await themeOf(from);
  const context = await browser.newContext({
    colorScheme: theme,
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  });
  await seated(context, from.url());
  const page = await context.newPage();
  await page.goto(from.url(), { waitUntil: 'load' });
  await facesLoaded(page);
  await idle(page);
  return page;
}

/** Resolves once `page` has drawn two more frames: what a resize or a scroll changes is laid out and painted. */
const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/**
 * Grows `page`'s window to the height of its document, measured again after each growth until it holds still (three tries at most: a
 * part as tall as the window grows with it), and waits for the floor to settle. Resolves with what puts the window's size and the scroll
 * back, or with nothing, having changed nothing, when the page fits its window, has none, or is taller than `TALLEST_WINDOW`: that last
 * is said on the log with `file`'s name, since its picture shows the frame where the window was.
 */
async function grownToPage(page: Page, file: string) {
  const size = page.viewportSize();
  let height = await pageHeight(page);
  if (!size || height <= size.height) return undefined;
  if (height > TALLEST_WINDOW) {
    console.log(
      `e2e: ${path.basename(file)} is taken in its own window: its page is ${height} px tall, over the ${TALLEST_WINDOW} px a window can be`,
    );
    return undefined;
  }
  const scrolled = await frameScrolled(page);
  const putBack = async () => {
    await page.setViewportSize(size);
    await scrollFrame(page, scrolled);
    await twoFrames(page);
  };
  try {
    for (let tries = 0; tries < 3 && height !== page.viewportSize()?.height; tries++) {
      await page.setViewportSize({ width: size.width, height: Math.min(height, TALLEST_WINDOW) });
      await twoFrames(page);
      height = await pageHeight(page);
    }
    await settled(page);
  } catch (err) {
    await putBack();
    throw err;
  }
  return putBack;
}

/** A face's idle loops, as Blobatar's stylesheet names them: it breathes, bobs, blinks and glances. */
const IDLE_LOOPS = ['mo-breathe', 'mo-bob', 'mo-blink', 'mo-saccade'];

/** What the face `face` (a selector for its drawing) shows of its life: its root's classes, its `--mo-amp`, and its idle loops running. */
const lifeOf = (page: Page, face: string) =>
  page.evaluate(
    ({ face, loops }) => {
      const svg = document.querySelector(face);
      const root = svg?.querySelector('.mo-root');
      if (!svg || !root) return null;
      const running = svg
        .getAnimations({ subtree: true })
        .filter((a): a is CSSAnimation => a instanceof CSSAnimation && a.playState === 'running')
        .map((a) => a.animationName)
        .filter((name) => loops.includes(name));
      return {
        classes: root.getAttribute('class') ?? '',
        amp: getComputedStyle(root).getPropertyValue('--mo-amp').trim(),
        running: [...new Set(running)],
      };
    },
    { face, loops: IDLE_LOOPS },
  );

/** Waits until `ok` holds of the face's life, as `lifeOf` reads it; refuses with the last reading after `WAIT_MS`. */
async function waitForLife(page: Page, face: string, ok: 'alive' | 'still', assertion: string) {
  try {
    await page.waitForFunction(
      ({ face, ok, loops }) => {
        const svg = document.querySelector(face);
        const root = svg?.querySelector('.mo-root');
        if (!svg || !root) return false;
        const running = new Set(
          svg
            .getAnimations({ subtree: true })
            .filter((a) => a instanceof CSSAnimation && a.playState === 'running')
            .map((a) => (a as CSSAnimation).animationName),
        );
        if (ok === 'still') return loops.every((name) => !running.has(name));
        return (
          root.classList.contains('mo-always') &&
          getComputedStyle(root).getPropertyValue('--mo-amp').trim() === '1' &&
          running.has('mo-breathe') &&
          running.has('mo-blink')
        );
      },
      { face, ok, loops: IDLE_LOOPS },
      { timeout: WAIT_MS },
    );
  } catch {
    throw new Refused(`${assertion} — it shows ${JSON.stringify(await lifeOf(page, face))}`);
  }
}

/**
 * The face `face` (a selector for its drawing) is alive with nothing hovering it: Blobatar's `mo-always` on its root, awake (`--mo-amp` 1),
 * breathing and blinking with the pointer away from it. With reduced motion asked for, none of its idle loops runs; no longer asked, they
 * run again, without a reload. Leaves the pointer in the page's top-right corner and reduced motion not asked for.
 */
export async function expectAlive(page: Page, face: string, who: string) {
  await page.locator(face).scrollIntoViewIfNeeded();
  await page.mouse.move((page.viewportSize()?.width ?? 1280) - 5, 5, { steps: 4 });
  await waitForLife(page, face, 'alive', `${who}'s face moves with nothing hovering it`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await waitForLife(page, face, 'still', `with reduced motion asked for, ${who}'s face is still`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await waitForLife(page, face, 'alive', `once the person no longer asks, ${who}'s face moves again, without a reload`);
}

/**
 * The path of the Card's verbs the board sends, in whatever namespace: the cards filed into (no `name`), a card (`name`), or its `verb`
 * (`queue`, `unqueue`, `start`, `labels`) — as a pattern, since a card's namespace is its factory, `default` for none.
 */
export const cardsPath = (name?: string, verb?: string) =>
  new RegExp(
    `^/api/namespaces/[^/]+/cards${name === undefined ? '' : `/${encodeURIComponent(name)}`}${verb === undefined ? '' : `/${verb}`}$`,
  ) satisfies RegExp;

/** A folder's files, each name with its text: what a page that writes nothing leaves as it found. */
export const filesIn = (dir: string) =>
  fs
    .readdirSync(dir)
    .sort()
    .map((name) => [
      name,
      fs.statSync(path.join(dir, name)).isFile() ? fs.readFileSync(path.join(dir, name), 'utf8') : '(a folder)',
    ]) satisfies Array<[string, string]>;

/**
 * A text's markdown, rendered: its `##` a heading two levels down, an h4 — the page's own are h1 and h2 — or at `level` where the page
 * places the text's shallowest heading itself, and its list, a list.
 */
export async function expectRendered(
  body: Locator,
  text: { heading: string; items: readonly string[]; cells?: readonly string[]; code?: string },
  level = 4,
) {
  await expectVisible(body.getByRole('heading', { level, name: text.heading }), `its ## is a heading, an h${level} (${text.heading})`);
  await expectTexts(body.locator('ul > li'), text.items, `its list is a list (${text.items.join(' · ')})`);
  for (const cell of text.cells ?? [])
    await expectVisible(body.getByRole('cell', { name: cell, exact: true }), `its table is a table, with a cell ${cell}`);
  if (text.code)
    await expectVisible(
      body.locator('[data-language="bash"]', { hasText: text.code }),
      `its fenced block is the board's code block, in bash (${text.code})`,
    );
}

/** What the file reader's Keys hold, for a value compared by its words alone: the lists' commas and brackets and the spaces left out. */
const wordsOf = (text: string | null) => (text ?? '').replace(/[\s,[\]]/g, '');

/**
 * What a key means, as the api serves it, by key: a step's page answers a row for every key the package has, with its meaning.
 * @param page The page the e2e reads the api through.
 * @param api The address that answers `keys`, from the page's origin.
 */
export async function servedMeanings(page: Page, api: string) {
  const answered = await page.request.get(new URL(api, page.url()).href);
  if (!answered.ok()) throw new Refused(`GET ${api} answers the page's keys — it answered ${answered.status()}`);
  const { keys } = (await answered.json()) as { keys: Array<{ key: string; meaning: string }> };
  return Object.fromEntries(keys.map(({ key, meaning }) => [key, meaning]));
}

/**
 * A page's file reader holds a row only for each key its file sets, in `set`'s order and no other, each with its value and the meaning the
 * api serves on hover (its `title`, the markdown's code ticks taken off).
 * @param file The reader's section.
 * @param set What the file sets, by key, as the seed wrote it.
 * @param meanings What each key means, as the api serves it (`servedMeanings`, `CARD_KEY_MEANINGS`).
 */
export async function expectFileKeys(file: Locator, set: Readonly<Record<string, string>>, meanings: Readonly<Record<string, string>>) {
  const rows = file.locator('section[aria-label="Keys"] [data-key]');
  await expectCount(
    rows,
    Object.keys(set).length,
    `a row for each key the file sets (${Object.keys(set).join(', ')}) and none for another`,
  );
  const order = await rows.evaluateAll((all) => all.map((row) => row.getAttribute('data-key')));
  if (JSON.stringify(order) !== JSON.stringify(Object.keys(set)))
    throw new Refused(`the rows are the file's keys, in the package's order — ${Object.keys(set).join(', ')}, not ${order.join(', ')}`);
  for (const [key, value] of Object.entries(set)) {
    const row = file.locator(`[data-key="${key}"]`);
    const titled = row.locator('[role=rowheader] [title]');
    const shown = wordsOf(await row.locator('[data-value]').textContent());
    if (!shown.includes(wordsOf(value))) throw new Refused(`${key}'s value reads ${value} — it shows ${shown}`);
    const title = (await titled.count()) === 0 ? null : await titled.first().getAttribute('title');
    const meaning = meanings[key]?.replaceAll('`', '') ?? null;
    if (title !== meaning) throw new Refused(`${key} says what it means on hover, as the api does (${meaning}) — it says ${title}`);
  }
}

/**
 * Source: the file as written, frontmatter included, in place of what the page renders of it — and back.
 * @param file The page's file reader.
 * @param body The rendered body Source stands in for.
 * @param held Where the text is held, named in a refusal.
 * @param written The text as it is held: a file's bytes, or a card's text as the store keeps it.
 */
export async function expectSource(file: Locator, body: Locator, held: string, written: string) {
  const toggle = file.getByRole('button', { name: 'Source' });
  await press(toggle, 'Source');
  const source = file.locator('[data-source]');
  await expectVisible(source, 'Source shows the file as written');
  const shown = (await source.locator('[data-line]').allTextContents()).join('\n');
  const expected = written.endsWith('\n') ? written.slice(0, -1) : written;
  if (shown !== expected)
    throw new Refused(
      `Source is the file as written, frontmatter included, a line each — it shows ${JSON.stringify(shown)}, and ${held} holds ${JSON.stringify(written)}`,
    );
  await expectCount(file.locator('section[aria-label="Keys"]'), 0, 'in place of the rendered body and the keys');
  const read = file.getByRole('button', { name: 'Read' });
  await expectVisible(read, 'with the button now reading Read');
  await press(read, 'Read');
  await expectCount(source, 0, 'pressed again, Source gives the rendered page back');
  await expectVisible(body, 'the body rendered again');
}

/**
 * Claude Code 2.1.278's recorded answers to get_usage (the api's `test/fixtures`), with `@ID@` for the request's id: what the quota pages
 * write.
 */
export function recordedUsage(name: 'no-plan' | 'unsupported' | 'unanswered') {
  const file = path.join(API, 'test', 'fixtures', `get-usage-${name}-2.1.278.json`);
  return fs.readFileSync(file, 'utf8').replace('"request_id":"usage-1"', '"request_id":"@ID@"');
}

/**
 * How long the e2e's api lets a read of the quota wait for its ask (`HKB_QUOTA_WAIT_MS`), so that at its keep of 0 a slow ask answers the
 * read rather than leave it `asking`: the ask in flight before it and the one the api queues behind it, each given up by the runtime's
 * claude harness after 15 s (`QUOTA_TIMEOUT_MS`).
 */
export const QUOTA_ASKS_MS = 2 * 15_000;

/**
 * The longest a reload waits for the quota a change makes, as a bound on a hang and never as when it comes: the api's wait for the asks
 * (`QUOTA_ASKS_MS`), and the board's next read, 2 s after a read told `asking`.
 */
const QUOTA_ANSWER_MS = QUOTA_ASKS_MS + 2_000;

/**
 * Reloads `page` and waits for the board's `GET /api/daemon?include=quota` answered in `state`, the state the page's change makes, then
 * for the page to
 * idle. It waits on the state, never on a time compared between the e2e's clock and the api's, which steps: at its keep of 0 the api
 * answers a read only from an ask begun after the read came, and each change a quota page makes gives a state other than the one before
 * it. A page that wrote the same state twice in a row would pass on an answer from before its change. Refuses, naming the state it waited
 * for and the state and `askedAt` of each answer it saw, when none came in `state` within `QUOTA_ANSWER_MS`.
 */
export async function reloadForQuota(page: Page, state: string) {
  const seen: string[] = [];
  const answered = page.waitForResponse(
    async (r) => {
      if (
        r.request().method() !== 'GET' ||
        new URL(r.url()).pathname !== '/api/daemon' ||
        r.url().includes('include=') === false ||
        !r.ok()
      )
        return false;
      const { quota } = (await r.json()) as { quota?: { state?: unknown; askedAt?: unknown } };
      if (quota === undefined) return false;
      seen.push(`${String(quota.state)} asked at ${String(quota.askedAt)}`);
      return quota.state === state;
    },
    { timeout: QUOTA_ANSWER_MS },
  );
  await page.reload({ waitUntil: 'load' });
  try {
    await answered;
  } catch {
    throw new Refused(
      `the board reads the quota ${state} after the change — GET /api/daemon?include=quota answered ${seen.length ? seen.join('; ') : 'nothing'} in ${QUOTA_ANSWER_MS} ms`,
    );
  }
  await idle(page);
}

/** The run page's step list: one row for each step that did work, in run order. */
export const LEDGER = 'section[aria-label="Steps"]';

/** The page of the step `step`. */
export const stepPageOf = (page: Page, step: string) => page.locator(`[data-step-page][data-step-name="${step}"]`);

/**
 * The run's page again, after `openedPart` left it for a step's page: the page a step's own page, or its session's, belongs to, loaded
 * again.
 * @param page The page, on a step's page of the run or its session's.
 */
export async function backToRun(page: Page) {
  const at = new URL(page.url());
  const run = /^((?:\/factories\/[^/]+)?\/runs\/[^/]+)\/steps\//.exec(at.pathname)?.[1];
  if (!run) throw new Refused(`the run's page is reached from a step's page: this one is ${at.pathname}`);
  await page.goto(new URL(run, at).href, { waitUntil: 'load' });
  await idle(page);
}

/**
 * A step's own page, reached by pressing the step's closed row in the run page's ledger where its bar is not open for that step (the run
 * page reads a step only when it is opened), then the bar's Open the step. The page is then the step's: a caller that goes on reading
 * the run page returns to it first (`backToRun`). Opened from another step's page, or
 * from a session's, the run page comes first. On the step's own page, that page. Reached from the run's page, it is handed over at rest:
 * the sheet that held the bar gone.
 * @param page The run's page, or one under it.
 * @param step The step's name.
 */
export async function openedPart(page: Page, step: string) {
  const at = new URL(page.url());
  const onStep = /^(?:\/factories\/[^/]+)?\/runs\/[^/]+\/steps\/([^/]+)(\/session)?/.exec(at.pathname);
  const part = stepPageOf(page, step);
  if (onStep?.[1] === encodeURIComponent(step) && !onStep[2]) return part;
  if (onStep) await backToRun(page);
  const bar = page.locator(`aside[data-bar$="/${step}"]`);
  if ((await bar.count()) === 0) await press(page.locator(`#step-${step} [data-step-open]`), `the row of ${step}`);
  await expectVisible(bar, `the bar of ${step} opens from its row`);
  await openFromBar(bar);
  await expectVisible(part, `the bar's Open shows ${step}'s page`);
  await atRest(part, `${step}'s page comes to rest`);
  return part;
}

/**
 * What a step's page shows on one of its chips, read: opens the full report, the instructions, or the Out chip that draws the field
 * `what` or holds what was handed on beside the fields (`replies`, `files`, `values`), and hands `read` what draws it.
 * @param on The step's page (`openedPart`).
 * @param what `report`, `told`, a field's name, or what was handed on beside the fields.
 * @param read What to check in what draws it.
 */
export async function readOn(on: Locator, what: string, read: (view: Locator) => Promise<void>) {
  const main = on.locator('[data-step-main]');
  if (what === 'report' || what === 'told') {
    const link = what === 'report' ? on.locator('[data-full-report]') : on.getByRole('link', { name: 'Instructions', exact: true });
    await press(link, `the way to its ${what}`);
    await expectVisible(on.locator(`[data-step-main="${what}"]`), `which opens in the main view`);
    return read(main);
  }
  const chips = await on
    .locator('[data-plate-side="out"] [data-chip]')
    .evaluateAll((all) => all.map((chip) => ({ key: chip.getAttribute('data-chip')!, name: chip.querySelector('[title]')!.textContent })));
  for (const { key, name } of chips) {
    await press(on.locator(`[data-chip="${key}"]`), `the chip ${key}`);
    await expectVisible(on.locator(`[data-step-main="${key}"]`), 'whose view it opens');
    const field = main.locator(`[data-view-field="${what}"]`);
    if ((await field.count()) > 0) return read(field);
    if (name === what) return read(main);
  }
  throw new Refused(`a chip of the step draws ${what} — it has ${chips.map((chip) => chip.name).join(', ') || 'none'}`);
}

/**
 * The main view of a gated step's page on what its gate asks, opened from the gate's own row.
 * @param page The page, on the gated step's.
 * @param row The row: `Questions`, `Files left`, `To do`, `Changes` or `Budgets`.
 */
export async function askedAt(page: Page, row: string) {
  await press(page.locator(`[data-step-aside] [data-gate-row="${row}"] a`), `the gate's row ${row}`);
  const main = page.locator('[data-step-main]');
  await expectVisible(main.locator(row === 'Questions' ? '[data-questions]' : '[data-gate-asked]').first(), 'which opens in the main view');
  return main;
}

/**
 * The run page's receipt `name` (`ask`, `timeline`, `checks`, `specs`, `tokens`, `skills`, `where`), opened: its link pressed and the
 * sheet that holds it, which the address `?receipt=` names, returned at rest.
 * @param page The run's page.
 * @param name The receipt's name.
 */
export async function openReceipt(page: Page, name: string) {
  await press(page.locator(`section[aria-label="Receipts"] [data-receipt-link="${name}"]`), `the receipt ${name}`);
  const sheet = page.locator(`[data-receipt-sheet="${name}"]`);
  await expectVisible(sheet, `the receipt ${name} opens in its sheet`);
  await atRest(sheet, `the sheet of the receipt ${name} comes to rest`);
  return sheet;
}

/**
 * The run page's open receipt closed, by the key a person closes a sheet with, and the page it held free again. It waits for no rest: a key
 * reaches the sheet that holds the focus wherever it stands.
 */
export async function closeReceipt(page: Page) {
  await page.keyboard.press('Escape');
  await expectCount(page.locator('[data-receipt-sheet]'), 0, 'Escape closes the receipt');
}

/**
 * The first fold `name` in `scope`, opened if it is closed once its trigger is at rest (`pressOpen`; a fold draws what it holds only
 * once open), and returned once it is open whole and at rest, so what it holds can be pressed.
 * @param scope The part that holds the fold.
 * @param name The fold's name (`data-fold`).
 */
export async function openFold(scope: Locator, name: string) {
  const fold = scope.locator(`[data-fold="${name}"]`).first();
  const trigger = fold.locator(':scope > [data-slot="disclosure-trigger"]');
  await pressOpen(trigger, `the fold ${name}`);
  await expectVisible(trigger.and(scope.page().locator('[aria-expanded="true"]')), `the fold ${name} opens`);
  await atRest(fold, `the fold ${name} opens whole`);
  return fold;
}

/**
 * The gate's Send back pressed, and its panel waited for until it is open whole and at rest. The panel opens by growing, and Playwright
 * scrolls a button under its edge into view inside it; each frame it then grows takes that scroll back and moves the button.
 * @param gate The gate whose send-back is closed, or the dialog that holds it, whose deck has the press.
 */
export async function openSendBack(gate: Locator) {
  await press(gate.getByRole('button', { name: 'Send back', exact: true }), 'Send back');
  const panel = gate.locator('[data-fold="send-back"] [data-slot="disclosure-panel"]');
  await expectVisible(panel, 'Send back opens its panel in place');
  await atRest(panel, "the send-back's panel opens whole");
}

/**
 * The run page's menu of actions on `page`, opened and at rest: its button pressed and the kit's menu that holds Remove, Hold or Lift,
 * and Prune.
 */
export async function openRunMenu(page: Page) {
  const menu = page.getByRole('menu', { name: /^Actions on / });
  await pressOpen(page.locator('button[data-run-menu]'), "the run's menu button");
  await expectVisible(menu, "the run's menu opens on its actions");
  await atRest(menu, "the run's menu comes to rest");
  return menu;
}

/**
 * The question the run page's action `label` asks (`Remove…`, `Hold…`, `Lift…`, `Prune…`), opened: the menu opened, its item pressed, and
 * the dialog named `asked` that opens beside the menu's button once the menu closes.
 * @param page The run's page.
 * @param label What the action's item says.
 * @param asked The name the question's dialog is given (`Hold <run>`, `Lift the hold on <run>`).
 */
export async function askRunAction(page: Page, label: string, asked: string) {
  await press((await openRunMenu(page)).getByRole('menuitem', { name: label, exact: true }), label);
  const dialog = page.getByRole('dialog', { name: asked });
  await expectVisible(dialog, `${label} asks its question once the menu closes`);
  await atRest(dialog, `the question of ${label} comes to rest`);
  return dialog;
}

/**
 * The actions the run page's menu holds, as its button names them (`remove`, `hold` or `lift`, `prune`): none where the page, read, draws
 * no menu.
 */
export async function runMenuActions(page: Page) {
  await expectVisible(page.locator('header[data-run-header]'), "the run's header is drawn");
  const menu = page.locator('button[data-run-menu]');
  if (!(await menu.count())) return [] satisfies string[];
  return ((await menu.getAttribute('data-run-menu')) ?? '').split(' ').filter(Boolean);
}

/**
 * The Debug panel of the step part `part`, opened: its Detail fold opened, its trigger pressed (`pressOpen`) and the path of
 * `taskId` drawn, with the lifecycle it is drawn on.
 */
export async function openDebug(part: Locator, taskId: string) {
  const detail = await openFold(part, 'detail');
  const panel = detail.getByRole('region', { name: 'Debug' });
  await pressOpen(panel.getByRole('button', { name: /Debug$/ }), 'the Debug panel');
  await expectVisible(panel.locator(`[data-path="${taskId}"]`), `opened, the Debug panel draws the path of ${taskId}`);
  return { panel, lifecycle: panel.locator('[data-machine="lifecycle"]') } satisfies { panel: Locator; lifecycle: Locator };
}

/**
 * How old the clock the board drew an instant with can be when the assertion reads its words: `Instant` reads its clock every
 * 60 s (`useNow`, packages/ui/src/parts/useNow.ts), and a render and this read follow it. A midnight or a new year inside that window
 * gives the page's words and the assertion's two forms, and both are the board's.
 */
export const DREW_WITHIN_MS = 90_000;

/**
 * The clocks the page may have drawn an instant with, read now: the one this read sees, and the oldest `DREW_WITHIN_MS` allows.
 * Oldest first, so a refusal names the page's own form first.
 */
const drewWith = () => {
  const now = new Date();
  return [new Date(now.getTime() - DREW_WITHIN_MS), now] satisfies readonly Date[];
};

/**
 * What the kit's tooltip of each of `triggers` says, in their order, read as a person reads it: the pointer moves first, since React
 * Aria opens a tooltip on hover only once a pointer has moved over the page since the last key, then rests on each in turn, two pixels
 * in from its left edge, where no target beside it reaches (the copy control's reaches over the short id's right, `finger` in
 * `pages/050-runs.ts`), and the tooltip that describes it (`role="tooltip"`, named by its `aria-describedby`) is read once it opens;
 * then the pointer leaves, and the last tooltip is waited out, so nothing after this reads or pictures one. It waits for no rest: nothing
 * is pressed, and a tooltip is read by the mark it describes, wherever the two stand. Refuses a trigger no tooltip describes within
 * `WAIT_MS`.
 * @param triggers The marks, links or buttons the tooltips hang off.
 * @param what What the triggers are, named in the refusal.
 */
export async function tipsOf(triggers: Locator, what: string) {
  const page = triggers.page();
  const said: string[] = [];
  await page.mouse.move(1, 1);
  for (const trigger of await triggers.all()) {
    const box = await trigger.boundingBox();
    await trigger.hover({ position: { x: 2, y: (box?.height ?? 4) / 2 } });
    const tip = await trigger
      .and(page.locator('[aria-describedby]'))
      .waitFor({ timeout: WAIT_MS })
      .then(
        async () =>
          page.locator(`[role="tooltip"][id="${await trigger.getAttribute('aria-describedby')}"]`).textContent({ timeout: WAIT_MS }),
        () => null,
      );
    if (tip === null) throw new Refused(`${what} each say their words in the kit's tooltip — no tooltip describes one`);
    said.push(tip);
  }
  await page.mouse.move(0, 0);
  await page.locator('[role="tooltip"]').waitFor({ state: 'detached', timeout: WAIT_MS });
  return said;
}

/**
 * Refuses a `<time>` that does not say its instant as the board writes one where the browser is: `words` of its `datetime` as its
 * text (`instantWords` by default), and on hover `about`, a colon, then the instant whole (`instantWhole`). `what` names the time in
 * the refusal. The text is taken for every clock the page may have drawn with (`DREW_WITHIN_MS`), so a day or a year that turns
 * between the drawing and this read refuses nothing; a text that is no clock's is refused all the same.
 */
export async function expectInstant(
  time: Locator,
  about: string,
  what: string,
  words: (at: Date, timeZone: string, now: Date) => string = (at, timeZone, now) => instantWords(at, now, timeZone),
) {
  const timeZone = await time.page().evaluate(() => new Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [at, text, title] = [await time.getAttribute('datetime'), await time.textContent(), await time.getAttribute('title')];
  if (!at) throw refusedBy(`${what} is a time with its instant`, { kind: 'NoDatetime' });
  const forms = [...new Set(drewWith().map((now) => words(new Date(at), timeZone, now)))];
  const whole = `${about}${instantWhole(new Date(at), timeZone)}`;
  if (!forms.includes(text ?? '')) {
    const finding: Finding = { kind: 'Instant', expected: forms, found: text };
    throw new Refused(`${what} reads as the board writes it, ${forms.join(' or ')} — ${said(finding)}`, { assertion: what, finding });
  }
  if (title !== whole) {
    const finding: Finding = { kind: 'Hover', expected: whole, found: title };
    throw new Refused(`${what} says the whole instant on hover, ${whole} — ${said(finding)}`, { assertion: what, finding });
  }
}

/** What the api answers at `pathname`, read apart from the page: the page's own requests do not count it. */
export async function answered<T>(page: Page, pathname: string) {
  return (await (await page.request.get(new URL(pathname, page.url()).href)).json()) as T;
}

/** The path of a RunList read: every factory's (`/api/runs`), or the namespace of `factory`'s, with `query` encoded as the client does. */
export const runListPath = (factory: string | undefined, query: Record<string, string> = {}) => {
  const params = new URLSearchParams(query).toString();
  return `${factory === undefined ? '/api/runs' : `/api/namespaces/${encodeURIComponent(factory)}/runs`}${params ? `?${params}` : ''}`;
};

/**
 * Every run, read apart from the page as the board reads them: the plain RunList whole (`GET /api/runs`, a page of the most a page
 * holds), each run's view (`rowsOf`). The api judges every run of the seed: a run it could not judge is refused.
 */
export const rowsAnswered = async (page: Page) =>
  rowsOf(await answered<RunList>(page, runListPath(undefined, { limit: String(LIST_PAGE.most) }))).map((row) => {
    if (judged(row)) return row;
    throw new Refused(`the api judges every run of the seed: it could not judge ${row.id} (${row.unjudged})`);
  });

/** The frame, read apart from the page as the board reads it: the RunList of the runs not finished, of every factory or `factory`'s. */
export const openAnswered = async (page: Page, factory?: string) =>
  openOf(await answered<RunList>(page, runListPath(factory, { fieldSelector: OPEN_SELECTOR })));

/** A page of the finished runs, read apart from the page as the board reads it: nine from the token `from`, the first for none. */
export const finishedAnswered = async (page: Page, factory?: string, from?: string) =>
  finishedOf(
    await answered<RunList>(
      page,
      runListPath(factory, { fieldSelector: FINISHED_SELECTOR, limit: String(FINISHED_SIZE), ...(from ? { continue: from } : {}) }),
    ),
  );

/**
 * Whether `pathname` is the run `id` on its namespaced path, in whichever namespace it is: the run itself (its removal), or with `tail` one
 * of its named actions (`/hold`, `/labels`, `/steps/<step>/retry`).
 */
export const isRunAction = (pathname: string, id: string, tail = '') =>
  /^\/api\/namespaces\/[^/]+\/runs\/(.+)$/.exec(pathname)?.[1] === `${id}${tail}`;

/** The namespaced path of the run `id` (`/api/namespaces/<factory>/runs/<id>`), its namespace read off its object. */
export async function runPath(page: Page, id: string) {
  const run = await answered<{ metadata: { namespace?: string; labels: Record<string, string> } }>(page, `/api/runs/${id}`);
  return `/api/namespaces/${run.metadata.namespace ?? run.metadata.labels.factory ?? 'default'}/runs/${id}`;
}

/** Whether `pathname` is a run's start, in whichever namespace (`POST /api/namespaces/<factory>/runs`). */
export const isRunStart = (pathname: string) => /^\/api\/namespaces\/[^/]+\/runs$/.test(pathname);

/**
 * The factories as the board's pages draw them, read apart from the page: the api's `FactoryList` (a page of the most a page holds),
 * each factory's lines, made the board's view as the board makes it (`factoryViewOf`).
 */
export async function factoriesAnswered(page: Page) {
  const listed = await answered<FactoryList>(page, `/api/factories?limit=${LIST_PAGE.most}`);
  return Promise.all(
    listed.items.map(async (factory) =>
      factoryViewOf(factory, await answered<FactoryCommands>(page, `/api/factories/${encodeURIComponent(factory.metadata.name)}/commands`)),
    ),
  );
}

/**
 * Photographs the whole page as `<name>-<what>-<theme>.png` in the window it is in, then 390 wide as `<name>-<what>-phone-<theme>.png`,
 * and puts the window back. Takes none unless the page is pictured (`photograph`); the window is narrowed and put back all the same.
 */
export async function photographBothWidths(page: Page, out: string, name: string, what: string) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  const theme = await themeOf(page);
  await photograph(page, path.join(out, `${name}-${what}-${theme}.png`), { fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await photograph(page, path.join(out, `${name}-${what}-phone-${theme}.png`), { fullPage: true });
  await page.setViewportSize(size);
}

/** Where Nemia's chat is served from: the folder of her own in the store, and the task her session record names. */
const NEMIA_TASK = 'nemia-e2e-chat';

/** Her session's id, and the folder its transcript is kept under, which Claude Code names after the session's `cwd`. */
const NEMIA_SESSION = '7b1d0c3e-e2e0-4a1b-9c21-0d5f6a7b8c90';
const NEMIA_CWD = '/code/nemia';
const NEMIA_PROJECT = NEMIA_CWD.replaceAll('/', '-');

/** One line of her session's transcript: her words, or one tool call, or its result. */
export type HerLine = { text: string } | { tool: string; says: string; result?: string };

/** One question of an ask of hers, as the keeper copied it into her chat. */
type HerQuestion = {
  question: string;
  header: string;
  options: readonly { label: string; description: string; recommended: boolean }[];
  multiSelect?: boolean;
};

/** One ask of hers in her chat: its id, its questions, and the person's answer where the page plants one answered already. */
export type HerAsk = {
  id: string;
  questions: readonly HerQuestion[];
  answers?: Record<string, string>;
  /** Her call stopped waiting with nothing answered: planted as the close the orchestrator writes (`AskCloseSchema`). */
  cut?: boolean;
};

/**
 * Who an outbox entry is from, as the orchestrator's `Speaker` writes it: the person, or another agent under the name it speaks as. An
 * entry with no `from` is the person's.
 */
type HerSpeaker = { kind: 'person' } | { kind: 'agent'; name: string };

/** What a page plants of her: where her session is, her transcript, the read mark, the person's outbox, and her asks. */
export type HerChat = {
  /** Her session as its holder's run file says it: answering a turn, up and waiting for words, or none filed at all. */
  session?: 'answering' | 'up' | 'none';
  /** Her transcript, oldest first: her words are `m:1:e<i>` in the chat, a tool call `t:1:e<i>`, by its line's place here. */
  said?: readonly HerLine[];
  /** The id the read mark names, which the chat gives each line of `said`. */
  read?: string;
  /**
   * What the api took for her outbox, each entry drawn as the person's own bubble, or, an entry `from` an agent, as that agent's: the
   * `from` written on its line as the api writes it, and left off where the page names none.
   */
  outbox?: readonly { id: string; at: string; text: string; from?: HerSpeaker }[];
  /**
   * What the keeper said to her session, journalled as the runtime journals a said: a quiet marker in the chat, unless `delivers` names
   * an outbox entry it carried, which draws that entry as the person's own bubble.
   */
  told?: readonly { text: string; delivers?: string }[];
  /** The questions of hers waiting on the person, each drawn in her talk by what its choices carry (`drawnAsk`). */
  asks?: readonly HerAsk[];
  /** Why the keeper could not trust her folder, written as its record (`untrusted.json`): a message no longer wakes her. */
  untrusted?: string;
  /** Why the keeper's last beat failed, written as its record (`unkept.json`): a message no longer wakes her. */
  unkept?: { message: string; since: string };
};

/**
 * The id her chat gives the line at `i` of `said`: `m:1:e<i>:0` for her words, the `0` their place in the message's content, and
 * `t:1:e<i>` for a tool call.
 */
export const herEvent = (said: readonly HerLine[], i: number) => ('text' in said[i] ? `m:1:e${i}:0` : `t:1:e${i}`);

/**
 * Her session's run file (`attachedRun`): in a turn the engine reads it `working`, and her phase answering; its turn over it is `idle`,
 * which the engine reads `input-required` with nothing waited for, so her phase is idle, which `idleOf` grants a long-lived session
 * alone.
 */
const herRun = (state: 'working' | 'idle', startedAt: string) => attachedRun(`ae/${NEMIA_TASK}/1`, NEMIA_SESSION, state, startedAt);

/** One line of her transcript as Claude Code writes it, `seconds` before now. */
const herTranscriptLine = (line: HerLine, i: number, at: (seconds: number) => string) => {
  const head = {
    sessionId: NEMIA_SESSION,
    isSidechain: false,
    userType: 'external',
    cwd: NEMIA_CWD,
    version: '2.1.270',
    uuid: `e${i}`,
    timestamp: at(i * 4),
  };
  if ('text' in line) {
    const made: object[] = [{ ...head, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: line.text }] } }];
    return made;
  }
  const call = {
    ...head,
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'tool_use', id: `e${i}`, name: line.tool, input: { description: line.says } }] },
  };
  if (line.result === undefined) {
    const made: object[] = [call];
    return made;
  }
  const result = {
    ...head,
    uuid: `r${i}`,
    timestamp: at(i * 4 + 2),
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `e${i}`, content: line.result }] },
  };
  {
    const made: object[] = [call, result];
    return made;
  }
};

/**
 * Plants Nemia's chat in the store the worker serves: her session record naming her task, her task journalled filed and spawned as her
 * transcript's first line is written (a line timed before her attempt began is her parent session's, never drawn), her
 * session's run file as its holder writes one (`herRun`), her session's transcript, the person's outbox and their read mark. Each file
 * is written as the keeper, the api and the runtime write theirs — a key they leave out absent, never null.
 *
 * Answers what takes it back: every file it made removed. A page calls it in a `try` and
 * the take-back in its `finally`, so no page after it reads her.
 */
export function herChat(what: HerChat) {
  const root = store!;
  const now = Date.now();
  const at = (seconds: number) => new Date(now - 600_000 + seconds * 1000).toISOString();
  const nemiaDir = path.join(root, 'nemia');
  const { run: herRunFile } = attachedFiles(root, `ae/${NEMIA_TASK}/1`);
  const transcript = path.join(root, 'claude', 'projects', NEMIA_PROJECT, `${NEMIA_SESSION}.jsonl`);
  const lines = (entries: readonly object[]) => entries.map((entry) => `${JSON.stringify(entry)}\n`).join('');

  fs.mkdirSync(nemiaDir, { recursive: true });
  fs.writeFileSync(path.join(nemiaDir, 'session.json'), `${JSON.stringify({ tasks: [NEMIA_TASK] })}\n`);
  taskJournalWritten(
    root,
    NEMIA_TASK,
    lines([
      {
        kind: 'filed',
        at: at(0),
        brief: 'Keep the factories running.',
        cwd: NEMIA_CWD,
        maxAttempts: 1,
        harness: 'claude',
        /** Her session is long-lived, as the keeper files it: a session between turns reads idle only under this policy (`idleOf`). */
        restartPolicy: 'Always',
      },
      { kind: 'starting', at: at(0), attempt: 1 },
      { kind: 'spawned', at: at(0), attempt: 1 },
      ...(what.told ?? []).map((told, i) => ({ kind: 'said', at: at(2 + i), attempt: 1, text: told.text })),
    ]),
  );
  const session = what.session ?? 'answering';
  if (session !== 'none') {
    fs.mkdirSync(path.dirname(herRunFile), { recursive: true });
    fs.writeFileSync(herRunFile, herRun(session === 'answering' ? 'working' : 'idle', new Date(now - 600_000).toISOString()));
  }
  const said = what.said ?? [];
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  fs.writeFileSync(transcript, lines(said.flatMap((line, i) => herTranscriptLine(line, i, at))));
  if (what.outbox?.length) {
    fs.mkdirSync(path.join(nemiaDir, 'chat'), { recursive: true });
    fs.writeFileSync(path.join(nemiaDir, 'chat', 'outbox.jsonl'), lines(what.outbox));
  }
  const delivered = (what.told ?? []).flatMap((told, i) =>
    told.delivers === undefined ? [] : [{ id: told.delivers, said: at(2 + i), attempt: 1 }],
  );
  if (delivered.length > 0) {
    fs.mkdirSync(path.join(nemiaDir, 'chat'), { recursive: true });
    fs.writeFileSync(path.join(nemiaDir, 'chat', 'delivered.jsonl'), lines(delivered));
  }
  if (what.asks?.length) {
    const chat = path.join(nemiaDir, 'chat');
    fs.mkdirSync(chat, { recursive: true });
    fs.writeFileSync(
      path.join(chat, 'asks.jsonl'),
      lines(
        what.asks.map((ask, i) => ({
          id: ask.id,
          at: at(300 + i),
          questions: ask.questions.map((question) => ({ ...question, multiSelect: question.multiSelect ?? false })),
        })),
      ),
    );
    const answered = what.asks.flatMap((ask, i) =>
      ask.answers === undefined ? [] : [{ id: ask.id, at: at(360 + i), answers: ask.answers }],
    );
    if (answered.length > 0) fs.writeFileSync(path.join(chat, 'answers.jsonl'), lines(answered));
    const closed = what.asks.flatMap((ask, i) => (ask.cut === true ? [{ id: ask.id, how: 'cut', at: at(380 + i) }] : []));
    if (closed.length > 0) fs.writeFileSync(path.join(chat, 'asks-closed.jsonl'), lines(closed));
  }
  if (what.untrusted !== undefined)
    fs.writeFileSync(path.join(nemiaDir, 'untrusted.json'), `${JSON.stringify({ refused: what.untrusted })}\n`);
  if (what.unkept !== undefined) fs.writeFileSync(path.join(nemiaDir, 'unkept.json'), `${JSON.stringify(what.unkept)}\n`);
  if (what.read !== undefined) {
    fs.mkdirSync(path.join(nemiaDir, 'chat'), { recursive: true });
    fs.writeFileSync(path.join(nemiaDir, 'chat', 'read.json'), `${JSON.stringify({ through: what.read, at: at(600) })}\n`);
  }
  return (() => {
    fs.rmSync(nemiaDir, { recursive: true, force: true });
    taskJournalDropped(root, NEMIA_TASK);
    fs.rmSync(path.join(root, 'claude', 'projects', NEMIA_PROJECT), { recursive: true, force: true });
    fs.rmSync(herRunFile, { force: true });
  }) satisfies () => void;
}

/**
 * Her chat made unreadable where it stands: a line the chat's record does not decode, written on the person's outbox, which every read
 * of her chat refuses (`decoded` in the orchestrator's `chat/chat.store.ts`) while it is there. The api's chat stream then says
 * `unreadable` with `retrying` on its next look at her chat's files (`Beats.chatFiles` in apps/api) and goes on reading, which is
 * what her panel draws as a quiet band.
 *
 * Answers what puts it back — the file as it was, or gone where there was none — so the read works on the beat after and the band goes.
 * Called between `herChat` and its take-back, whose removal of her folder would take the file too.
 */
export function herChatUnreadable() {
  const file = path.join(store!, 'nemia', 'chat', 'outbox.jsonl');
  const held = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${held ?? ''}{"id":"half-written"}\n`);
  return (() => {
    if (held === undefined) fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, held);
  }) satisfies () => void;
}

/**
 * Her turn over, as her holder writes it once a turn of the session it holds has ended: her run file `idle`, which the engine reads
 * `input-required`, so her presence says she is no longer answering. Taken back with the rest by `herChat`'s take-back.
 */
export function herTurnOver() {
  const { run } = attachedFiles(store!, `ae/${NEMIA_TASK}/1`);
  fs.writeFileSync(run, JSON.stringify({ ...(JSON.parse(fs.readFileSync(run, 'utf8')) as object), state: 'idle' }));
}

/**
 * The stop the api writes when the turn she was answering is ended, on her chat's own file as `chatStop` appends it: one line, so a
 * second visit of a page reads the one stop it made. Her chat draws it as the keeper's quiet marker.
 */
export function herStopped(at: string) {
  const dir = path.join(store!, 'nemia', 'chat');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'stops.jsonl'), `${JSON.stringify({ at, attempt: 1 })}\n`);
}

/** Her face in the sidebar (or in the top bar on a narrow screen), the frame's side sheet that holds her chat or a bar, and her panel. */
export const herFaceOf = (page: Page) => page.locator('[data-nemia-face-button]') satisfies Locator;
export const herSheetOf = (page: Page) => page.locator('[data-slot="side-sheet"]') satisfies Locator;

/** The frame's docked sheet's holder, which says how it stands (`data-frame-sheet`) and what it shows (`data-sheet-shows`). */
export const frameSheetOf = (page: Page) => page.locator('[data-frame-sheet]') satisfies Locator;

/** The frame's docked sheet comes to show `shows`, within `WAIT_MS`: what the address's `?bar=` names, her chat, or nothing. */
export async function expectSheetShows(page: Page, shows: 'bar' | 'her' | 'none', assertion: string) {
  try {
    await page.locator(`[data-frame-sheet][data-sheet-shows="${shows}"]`).waitFor({ state: 'attached', timeout: WAIT_MS });
  } catch {
    const now = await frameSheetOf(page)
      .getAttribute('data-sheet-shows', { timeout: 1000 })
      .catch(() => 'no docked sheet');
    throw new Refused(`${assertion} — the sheet shows ${now}`);
  }
}
export const chatPanelOf = (page: Page) => page.locator('[data-chat-panel]') satisfies Locator;

/**
 * The words of every cue her face says now, in its order: none where her face counts none (`data-nemia-cues`), else read off the tooltip
 * a fresh hover of her face opens; it waits for no rest, since nothing is pressed.
 */
async function herCues(page: Page) {
  const face = herFaceOf(page);
  const count = Number(await face.getAttribute('data-nemia-cues', { timeout: WAIT_MS }));
  if (count === 0) return [] satisfies string[];
  await page.mouse.move(0, 0);
  await face.hover();
  const cues = page.locator('[data-nemia-cues] [data-cue]');
  await expectCount(cues, count, 'a hover of her face says every cue that holds in its tooltip');
  return (await cues.allTextContents()).map((words) => words.trim());
}

/** Her cues come to hold what `holds` asks of their words, within `timeout`, each read by a fresh hover (`herCues`). */
export async function expectCues(page: Page, holds: (words: string[]) => boolean, assertion: string, timeout = WAIT_MS) {
  await expectNone(
    async () => {
      const words = await herCues(page);
      return holds(words) ? null : `her face says ${JSON.stringify(words)}`;
    },
    assertion,
    timeout,
  );
}

/**
 * `element` is in the window and nothing is drawn over it: the element at the centre of its box is it or inside it. What a fixed layer
 * laid over a page's foot would fail.
 */
export async function expectUncovered(element: Locator, assertion: string) {
  const seen = await element.evaluate((own) => {
    const box = own.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    if (box.bottom > innerHeight + 1 || box.top < -1)
      return `it stands from ${Math.round(box.top)} to ${Math.round(box.bottom)} of ${innerHeight}`;
    const at = document.elementFromPoint(x, y);
    return at !== null && own.contains(at) ? null : `the element at its centre is ${at?.outerHTML.slice(0, 120) ?? 'none'}`;
  });
  if (seen !== null) throw new Refused(`${assertion} — ${seen}`);
}

/**
 * Opens her side sheet from her face, and waits for the panel in it to be at rest; then holds the sheet to where it must stand
 * (`expectSheetIn`), which rest does not say.
 */
export async function openChat(page: Page) {
  await press(herFaceOf(page), 'her face');
  const panel = chatPanelOf(page);
  await expectVisible(panel, "her face in the sidebar opens Nemia's chat");
  await atRest(panel, "Nemia's chat comes to rest");
  await expectSheetIn(page);
  return panel;
}

/** Her sheet, docked or modal, has come in whole: it stands at the right of the window, its slide or its widening done. */
export async function expectSheetIn(page: Page) {
  await expectNone(
    () =>
      herSheetOf(page).evaluate((sheet) => {
        const right = sheet.getBoundingClientRect().right;
        return Math.abs(right - innerWidth) > 1 ? `its right is at ${right} of ${innerWidth}` : null;
      }),
    'her sheet comes to stand at the right of the window',
  );
}

/**
 * The panel stands wholly inside the window, and its composer wholly inside its frame: the header's three controls can be reached, the
 * frame's cut corners are drawn, and nothing of the panel is laid over the page beneath it.
 */
export async function expectPanelHeld(page: Page) {
  const room = page.viewportSize();
  const panel = await chatPanelOf(page).boundingBox();
  if (room === null || panel === null) throw new Refused('the panel has a size to measure');
  const past = [
    panel.y < -1 && `its top is at ${Math.round(panel.y)}`,
    panel.x < -1 && `its left is at ${Math.round(panel.x)}`,
    panel.x + panel.width > room.width + 1 && `its right is at ${Math.round(panel.x + panel.width)} of ${room.width}`,
    panel.y + panel.height > room.height + 1 && `its foot is at ${Math.round(panel.y + panel.height)} of ${room.height}`,
  ].filter((said) => said !== false);
  if (past.length > 0) throw new Refused(`the panel stands inside the window — ${past.join(', ')}`);
  const composer = await page.locator('[data-chat-composer]').boundingBox();
  if (composer === null) throw new Refused('the composer has a size to measure');
  if (composer.y + composer.height > panel.y + panel.height + 1)
    throw new Refused(
      `the composer stands inside the panel — it ends at ${Math.round(composer.y + composer.height)}, the panel at ${Math.round(panel.y + panel.height)}`,
    );
}

/** The composer's field in her chat. */
export const chatFieldOf = (page: Page) => page.locator('[data-chat-composer] textarea') satisfies Locator;

/** The piece the e2e plants in every readiness read the board makes: missing, and a run waits on it, so the setup banner is raised. */
const BANNER_PIECE = {
  name: 'e2e-banner',
  area: 'harness',
  state: 'missing',
  message: 'a piece the e2e plants, which a run waits on, so the setup banner shows on every page',
  fixes: [],
  cost: 'run',
} as const;

/** Where the board reads the readiness read, as a route's pattern. */
export const READINESS_ROUTE = '**/api/readiness';

/**
 * Every page of `context` judged with the setup banner shown, whatever the machine misses: the board's readiness read answered as the api
 * answers it, with BANNER_PIECE added, so a page that measures to the window's foot is measured under the banner's row. A page that reads
 * the api's own read on the board routes it on to the api itself (`page.route` with `route.continue()`, which a page's route takes before
 * the context's).
 */
export async function bannerShown(context: BrowserContext) {
  await context.route(READINESS_ROUTE, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const read = (await response.json()) as { ready: boolean; pieces: unknown[] };
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- a banner on the api's own read: the seat has none
    return route.fulfill({ response, json: { ...read, ready: false, pieces: [...read.pieces, BANNER_PIECE] } });
  });
}

/**
 * Home reads whole in the room its page column gives it: its two section heads, each factory's name and its Inbox and Runs links are cut
 * by nothing. The intent's 'A.', 'Q.' and 'd…' at 1280 beside her sheet are what this refuses.
 */
export async function expectHomeWhole(page: Page, assertion: string) {
  await expectCount(page.locator('main h2'), 2, `${assertion}: Home shows its two section heads`);
  await expectUncut(page.locator('main h2'), `${assertion}: each section head is read whole`);
  await expectNone(
    () =>
      page.locator('li[data-home-factory]').evaluateAll(
        (rows) =>
          rows
            .flatMap((row) => {
              const box = row.getBoundingClientRect();
              return [...row.querySelectorAll('a')].flatMap((link) => {
                const at = link.getBoundingClientRect();
                return at.left < box.left - 1 || at.right > box.right + 1 ? [link.textContent ?? '?'] : [];
              });
            })
            .join(', ') || null,
      ),
    `${assertion}: each factory's name and its Inbox and Runs links stand inside its row`,
  );
}

/**
 * The frame's snackbar, refused unless it shows naming `name`: what a write says once its thing left the page (`sayWritten`). A snackbar
 * stays five seconds, so a page reads it, and pictures it, before anything slow.
 * @param page The board's page that wrote.
 * @param name The run's id, the card's or the proposal's name, which the snackbar names.
 * @param assertion What the page asserts by it.
 */
export async function snackbarSaying(page: Page, name: string, assertion: string) {
  const said = page.locator('[data-slot="snackbar-region"] [data-slot="snackbar"]', { hasText: name });
  await expectVisible(said, assertion);
  return said;
}

/**
 * The records of the calls no role granted that the page's call left in the store, taken back. The operator's token is bound to no
 * role, so the api records its call.
 */
export function ungrantedTakenBack() {
  dropStoredUngranted();
}

/**
 * Binds the agent `nemia` to the built-in ClusterRole `role` in `factory` as the person does, the RoleBinding `nemia`
 * (`PUT /api/namespaces/<factory>/rolebindings/nemia`), and refuses any but a 200.
 * @param page Any page of the board, whose address says where the api is.
 * @param factory The factory to bind her in.
 * @param role The ClusterRole the binding gives her.
 */
export async function bindNemiaIn(page: Page, factory: string, role: 'edit' | 'admin') {
  const answer = await page.request.put(new URL(`/api/namespaces/${factory}/rolebindings/nemia`, page.url()).href, {
    data: { roleRef: { kind: 'ClusterRole', name: role }, subjects: [{ kind: 'Agent', name: 'nemia' }] },
  });
  if (answer.status() !== 200)
    throw new Refused(
      `a binding of Nemia to ${role} in ${factory} is written — the api answered ${answer.status()}: ${await answer.text()}`,
    );
}

/**
 * Takes the RoleBinding `nemia` of `factory` back, as the person does (`DELETE`), a binding already gone included.
 * @param page Any page of the board, whose address says where the api is.
 * @param factory The factory her binding is in.
 */
export async function unbindNemiaIn(page: Page, factory: string) {
  const answer = await page.request.delete(new URL(`/api/namespaces/${factory}/rolebindings/nemia`, page.url()).href, {
    headers: { 'content-type': 'application/json' },
  });
  if (!answer.ok() && answer.status() !== 404)
    throw new Refused(`the binding of Nemia in ${factory} is taken back — the api answered ${answer.status()}: ${await answer.text()}`);
}

/**
 * `method` of the api at `route`, from Node, presenting the seat's token: its status and its JSON, none where it answered none.
 * @param page A page of the seat, whose address the api shares.
 * @param method What is asked of the route.
 * @param route The route, from `/api`.
 */
export async function asked(page: Page, method: 'GET' | 'DELETE', route: string) {
  const res = await fetch(
    new URL(route, page.url()),
    method === 'GET' ? { headers: bearer() } : { method, headers: { ...bearer(), 'content-type': 'application/json' }, body: '{}' },
  );
  return { status: res.status, body: (await res.json().catch(() => undefined)) as unknown };
}

/**
 * The folder the store keeps beside the factory `name`'s file: its rendered tree, which its removal leaves.
 * @param name The factory's name.
 */
export const factoryFolder = (name: string) => {
  if (store === undefined) throw new Refused("the worker's store is not known, so the made factory's folder cannot be named");
  return path.join(store, 'factories', name);
};

/**
 * Holds back the page's next write of `method` to the path `at`, so its wait can be read; every other request goes on.
 * @param page The page that writes.
 * @param method The write's method.
 * @param at The path it is sent to.
 * @returns Lets the write go to the api, and holds no other.
 */
export async function heldWrite(page: Page, method: 'PUT' | 'DELETE', at: string) {
  const held: (() => void)[] = [];
  const released = new Promise<void>((resolve) => held.push(resolve));
  await page.route(
    (url) => url.pathname === at,
    async (route) => {
      if (route.request().method() === method) await released;
      return route.continue();
    },
  );
  return () => held.forEach((go) => go());
}
