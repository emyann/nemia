import type { Locator, Page } from 'playwright';
import { FINISHED_SIZE } from '../../../src/lib/api/runs.ts';
import { agoWords } from '../../../src/lib/runWords.ts';
import { finishedAnswered, openRunsTab, photographBothWidths, runsTabOf, tipsOf } from '../board.ts';
import { expectCount, expectNone, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES, FOLDER, seedFinished } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The factory the page fills: the one of the seed that holds a finished run, FOLDER's. */
const FACTORY = FACTORIES.hiring.name;

/** How many finished runs the page writes: with FOLDER's, two full pages and one row on a third. */
const WRITTEN = 2 * FINISHED_SIZE;

/** The id of the run written `nth`, from 1, the newest finished of them; each finished a minute before the one before it. */
const idOf = (nth: number) => `a-page-of-finished-runs-e2p${String(nth).padStart(2, '0')}`;

/** The rows of the finished table. */
const rowsOf = (page: Page) => page.locator('section[data-section="finished"] tr[data-run]') satisfies Locator;

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** The page's address, as its path and search. */
const addressOf = (page: Page) => {
  const url = new URL(page.url());
  return `${url.pathname}${url.search}`;
};

/** The trail of tokens to the factory's third page: the `continue` of its first page and of its second, as the board reads them. */
async function trailToThird(page: Page) {
  const first = await finishedAnswered(page, FACTORY);
  const second = first.continue === null ? null : await finishedAnswered(page, FACTORY, first.continue);
  if (first.continue === null || second?.continue == null) throw new Refused(`the factory's finished runs make three pages`);
  return [first.continue, second.continue] satisfies string[];
}

/** The trail the address holds, its tokens in order; none for the first page. */
const trailAt = (url: URL) => (url.searchParams.get('older')?.split('~') ?? []) satisfies string[];

/** The address of the factory's page the trail leads to. */
const pageAddress = (trail: readonly string[]) =>
  `/factories/${FACTORY}/runs${trail.length ? `?older=${encodeURIComponent(trail.join('~'))}` : ''}`;

/** Page 3 of the factory, loaded by its address and loaded again, shows page 3 of that factory: its last row, and where it stands. */
async function thirdPage(page: Page, trail: string[]) {
  await visit(page, pageAddress(trail));
  for (const how of ['loaded by its address', 'loaded again']) {
    await expectTexts(page.locator('[data-pager-at]'), ['Page 3 / 3'], `${how}, the pager stands on page 3 of the factory's three`);
    await expectTexts(page.locator('[data-pager-rows]'), [`Runs 19–19 of ${WRITTEN + 1}`], 'and says its one row');
    await expectCount(rowsOf(page), 1, 'page 3 holds one row');
    await expectVisible(rowsOf(page).locator(`[data-copy-text="${idOf(WRITTEN)}"] [data-run-id]`), 'the oldest finished of the factory');
    await expectVisible(
      runsTabOf(page, 'finished').and(page.locator(`[aria-selected="true"][data-count-chip="${WRITTEN + 1}"]`)),
      "Finished is the open tab, and its count is the factory's",
    );
    await expectVisible(page.locator('[data-pager-older][data-disabled]'), 'Older leads nowhere from the last page');
    if (how === 'loaded by its address') {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
    }
  }
  const url = new URL(page.url());
  if (url.pathname !== `/factories/${FACTORY}/runs` || trailAt(url).join() !== trail.join())
    throw new Refused(`the address keeps the factory and the trail — ${addressOf(page)}`);
}

/** Newer pops the trail and Older puts a token on it, the factory kept in the address; the first page's address holds no trail. */
async function newerAndOlder(page: Page, trail: string[]) {
  await page.locator('[data-pager-newer]').click();
  const toSecond = (url: URL) => trailAt(url).join() === trail.slice(0, 1).join() && url.pathname === `/factories/${FACTORY}/runs`;
  await page.waitForURL(toSecond, { timeout: WAIT_MS });
  await expectCount(rowsOf(page), FINISHED_SIZE, 'Newer leads to page 2, nine rows');
  await expectTexts(page.locator('[data-pager-at]'), ['Page 2 / 3'], 'where the pager stands');
  const ids = await rowsOf(page)
    .locator('[data-copy-text]')
    .evaluateAll((all) => all.map((id) => id.getAttribute('data-copy-text')));
  const second = Array.from({ length: FINISHED_SIZE }, (_, i) => idOf(FINISHED_SIZE + i));
  if (ids.join() !== second.join())
    throw new Refused(`page 2 holds the tenth to the eighteenth, newest finished first — ${ids.join(', ')}`);
  await settled(page);
  await photographBothWidths(page, OUT, 'runs-pages', 'second');
  await page.locator('[data-pager-newer]').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => !url.searchParams.has('older') && url.pathname === `/factories/${FACTORY}/runs`, { timeout: WAIT_MS });
  if (new URL(page.url()).searchParams.get('tab') !== 'finished')
    throw new Refused(`the first page's address, which holds no trail, names the tab that is open — ${addressOf(page)}`);
  await expectVisible(
    rowsOf(page).locator(`[data-copy-text="${FOLDER.id}"] [data-run-id]`),
    'Newer again, by the keyboard, leads to the first page',
  );
  await expectVisible(page.locator('[data-pager-newer][data-disabled]'), 'where Newer leads nowhere');
  await page.locator('[data-pager-older]').click();
  await page.waitForURL(toSecond, { timeout: WAIT_MS });
  await expectCount(rowsOf(page), FINISHED_SIZE, 'and Older back to page 2');
}

/** A token past every finished run: a finish at the epoch, which no run of the order comes after. */
const PAST = `f.${Buffer.from(JSON.stringify(['1970-01-01T00:00:00.000Z', ''])).toString('base64url')}`;

/** A token past the last gives a page that draws no table and says so, and Newer pops it. */
async function pastTheLast(page: Page, trail: string[]) {
  await visit(page, pageAddress([...trail, PAST]));
  await expectCount(rowsOf(page), 0, 'a page past the last holds no row');
  await expectTexts(page.locator('[data-pager-at]'), ['Page 4 is past the last, 3.'], 'and the pager says so');
  await expectTexts(page.locator('[data-pager-rows]'), [`No run on this page, of ${WRITTEN + 1}`], 'and how many there are');
  await page.locator('[data-pager-newer]').click();
  await page.waitForURL((url) => trailAt(url).join() === trail.join(), { timeout: WAIT_MS });
  await expectCount(rowsOf(page), 1, 'Newer leads back to the last page');
}

/**
 * A trail that holds no token of the finished runs (`?older=bogus`) reads as the first page, as a `?page=` that was no number did: the
 * trail is never sent, and the page opens on In flight, what waits on you above it, never the page's failure.
 */
async function noToken(page: Page) {
  await visit(page, '/runs?older=bogus');
  await expectVisible(page.locator('section[data-section="waiting"]'), 'a trail that is no token still draws the waiting runs');
  await visit(page, `/factories/${FACTORY}/runs?older=bogus`);
  await expectVisible(page.locator('section[data-section="in-flight"]'), 'and the runs in flight');
  await openRunsTab(page, 'finished');
  await expectVisible(rowsOf(page).locator(`[data-copy-text="${FOLDER.id}"] [data-run-id]`), 'and the first page of the finished');
}

/** A run that finished more than a year back, whenever the e2e runs: four hundred days ago. */
const LONG_AGO = { id: 'finished-another-year-e2py', title: 'Finished another year', factory: FACTORY, finishedAgo: 400 * 24 * 60 };

/**
 * The longest `how long ago` words a column writes: the longest unit at two digits, and the minute unit at its own longest, which
 * `formatDistanceStrict` keeps to just under the hour — a character more, and a wider word.
 */
const LONGEST_AGO = ['11 months ago', '59 minutes ago'];

/**
 * Every text of a column the owner saw run into the next: the `how long ago` words, the Time cell's own, and the words of what a row
 * in flight does now, which read as one word with the clock beside it.
 */
const tightOf = (page: Page) =>
  page.locator('td[data-finished] time, [data-clock] [data-clock-words], tr[data-run] td [data-now-words]') satisfies Locator;

/** Every such text ends inside its cell's own room, short of the cell's padding: none reaches the next column. */
async function expectRoom(page: Page, assertion: string) {
  await expectNone(async () => {
    const over = await tightOf(page).evaluateAll((all) =>
      all.flatMap((text) => {
        const cell = text.closest('td')!;
        const room = cell.getBoundingClientRect().right - parseFloat(getComputedStyle(cell).paddingRight);
        const by = Math.round(text.getBoundingClientRect().right - room);
        return by > 0 ? [`"${text.textContent}" by ${by} px`] : [];
      }),
    );
    if (!(await tightOf(page).count())) return 'no cell to look at';
    return over.length ? `${over.join(', ')} past its room` : null;
  }, assertion);
}

/** The longest name of a workflow in use today, which the Workflow column holds uncut. */
const LONGEST_WORKFLOW = 'build-team';

/** The workflow links of the finished rows' meta lines. */
const workflowsOf = (page: Page) => page.locator('section[data-section="finished"] tr[data-run] a[data-workflow]') satisfies Locator;

/** Every Workflow link shows its name whole: what it holds fits the room it is cut to. */
async function expectWorkflowsWhole(page: Page, assertion: string) {
  await expectNone(async () => {
    if (!(await workflowsOf(page).count())) return 'no workflow to look at';
    const cut = await workflowsOf(page).evaluateAll((all) =>
      all.flatMap((link) =>
        link.scrollWidth > link.clientWidth ? [`"${link.textContent}" ${link.scrollWidth} in ${link.clientWidth} px`] : [],
      ),
    );
    return cut.length ? `${cut.join(', ')} cut` : null;
  }, assertion);
}

/**
 * Every column the owner saw overlap has its room, at both widths: a run from more than a year back says how long ago it was, uncut,
 * and so do the longest words the column takes, written into every such cell and taken out again.
 */
async function datesFit(page: Page) {
  const back = seedFinished(store!, LONG_AGO);
  try {
    await visit(page, `/factories/${FACTORY}/runs`);
    await openRunsTab(page, 'finished');
    const old = rowsOf(page).filter({ has: page.locator(`[data-copy-text="${LONG_AGO.id}"] [data-run-id]`) });
    await expectTexts(
      old.locator('td[data-finished]'),
      [agoWords(new Date(Date.now() - LONG_AGO.finishedAgo * 60_000), new Date())],
      'a run finished more than a year back still says how long ago, never a date',
    );
    const [title] = await tipsOf(old.locator('td[data-finished] time'), 'the finished time');
    if (!title?.match(/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M$/)) throw new Refused(`with the exact instant in its tooltip — it says "${title}"`);
    await expectRoom(page, 'each column of the runs page has its own room');
    await settled(page);
    await photographBothWidths(page, OUT, 'runs-pages', 'another-year');
    const tight = tightOf(page);
    const said = await tight.evaluateAll((all) =>
      all.map((text) => (text.querySelector(':scope > [data-slot=typography]') ?? text).firstChild?.nodeValue ?? ''),
    );
    const wide = page.viewportSize();
    try {
      for (const words of LONGEST_AGO) {
        await tight.evaluateAll(
          (all, word) =>
            all.forEach((text) => ((text.querySelector(':scope > [data-slot=typography]') ?? text).firstChild!.nodeValue = word)),
          words,
        );
        await expectRoom(page, `and so have the longest words a column takes, "${words}"`);
        if (wide) {
          await page.setViewportSize({ width: 560, height: wide.height });
          await expectRoom(page, `and at a phone\u2019s width, where the tables scroll sideways inside their frames, "${words}"`);
          await page.setViewportSize(wide);
        }
      }
    } finally {
      if (wide) await page.setViewportSize(wide);
      await tight.evaluateAll(
        (all, was) =>
          all.forEach((text, i) => ((text.querySelector(':scope > [data-slot=typography]') ?? text).firstChild!.nodeValue = was[i] ?? '')),
        said,
      );
    }
    const named = await workflowsOf(page).evaluateAll((all) => all.map((link) => link.textContent ?? ''));
    try {
      await workflowsOf(page).evaluateAll((all, name) => all.forEach((link) => (link.textContent = name)), LONGEST_WORKFLOW);
      await expectWorkflowsWhole(page, `the meta line holds the longest workflow name in use, "${LONGEST_WORKFLOW}", uncut`);
      if (wide) {
        await page.setViewportSize({ width: 560, height: wide.height });
        await expectWorkflowsWhole(page, `and so it does at a phone\u2019s width`);
        await page.setViewportSize(wide);
      }
    } finally {
      if (wide) await page.setViewportSize(wide);
      await workflowsOf(page).evaluateAll((all, was) => all.forEach((link, i) => (link.textContent = was[i] ?? '')), named);
    }
  } finally {
    back();
  }
}

export default {
  /**
   * The finished runs a page at a time, the page in the address beside the factory: eighteen finished runs written into one factory
   * make it three pages; page 3 loaded by its address, and loaded again, is page 3 of that factory; Newer and Older move a page,
   * by the pointer and by the keyboard; a page past the last says so; and a run from more than a year back, as the longest words a
   * column takes, has its column's room, at the page's width and at a phone's, and the longest workflow's name its own. The runs are
   * taken back, and the page left on the seed's.
   */
  name: 'runs-pages',
  route: `/factories/${FACTORY}/runs`,
  expect: async (page) => {
    await openRunsTab(page, 'finished');
    await expectCount(rowsOf(page), 1, `the seed's ${FACTORY} holds one finished run`);
    const takeBack = Array.from({ length: WRITTEN }, (_, i) =>
      seedFinished(store!, { id: idOf(i + 1), title: `A page of finished runs, ${i + 1}`, factory: FACTORY, finishedAgo: 30 + i }),
    );
    try {
      const trail = await trailToThird(page);
      await thirdPage(page, trail);
      await newerAndOlder(page, trail);
      await pastTheLast(page, trail);
      await noToken(page);
    } finally {
      for (const back of takeBack.reverse()) back();
    }
    await datesFit(page);
    await visit(page, `/factories/${FACTORY}/runs`);
    await openRunsTab(page, 'finished');
    await expectCount(rowsOf(page), 1, 'the runs taken back, the factory holds its one finished run again');
  },
} satisfies PageSpec;
