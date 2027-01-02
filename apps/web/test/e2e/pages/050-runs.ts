import path from 'node:path';
import type { Locator, Page, Response } from 'playwright';
import { LIST_PAGE, type RunList } from 'objects';
import {
  FINISHED_SELECTOR,
  FINISHED_SIZE,
  finishedOf,
  OPEN_SELECTOR,
  openOf,
  type FinishedPage,
  type ListedRun,
  type OpenRuns,
  type WaitingRun,
} from '../../../src/lib/api/runs.ts';
import { judged } from '../../../src/lib/api/judged.ts';
import type { WorkflowPageAddress } from '../../../src/lib/api/address.ts';
import { rowsSaid } from '../../../src/lib/finished.ts';
import { workflowNameOf } from '../../../src/lib/api/workflows.ts';
import { runClock, titleOf, waitsOnYou } from '../../../src/lib/factory.ts';
import { bellRows } from '../../../src/lib/bell.ts';
import { tokensBreakdown } from '../../../src/lib/breakdown.ts';
import { durationWords } from '../../../src/lib/duration.ts';
import { agoWords, nowOf, pieceWords, presentWait } from '../../../src/lib/runWords.ts';
import { ENDED, OPENS } from '../../../src/lib/words.ts';
import {
  answered,
  fed,
  photograph,
  photographBothWidths,
  reachClock,
  themeOf,
  storeLineOf,
  litOf,
  finishedAnswered,
  openAnswered,
  openRunsTab,
  passTaken,
  rowsAnswered,
  runListPath,
  runsTabOf,
  tipsOf,
  widthPast,
} from '../board.ts';
import {
  expectBeneath,
  expectCount,
  expectNone,
  expectTexts,
  expectTwoDeep,
  expectVisible,
  idle,
  Refused,
  said as findingSaid,
  WAIT_MS,
} from '../checks.ts';
import { agosRefused } from '../runs-times.ts';
import { contrastHolds } from '../runs-contrast.ts';
import { COSTLY, REGATED, takeBackRegated, writeRegated } from '../seed.ts';
import { seated } from '../served.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, photographing, store } from '../world.ts';

/**
 * A place in the menu pressed with Enter, as from the keyboard: the page is not loaded again, and the history has one entry more, as after
 * a click. The browser clicks a link on Enter's keydown, and React Aria lets that click through: only the root's `RouterProvider` keeps it
 * from loading the whole page. Nothing else in the e2e presses a link from the keyboard.
 */
async function enterOnPlace(page: Page, place: string, route: string) {
  const before = await page.evaluate(() => {
    (window as unknown as { e2eNotReloaded?: true }).e2eNotReloaded = true;
    return history.length;
  });
  await storeLineOf(page, place).focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => url.pathname === route, { timeout: WAIT_MS });
  const [kept, after] = await page.evaluate(
    () => [(window as unknown as { e2eNotReloaded?: true }).e2eNotReloaded === true, history.length] as const,
  );
  if (!kept) throw new Refused(`Enter on ${place} in the menu goes to ${route} in the page — the whole page was loaded again`);
  if (after !== before + 1)
    throw new Refused(`Enter on ${place} in the menu adds one entry to the history, as a click does — it went from ${before} to ${after}`);
}

/** The path of each request to the api a fresh visit of the page's address makes until it is idle. */
async function asksOf(page: Page) {
  const again = await page.context().newPage();
  const asked: string[] = [];
  again.on('request', (request) => {
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.pathname.startsWith('/api/')) asked.push(decodeURIComponent(`${url.pathname}${url.search}`));
  });
  try {
    await again.goto(page.url(), { waitUntil: 'load' });
    await idle(again);
    await expectVisible(again.locator('[data-runs-page="loaded"]'), 'the page is drawn on a visit of its own');
  } finally {
    await again.close();
  }
  return asked;
}

/** The two reads of the page: the RunList of the runs not finished, every page of it, and the first page of the finished, nine of them. */
const TWO_READS = [
  `/api/runs?limit=${LIST_PAGE.most}&fieldSelector=${OPEN_SELECTOR}`,
  `/api/runs?limit=${FINISHED_SIZE}&fieldSelector=${FINISHED_SELECTOR}`,
];

/** A read of one run's record (`/api/runs/<id>/record`). */
const RECORD_READ = /^\/api\/runs\/[^/?]+\/record/;

/** The page asks its two reads of the RunList by state, never the whole list, and no run's record, however many finished rows it draws. */
async function twoReads(page: Page) {
  const asked = await asksOf(page);
  for (const read of TWO_READS)
    if (!asked.includes(read)) throw new Refused(`the Runs page asks GET ${read} — it asked ${[...new Set(asked)].join(', ')}`);
  if (asked.includes(`/api/runs?limit=${LIST_PAGE.most}`))
    throw new Refused('the Runs page never asks GET /api/runs, the whole list — it did');
  const records = asked.filter((read) => RECORD_READ.test(read));
  if (records.length)
    throw new Refused(`the Runs page asks for no run's record — of ${asked.length} requests, it asked ${records.join(', ')}`);
}

/** What waits on you, or the section of one of the two tabs, drawn while its tab is open. */
const section = (page: Page, name: 'waiting' | 'in-flight' | 'finished') =>
  page.locator(`section[data-section="${name}"]`) satisfies Locator;

/** The card of the waiting run `id`. */
const cardOf = (page: Page, id: string) => section(page, 'waiting').locator(`article[data-run="${id}"]`) satisfies Locator;

/**
 * The board's own rule (`waitsOnYou`), which the pages still on the whole list keep, names the runs the api says wait: the one place the
 * two rules are compared, on the seeded store.
 */
async function agrees(page: Page, open: OpenRuns) {
  const said = bellRows(open.waiting).map((row) => row.run);
  if (!said.length) throw new Refused('the seeded store has runs waiting on you: the api lists none');
  const own = bellRows((await rowsAnswered(page)).filter(waitsOnYou)).map((row) => row.run);
  if (own.join() !== said.join())
    throw new Refused(`the api says ${said.join(', ')} wait on you — the board's rule over the whole list says ${own.join(', ')}`);
}

/** The two tabs of the page, the one open on a visit first. */
const TABS = ['in-flight', 'finished'] as const;

/** The words the page itself writes, on the tab that is open, say nothing of git and repeat no command. */
async function wordsPlain(page: Page) {
  const said = (await page.locator('[data-now-word], [data-now-words], th, [data-ended], [data-pager]').allInnerTexts()).join('\n');
  const told = /\bgit\b|\bbranch|\bmerge|\bcommit|worktree|--|\bnemia [a-z]+ /i.exec(said);
  if (told) throw new Refused(`the page's own words say nothing of git and repeat no command — it says "${told[0]}"`);
}

/** Where each tab stands and what it says: its left and top edges, its count and the tone of its count. */
const tabsDrawn = (page: Page) =>
  Promise.all(
    TABS.map((name) =>
      runsTabOf(page, name).evaluate((tab) => {
        const box = tab.getBoundingClientRect();
        return {
          at: `${Math.round(box.left)},${Math.round(box.top + document.querySelector('main[data-frame-page]')!.scrollTop)}`,
          chip: `${tab.getAttribute('data-count-chip')} ${tab.getAttribute('data-count-tone')}`,
        };
      }),
    ),
  );

/**
 * The three parts as the api counts them: a card for every run that waits and no row of it, and beneath them two tabs, In flight, open on
 * a visit, with a row for every run in flight or open on the runs it started, and Finished with a page of the finished. The waiting runs'
 * chip says the api's count in their colour, and each tab its own, lit while it is open and quiet while it is closed; neither tab moves
 * when the other opens, only the open one's table is drawn, and nothing is left of the list the page was.
 */
async function threeParts(page: Page, open: OpenRuns, finished: FinishedPage) {
  await agrees(page, open);
  await expectTexts(page.getByRole('heading', { level: 1 }), ['Runs'], "the page's header is its name");
  const heads = (await page.getByRole('heading', { level: 2 }).allTextContents()).map((head) => head.replace(/^\d+/, '').trim());
  if (heads.join('|') !== 'Waiting on you') throw new Refused(`what waits on you is the one part under a heading — ${heads.join(', ')}`);
  const flying = open.counts.inFlight + open.counts.onParts;
  if (open.counts.waiting < 2 || flying < 2 || open.counts.finished < 2)
    throw new Refused(`the seed holds runs of each part — ${JSON.stringify(open.counts)}`);
  const waiting = await section(page, 'waiting')
    .locator('[data-count-chip]')
    .evaluate((tag) => `${tag.getAttribute('data-count-chip')} ${tag.getAttribute('data-count-tone')}`);
  if (waiting !== `${open.counts.waiting} yours`)
    throw new Refused(`the waiting chip says the api's count, ${open.counts.waiting}, in your colour — it says ${waiting}`);
  await expectCount(section(page, 'waiting').locator('article[data-run]'), open.counts.waiting, 'every run the bell counts gets a card');
  if ((await runsTabOf(page, 'in-flight').getAttribute('aria-selected')) !== 'true')
    throw new Refused('a visit of the page opens In flight — its tab is not the open one');
  const places: string[] = [];
  for (const [name, rows, chips, what] of [
    ['in-flight', flying, `${flying} rest|${open.counts.finished} quiet`, 'every run in flight gets a row'],
    [
      'finished',
      Math.min(FINISHED_SIZE, finished.total),
      `${flying} quiet|${open.counts.finished} rest`,
      'the finished runs are one page of nine',
    ],
  ] as const) {
    await openRunsTab(page, name);
    await expectCount(section(page, name).locator('tr[data-run]'), rows, what);
    await expectCount(page.locator('[data-runs-page] table'), 1, `with ${name} open, its table is the only one drawn`);
    await expectBeneath(section(page, name), section(page, 'waiting'), `the ${name} runs are beneath what waits on you`);
    for (const run of open.waiting) {
      await expectCount(cardOf(page, run.id), 1, `${run.id}, which waits on you, has one card`);
      await expectCount(page.locator(`tr[data-run="${run.id}"]`), 0, `and no row: ${run.id} is a card and only a card`);
    }
    const tabs = await tabsDrawn(page);
    const said = tabs.map((tab) => tab.chip).join('|');
    if (said !== chips) throw new Refused(`with ${name} open, the tabs say the api's counts, ${chips} — they say ${said}`);
    places.push(tabs.map((tab) => tab.at).join(' '));
    await wordsPlain(page);
  }
  if (places[0] !== places[1]) throw new Refused(`neither tab moves when the other opens — ${places.join(', then ')}`);
  await openRunsTab(page, 'in-flight');
  await expectCount(
    page.locator('[data-in-flight], [data-to-decide], [data-filtered-out], [data-torn-down], main [role="switch"]'),
    0,
    'no switch, nothing to decide from the list',
  );
  if (/\d+s\b/.test(await section(page, 'in-flight').innerText()))
    throw new Refused('no time on the page counts seconds: each is a fact to the minute');
}

/**
 * The card of `run` says how long it has waited on a person this time, since the api's `waitingSince`, and nothing where it is null:
 * its present wait at the instant of the answer the page drew it from (`given`), never of the check's own read a moment later.
 */
async function waitSaid(page: Page, run: WaitingRun, given: () => Given) {
  const figure = cardOf(page, run.id).locator('[data-waited]');
  if (run.waitingSince === null)
    return await expectCount(figure, 0, `the card of ${run.id}, whose wait the api does not date, says no wait`);
  await expectNone(async () => {
    const open = given().open;
    const drawn = open?.waiting.filter(judged).find((waiting) => waiting.id === run.id);
    if (!open || !drawn) return `the page was given no RunList of the runs not finished holding ${run.id} to draw its card against`;
    const wait = presentWait(drawn, new Date(open.asOf));
    const said = (await figure.allInnerTexts()).map((text) => text.trim().toLowerCase());
    return said.length === 1 && wait !== null && said[0] === `waited ${wait}`
      ? null
      : `it says "${said.join(' | ')}", and its present wait is ${wait}`;
  }, `the card of ${run.id} says how long it has waited this time, since ${run.waitingSince}`);
}

/** The whole minutes a figure says, of `2h 05m` or `25m`; none for `under 1m` and `none`. */
const minutesIn = (said: string) => {
  const [, h, m] = /(?:(\d+)h)?\s*(?:(\d+)m)?$/.exec(said.replace(/^under 1m$/, '')) ?? [];
  return Number(h ?? 0) * 60 + Number(m ?? 0);
};

/**
 * REGATED, at its second gate: its card says the present wait, minutes long, while the api keeps every wait on a person summed, over
 * twenty minutes. A card that read the sum would say the sum's figure.
 */
async function secondGate(page: Page, open: OpenRuns) {
  const run = open.waiting.filter(judged).find((waiting) => waiting.id === REGATED.id);
  if (!run?.clock || run.waitingSince === null) throw new Refused(`${REGATED.id} waits on you, and the api dates its present wait`);
  const [present, summed] = [Date.parse(open.asOf) - Date.parse(run.waitingSince), run.clock.personMs];
  if (present >= 10 * 60_000 || summed < 20 * 60_000)
    throw new Refused(`the api dates ${REGATED.id}'s wait from its second gate: ${present} ms of ${summed} ms waited in all`);
  const card = cardOf(page, run.id);
  await card.scrollIntoViewIfNeeded();
  const waited = minutesIn(
    (await card.locator('[data-waited]').innerText())
      .trim()
      .toLowerCase()
      .replace(/^waited /, ''),
  );
  if (waited < 1 || waited >= 10)
    throw new Refused(`the card of ${REGATED.id} says its wait at the second gate, a few minutes — it says ${waited} minutes`);
  await photograph(card, path.join(OUT, `runs-card-second-gate-${await themeOf(page)}.png`));
}

/**
 * A waiting run's card says its meta line (its id's end, its whole id on hover), its title as a link, the yellow chip of the step it
 * waits on you at and the words of what is asked (`nowOf`), left to its Approve or Answer where it holds one, its own steps as a short
 * rail, each bar a button that opens its step's card, and one quiet button, which opens the run's page.
 */
async function cardSays(page: Page, run: WaitingRun) {
  const card = cardOf(page, run.id);
  const open = `[href="/runs/${run.id}"]`;
  const now = nowOf(run);
  if (!now) throw new Refused(`${run.id}, which waits on you, has a step it is on now`);
  await expectCount(card.locator('[data-now-word]'), 0, `the card of ${run.id} names its step in its graph, with no chip`);
  await expectCount(card.locator(`[data-run-steps] [data-step="${now.step}"]`), 1, `the graph of ${run.id} draws its step now`);
  if ((await card.getAttribute('data-tone')) !== 'yours')
    throw new Refused(`the card of ${run.id} is drawn in yellow, the tone of a run that waits on you`);
  const actions = await card.locator('[data-approve], [data-answer]').count();
  const presses = actions + (await card.locator('[data-fix]').count());
  if (presses > 1) throw new Refused(`the card of ${run.id} holds one of Approve, Answer and Fix it at most — it holds ${presses}`);
  if (actions > 0)
    await expectCount(card.locator('[data-now-words]'), 0, `the card of ${run.id} leaves what is asked to its Approve or Answer`);
  else
    await expectTexts(
      card.locator('[data-now-words]'),
      [now.words.map((part) => (typeof part === 'string' || 'part' in part ? pieceWords(part) : part.run.slice(-4))).join(' ')],
      `the card of ${run.id} says what is asked of you`,
    );
  await expectTexts(card.getByRole('heading', { level: 3 }).locator(`a${open}`), [titleOf(run)], "the run's title, a link to its page");
  await expectTexts(card.locator(`[data-copy-text="${run.id}"] [data-run-id]`), [run.id.slice(-4)], "its id's end");
  if ((await tipsOf(card.locator('[data-run-id]'), "the card's id")).join() !== run.id)
    throw new Refused(`the card of ${run.id} says its whole id in the kit's tooltip`);
  await expectCount(card.locator('[data-run-steps] [data-step]'), run.steps.length, 'its own steps as its graph');
  await expectCount(card.locator('[data-step-name]'), 0, 'a graph that names no step under its nodes');
  await expectTexts(card.locator(`a[data-cut-button]${open}`), [OPENS], "one quiet button, which opens the run's page");
  await expectCount(
    card.locator('[data-cut-button]'),
    1 + presses,
    'and no other but Approve, Answer or Fix it, by what the run waits on you for',
  );
  await expectCount(
    card.locator('button[data-step-bar]'),
    run.steps.length,
    'each node of its graph a button that opens its step in the sheet',
  );
  const clocks = await card.locator('button[data-clock-words]').count();
  if (clocks > 1) throw new Refused(`the card of ${run.id} draws its clock once — it draws ${clocks}`);
  await expectCount(
    card.locator('button:not([data-step-bar])'),
    1 + presses + (run.cost && run.tokens ? 1 : 0) + clocks,
    'and no control more than the copy of its id, its one press, and the previews of its clock and its cost: nothing is decided from the list',
  );
}

/** Whether a card's button stands under its rail, and how far its right edge is from the foot's. */
const footOf = (card: Locator) =>
  card.locator('[data-foot]').evaluate((foot) => {
    const [rail, button] = ['[data-run-steps]', 'a[data-cut-button]'].map((part) => foot.querySelector(part)!.getBoundingClientRect());
    return {
      below: Math.round(button.top) >= Math.round(rail.bottom),
      fromRight: Math.round(foot.getBoundingClientRect().right - button.right),
    };
  }) satisfies Promise<{ below: boolean; fromRight: number }>;

/** A window wider than the visit's, where the cards stand two side by side. */
const WIDE = 1680;

/**
 * The buttons of every card stand on a row of their own under its rail, at the card's right, in the window the visit is in and in one
 * `WIDE` across. The foot of `run`'s card is photographed at each width, and the window put back.
 */
async function footAtRight(page: Page, open: OpenRuns, run: WaitingRun) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  try {
    for (const [width, place] of [
      [size.width, 'visit'],
      [WIDE, 'wide'],
    ] as const) {
      await page.setViewportSize({ width, height: size.height });
      await expectNone(async () => {
        const at = await footOf(cardOf(page, run.id));
        return at.below && at.fromRight === 0 ? null : JSON.stringify(at);
      }, `${width} wide, the button of ${run.id}'s card is under its rail, at the card's right`);
      for (const other of open.waiting) {
        const at = await footOf(cardOf(page, other.id));
        if (!at.below || at.fromRight !== 0)
          throw new Refused(
            `${width} wide, the button of ${other.id}'s card is under its rail, at the card's right — ${JSON.stringify(at)}`,
          );
      }
      const foot = cardOf(page, run.id).locator('[data-foot]');
      await foot.scrollIntoViewIfNeeded();
      await photograph(foot, path.join(OUT, `runs-foot-${place}-${await themeOf(page)}.png`));
    }
  } finally {
    await page.setViewportSize(size);
  }
}

/** How wide and tall the copy control's glyph is drawn, in pixels. */
const GLYPH = 12;

/**
 * How far off `GLYPH` a side of the glyph may read, in pixels: a sixty-fourth, the finest step Chromium lays a box out in. A box's sides
 * are read as single-precision floats, so a glyph of 12 can read 12.00003; one drawn at any other size is off by a step at least.
 */
const LAYOUT_STEP = 1 / 64;

/** A copy control's glyph, as the browser reads its sides, and in whole pixels its gap from the id and the line that holds both. */
const copyOf = (holder: Locator) =>
  holder.evaluate((copy) => {
    const box = (part: string) => copy.querySelector(part)!.getBoundingClientRect();
    const [glyph, id] = [box('[data-copy-glyph]'), box('[data-run-id]')];
    return {
      glyph: [glyph.width, glyph.height],
      gap: Math.round(glyph.left - id.right),
      line: Math.round(copy.getBoundingClientRect().height),
    };
  }) satisfies Promise<{ glyph: number[]; gap: number; line: number }>;

/**
 * The copy control as the canvas draws it, on a card and in each table: its glyph 12 pixels across (`GLYPH`, within `LAYOUT_STEP`), 7 from
 * the id; and on a card its line, the meta line, 18 pixels tall (body-small's line), over the title.
 */
async function copyDrawn(page: Page, open: OpenRuns, finished: FinishedPage) {
  const card = cardOf(page, open.waiting[0].id);
  const holders: Array<[Locator, string, (typeof TABS)[number]]> = [
    [card.locator('[data-copy-text]'), 'a card', 'in-flight'],
    [section(page, 'in-flight').locator('tr[data-run] [data-copy-text]').first(), 'a row in flight', 'in-flight'],
    [section(page, 'finished').locator(`tr[data-run="${finished.runs[0].id}"] [data-copy-text]`), 'a finished row', 'finished'],
  ];
  for (const [holder, where, tab] of holders) {
    await openRunsTab(page, tab);
    const drawn = await copyOf(holder);
    if (drawn.glyph.some((side) => Math.abs(side - GLYPH) >= LAYOUT_STEP) || drawn.gap !== 7)
      throw new Refused(`the copy control of ${where} draws its glyph ${GLYPH} pixels across, 7 from the id — ${JSON.stringify(drawn)}`);
  }
  const over = await card.locator('[data-copy-text]').evaluate((copy) => {
    const title = copy.closest('article')!.querySelector('h3')!.getBoundingClientRect();
    return Math.round(title.top - copy.getBoundingClientRect().bottom);
  });
  const { line } = await copyOf(holders[0][0]);
  if (line !== 18 || over < 0) throw new Refused(`on a card the id's line is 18 pixels tall, over the title — ${line} tall, ${over} over`);
}

/** A title long enough to run under the copy control over it, and short enough to stay on one line of a card. */
const OVER = 'A title that runs under the copy control';

/**
 * A press on a card's title opens the run, on its highest row too, nearest the copy control's target: with a title that runs under
 * the control written into the first card and taken out again, the point a pixel inside the title's upper edge, under the control's
 * centre, answers the title's link.
 */
async function titleKeepsItsBox(page: Page, open: OpenRuns) {
  const card = cardOf(page, open.waiting[0].id);
  await card.scrollIntoViewIfNeeded();
  const hit = await card.evaluate((article, over) => {
    const link = article.querySelector('h3 a')!;
    const text = document.createTreeWalker(link, NodeFilter.SHOW_TEXT).nextNode()!;
    const was = text.nodeValue;
    text.nodeValue = over;
    try {
      const button = article.querySelector('[data-copy-text] button')!.getBoundingClientRect();
      const [x, cy] = [button.left + button.width / 2, button.top + button.height / 2];
      const rows = [...link.getClientRects()];
      const row = rows[0];
      const at = document.elementFromPoint(x, row.top + 1);
      return {
        rows: rows.length,
        under: x > row.left && x < row.right,
        below: Math.round(row.top - cy),
        title: at?.closest('a') === link,
        tag: at?.tagName ?? 'nothing',
      };
    } finally {
      text.nodeValue = was;
    }
  }, OVER);
  if (hit.rows !== 1 || !hit.under || hit.below >= 24)
    throw new Refused(`the title written runs under the copy control, near its target — ${JSON.stringify(hit)}`);
  if (!hit.title)
    throw new Refused(`a press on the highest row of a card's title, under the copy control, opens the run — it lands on ${hit.tag}`);
}

/** The element the keyboard is on. */
const focused = (page: Page) => page.locator(':focus') satisfies Locator;

/** The tooltip that shows. */
const tooltip = (page: Page) => page.locator('[data-slot="tooltip"]') satisfies Locator;

/**
 * Rests the pointer on `button` and waits for the preview it opens. Refused, it says what it waited for and what the page showed in its
 * place: where the button stood as the pointer came to it, where it stands now, and whether the button is under the pointer.
 * @param button The figure whose preview opens.
 * @param what What the page asserts, for the refusal.
 */
async function restOn(button: Locator, what: string) {
  const page = button.page();
  await button.hover();
  const aimed = await button.boundingBox();
  await expectNone(async () => {
    if (await tooltip(page).first().isVisible()) return null;
    const [now, under] = [await button.boundingBox(), await button.evaluate((at) => at.matches(':hover'))];
    const at = (box: typeof now) => (box ? `${box.x},${box.y}, ${box.width} by ${box.height}` : 'nowhere');
    return `waited for a tooltip to show, and none does: the button stood at ${at(aimed)} as the pointer came to it and stands at ${at(now)}, ${under ? 'under the pointer' : 'the pointer off it'}`;
  }, what);
}

/**
 * The keyboard's path over COSTLY's card: its copy control, which Enter presses; from its title, Tab reaches the rail's bars; from the
 * last bar its cost, whose preview opens on focus with the run's tokens and closes on Escape, asking the api nothing; then the button.
 * The preview is photographed.
 */
async function byKeyboard(page: Page, run: WaitingRun) {
  const card = cardOf(page, run.id);
  await card.scrollIntoViewIfNeeded();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const asked: string[] = [];
  const hear = (request: { url(): string }) => void (request.url().includes(`/api/runs/${run.id}`) && asked.push(request.url()));
  await card.locator('[data-copy-text] button').focus();
  await page.keyboard.press('Enter');
  await expectVisible(card.locator('[data-copy-text][data-copied]'), 'Enter on the copy control copies, and the control says so');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (copied !== run.id) throw new Refused(`the copy control copies the run's whole id, ${run.id} — the clipboard holds "${copied}"`);
  await expectTexts(card.locator('[data-copy-text] [role="status"]'), ['Copied'], 'and says it to a screen reader');
  await card.getByRole('heading', { level: 3 }).locator('a').focus();
  for (let pressed = 0; pressed < 6 && !(await card.locator('button[data-step-bar]:focus').count()); pressed += 1)
    await page.keyboard.press('Tab');
  await expectVisible(
    card.locator('button[data-step-bar]').first().locator(':scope:focus'),
    "Tab from the title reaches the rail's first bar",
  );
  await card.locator('button[data-step-bar]').last().focus();
  await page.keyboard.press('Escape');
  await expectCount(page.locator('[data-slot="tooltip"] [data-step-glance]'), 0, "Escape on the rail's last bar leaves no glance open");

  page.on('request', hear);
  await page.keyboard.press('Tab');
  await expectVisible(card.locator('[data-cost] button[data-cost-words]:focus'), 'Tab from the last bar reaches the cost');
  await expectVisible(tooltip(page), 'and its preview opens on focus, with no pointer');
  const head = (await tooltip(page).locator('[data-slot="tooltip-headline"]').innerText()).trim();
  if (!head.startsWith(COSTLY.cost)) throw new Refused(`the cost's preview is headed by the cost, ${COSTLY.cost} — it says "${head}"`);
  if ((await tooltip(page).locator('[data-breakdown-row]').count()) < 2) throw new Refused("the cost's preview has the tokens' rows");
  const described = await focused(page).getAttribute('aria-describedby');
  if (!described) throw new Refused('the cost is described by its preview while it shows');
  await photograph(page, path.join(OUT, `runs-tooltip-cost-${await themeOf(page)}.png`));
  await page.keyboard.press('Escape');
  await expectCount(tooltip(page), 0, 'Escape closes it');
  page.off('request', hear);
  await page.keyboard.press('Tab');
  await expectVisible(card.locator('a[data-cut-button]:focus'), 'then Tab reaches the button that opens the run');
  if (asked.length)
    throw new Refused(`a preview opens with no request: the light answer carries its rows — the page asked ${asked.join(', ')}`);
}

/**
 * From the table in flight the keyboard goes back to the tabs, reaches Finished with an arrow, opens it with Enter and goes down into its
 * table; there it reaches a row, then, with the arrow keys, the title's link and the copy control, which Enter presses: no pointer.
 */
async function tableByKeyboard(page: Page, finished: FinishedPage) {
  const run = finished.runs[0];
  const row = section(page, 'finished').locator(`tr[data-run="${run.id}"]`);
  await openRunsTab(page, 'in-flight');
  await section(page, 'in-flight').locator('tr[data-run]').last().focus();
  await page.keyboard.press('Shift+Tab');
  await expectVisible(runsTabOf(page, 'in-flight').and(focused(page)), 'Shift and Tab from the table in flight reach its tab');
  await page.keyboard.press('ArrowRight');
  await expectVisible(runsTabOf(page, 'finished').and(focused(page)), 'the arrow moves to Finished');
  await page.keyboard.press('Enter');
  await expectVisible(row, 'and Enter opens it');
  await row.scrollIntoViewIfNeeded();
  await page.keyboard.press('Tab');
  await expectNone(async () => {
    const at = await focused(page).evaluate((element) => element.closest('section')?.getAttribute('data-section') ?? null);
    return at === 'finished' ? null : `the keyboard is in ${at}`;
  }, 'and Tab from its tab reaches the finished table');
  const reach = async (target: Locator, what: string) => {
    for (let pressed = 0; pressed < 12 && (await target.evaluate((element) => element !== document.activeElement)); pressed += 1)
      await page.keyboard.press('ArrowRight');
    if (await target.evaluate((element) => element !== document.activeElement))
      throw new Refused(`the arrow keys reach ${what} of the first finished row — they do not`);
  };
  await reach(row.locator(`a[href="/runs/${run.id}"]`), "the title's link");
  await reach(row.locator('[data-copy-text] button'), 'the copy control');
  await page.keyboard.press('Enter');
  await expectVisible(row.locator('[data-copy-text][data-copied]'), 'Enter on the copy control of a finished row copies its id');
  const edges = await page
    .locator('section[data-section="finished"] [data-run-id]')
    .evaluateAll((all) => all.map((id) => `${id.closest('[data-copied]') ? 'copied' : 'rest'} ${getComputedStyle(id).color}`));
  const [lit, rest] = [edges.filter((edge) => edge.startsWith('copied')), new Set(edges.filter((edge) => edge.startsWith('rest')))];
  if (lit.length !== 1 || rest.size !== 1 || rest.has(lit[0].replace('copied', 'rest')))
    throw new Refused(`the id just copied takes another colour than the others, for a moment — ${edges.join(' | ')}`);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (copied !== run.id)
    throw new Refused(`a finished row shows its id's end and copies it whole, ${run.id} — the clipboard holds "${copied}"`);
}

/** The points `across` to each side of `control`'s centre, `up` above it and `down` below it that do not answer the control. */
const missed = (control: Locator, across: number, up: number, down: number) =>
  control.evaluate(
    (button, [dx, above, below]) => {
      const box = button.getBoundingClientRect();
      const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
      const points: Array<[number, number]> = [
        [cx - dx, cy],
        [cx + dx, cy],
        [cx, cy - above],
        [cx, cy + below],
      ];
      return points.flatMap(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        if (hit?.closest('button') === button) return [];
        const at = hit ? `${hit.tagName.toLowerCase()}.${hit.className.toString().slice(0, 60)}` : 'nothing';
        return [`${Math.round(x - cx)},${Math.round(y - cy)} (${at})`];
      });
    },
    [across, up, down] as const,
  ) satisfies Promise<string[]>;

/**
 * What the page guarantees a finger on a copy control: 48 pixels across everywhere; on a card from 24 above its centre to 12 below
 * it, where the title under it begins; in a table 40 down, from 24 above its centre to 16 below, where the target of the next row's control
 * begins. Probed a pixel inside each edge, the pointer away so that no step's card stands open; and the probe refuses a control whose
 * target something clips. Each is brought to the middle of what scrolls both ways, since a card part out of its row is cut there.
 */
async function finger(page: Page, open: OpenRuns, finished: FinishedPage) {
  const controls: Array<[Locator, number, number, string, (typeof TABS)[number]]> = [
    [cardOf(page, open.waiting[0].id).locator('[data-copy-text] button'), 23, 11, 'a card', 'in-flight'],
    [section(page, 'in-flight').locator('tr[data-run] [data-copy-text] button').first(), 23, 15, 'a row in flight', 'in-flight'],
    [
      section(page, 'finished').locator(`tr[data-run="${finished.runs[1].id}"] [data-copy-text] button`),
      23,
      15,
      'a finished row',
      'finished',
    ],
  ];
  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expectCount(page.locator('[data-slot="tooltip"]'), 0, 'no tooltip left open by an earlier step, over a control it probes');
  await expectCount(page.locator('[data-slot="tooltip"] [data-step-glance]'), 0, 'no glance left open by a pointer resting on a bar');
  for (const [control, up, down, where, tab] of controls) {
    await openRunsTab(page, tab);
    await page.mouse.move(0, 0);
    await control.evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'center' }));
    const off = await missed(control, 23, up, down);
    if (off.length)
      throw new Refused(
        `the copy control of ${where} answers a finger 48 across, from ${up + 1} above its centre to ${down + 1} below — not at ${off.join(' and ')} of its centre`,
      );
  }
  const clip = await page.addStyleTag({ content: '[data-copy-text] { overflow: hidden }' });
  const off = await missed(controls[2][0], 23, 23, 15);
  await clip.evaluate((style) => (style as HTMLStyleElement).remove());
  if (!off.length) throw new Refused('the probe refuses a copy control whose target is clipped — it found nothing cut');
}

/**
 * The Time column of both tables says the run's time at work, which is what `runClock` writes for a row at the instant of the answer
 * the page drew it from (`given`; the finished page's clocks stand still), and never its wall time: a run
 * that waited an hour for others to land said `1h 33m` while it had worked for minutes, and one that has filed nothing says `not
 * started`. A preview over the words breaks that clock down — the rows the run page's Took tile shows, with the wall time as the
 * foot — opened by the keyboard alone, with no request heard, and closed by Escape. Both tables, and the open preview, are pictured.
 */
async function clocksSay(page: Page, finished: FinishedPage, given: () => Given) {
  type Clocked = ListedRun | FinishedPage['runs'][number];
  const drawnWith = (where: (typeof TABS)[number]) => {
    if (where === 'finished')
      return { at: Date.parse(finished.asOf), done: true, runs: finished.runs } satisfies {
        at: number;
        done: boolean;
        runs: readonly Clocked[];
      } | null;
    const open = given().open;
    return (open ? { at: Date.parse(open.asOf), done: false, runs: open.inFlight.filter(judged) } : null) satisfies {
      at: number;
      done: boolean;
      runs: readonly Clocked[];
    } | null;
  };
  let wallsDiffered = 0;
  for (const where of TABS) {
    await openRunsTab(page, where);
    let said: { words: string[]; runs: readonly Clocked[] } = { words: [], runs: [] };
    await expectNone(async () => {
      const drawn = drawnWith(where);
      if (!drawn) return 'the page was given no RunList of the runs not finished to draw its rows against';
      const words = await section(page, where)
        .locator('tr[data-run] [data-clock] [data-clock-words]')
        .evaluateAll((all) => all.map((at) => (at.textContent ?? '').trim()));
      said = { words, runs: drawn.runs };
      const want = drawn.runs.map((run) => runClock(run, drawn.at, drawn.done, 'row').words);
      return words.join('|') === want.join('|') ? null : `expected ${want.join(', ')}, found ${words.join(', ')}`;
    }, `the ${where} Time column says the time at work, against the instant of the answer the page drew`);
    wallsDiffered += said.runs.filter((run, i) => said.words[i] !== durationWords(run.wallMs, 'minute')).length;
    await photograph(section(page, where), path.join(OUT, `runs-table-${where}-${await themeOf(page)}.png`));
  }
  if (!wallsDiffered)
    throw new Refused("the seed holds a run whose wall time is not its time at work: without one the column's words prove nothing");

  for (const where of TABS) {
    await openRunsTab(page, where);
    const row = section(page, where).locator('tr[data-run]').first();
    const id = await row.getAttribute('data-run');
    const asked: string[] = [];
    const hear = (request: { url(): string }) => void (request.url().includes(`/api/runs/${id}`) && asked.push(request.url()));
    await row.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    page.on('request', hear);
    await restOn(row.locator('[data-clock] button'), `the Time cell of a ${where} row opens its preview on a resting pointer`);
    const rows = await tooltip(page)
      .locator('[data-breakdown-row]')
      .evaluateAll((all) => all.map((row) => row.getAttribute('data-breakdown-row') ?? ''));
    for (const what of ['Sessions at work', 'Checks running', 'Waiting on you', 'Queued for a slot', 'Waiting on other runs'])
      if (!rows.includes(what)) throw new Refused(`the ${where} preview holds the run page's own rows — it holds ${rows.join(', ')}`);
    await expectVisible(tooltip(page).locator('[data-breakdown-row="Waiting on you"] dd'), 'each row with its figure');
    page.off('request', hear);
    if (asked.length)
      throw new Refused(`the preview opens with no request: the row carries its clock — the page asked ${asked.join(', ')}`);
    await page.mouse.move(0, 0);
    await expectCount(tooltip(page), 0, 'the pointer gone, it closes');

    await reachClock(page, row, where);
    await expectVisible(tooltip(page), `and the ${where} row's clock opens it on focus too, with no pointer`);
    const described = await focused(page).getAttribute('aria-describedby');
    if (!described) throw new Refused(`the ${where} Time cell is described by its preview while it shows`);
    await photograph(page, path.join(OUT, `runs-clock-preview-${where}-${await themeOf(page)}.png`));
    await page.keyboard.press('Escape');
    await expectCount(tooltip(page), 0, 'Escape closes it');
  }
}

/**
 * What the page writes into the runs' answers, in the browser alone, for each table's Cost cell to be read: the seed prices no run in
 * flight and none on the finished page. The first row in flight costs `≥$3.21`, a session of it unmeasured; the first finished row
 * `$1.07`, every session measured. Each one's tokens add up kind by kind to their total.
 */
const PRICED = {
  'in-flight': {
    cost: { usd: 3.21, measured: 2, unmeasured: 1, said: '≥$3.21' },
    tokens: {
      total: 2_480_000,
      input: 2_300_000,
      output: 180_000,
      cacheRead: 2_050_000,
      cacheWrite: 190_000,
      uncached: 60_000,
      measured: 2,
      unmeasured: 1,
      said: '≥2.48M tokens',
      split: '',
    },
  },
  finished: {
    cost: { usd: 1.07, measured: 1, unmeasured: 0, said: '$1.07' },
    tokens: {
      total: 812_400,
      input: 776_000,
      output: 36_400,
      cacheRead: 701_000,
      cacheWrite: 47_000,
      uncached: 28_000,
      measured: 1,
      unmeasured: 0,
      said: '812k tokens',
      split: '',
    },
  },
};

/** The runs of each table an answer at `url` carries, if it is one of the two RunLists by state the runs page reads. */
const rowsAt = (url: URL, body: unknown) => {
  const field = url.pathname === '/api/runs' ? url.searchParams.get('fieldSelector') : null;
  const items = (body as Partial<RunList>).items ?? [];
  if (field === OPEN_SELECTOR)
    return [['in-flight', items.filter((run) => run.status.state === 'inFlight')]] satisfies Array<[keyof typeof PRICED, RunList['items']]>;
  return (field === FINISHED_SELECTOR ? [['finished', items]] : []) satisfies Array<[keyof typeof PRICED, RunList['items']]>;
};

/** An answer of the runs page with each table's first run priced (`PRICED`), in its status. */
const pricedIn = <T>(url: URL, body: T) => {
  for (const [table, rows] of rowsAt(url, body)) if (rows[0]) Object.assign(rows[0].status, PRICED[table]);
  return body satisfies T;
};

/** The runs page's two answers with each table's first row priced, routed in the page and let go by `back`. */
async function pricedRows(page: Page) {
  const isRuns = (url: URL) => rowsAt(url, { items: [] }).length > 0;
  await page.route(isRuns, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: pricedIn(new URL(route.request().url()), await response.json()) });
  });
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  const read = async (pathname: string) => pricedIn(new URL(pathname, page.url()), await answered<RunList>(page, pathname));
  const open = openOf(await read(runListPath(undefined, { fieldSelector: OPEN_SELECTOR })));
  const finished = finishedOf(await read(runListPath(undefined, { fieldSelector: FINISHED_SELECTOR, limit: String(FINISHED_SIZE) })));
  const back = async () => {
    await page.unroute(isRuns);
    await page.reload({ waitUntil: 'load' });
    await idle(page);
  };
  return { open, finished, back } satisfies { open: OpenRuns; finished: FinishedPage; back: () => Promise<void> };
}

/**
 * Each table's Cost cell opens a preview of its run's tokens by kind, from the row the list carries and asking the api nothing: on a
 * resting pointer, and on the keyboard's focus, which Escape closes. Its head is the cost's words over the total, its rows the kinds the
 * board's own rule gives (`tokensBreakdown`), and the words keep inside their cell. The rows are priced by the page itself (`PRICED`):
 * the one in flight, a session of which measured no tokens, heads with `≥`; the finished one, whole, without.
 */
async function costsSay(page: Page) {
  const priced = await pricedRows(page);
  try {
    const short = await costSays(page, 'in-flight', priced.open.inFlight.filter(judged));
    if (!short.includes('≥2.48M tokens'))
      throw new Refused(`a run a session of which measured no tokens says its total is the least it was, with ≥ — it says "${short}"`);
    const whole = await costSays(page, 'finished', priced.finished.runs);
    if (whole.includes('≥')) throw new Refused(`a run every session of which measured its tokens says no ≥ — it says "${whole}"`);
  } finally {
    await priced.back();
  }
}

/** That the first row of `runs` with a cost and tokens, in the table `where`, opens the preview of its tokens; its headline as shown. */
async function costSays(page: Page, where: 'in-flight' | 'finished', runs: readonly ListedRun[]) {
  const run = runs.find((r) => r.cost && r.tokens);
  if (!run?.cost || !run.tokens) throw new Refused(`a ${where} row has a cost and tokens, for its preview to be read`);
  const want = tokensBreakdown(run.tokens, run.cost.said);
  await openRunsTab(page, where);
  const row = section(page, where).locator(`tr[data-run="${run.id}"]`);
  const over = await row.locator('[data-cost] [data-cost-words]').evaluate((text) => {
    const cell = text.closest('td')!;
    const room = cell.getBoundingClientRect().right - parseFloat(getComputedStyle(cell).paddingRight);
    return Math.round(text.getBoundingClientRect().right - room);
  });
  if (over > 0) throw new Refused(`the ${where} cost's words keep inside their cell — they run ${over} px past it`);
  const asked: string[] = [];
  const hear = (request: { url(): string }) => void (request.url().includes(`/api/runs/${run.id}`) && asked.push(request.url()));
  await row.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  page.on('request', hear);
  await restOn(row.locator('[data-cost] button'), `the Cost cell of a ${where} row opens its preview on a resting pointer`);
  await expectTexts(tooltip(page).locator('[data-slot="tooltip-headline"]'), [want.head], "headed by the cost's words over its tokens");
  const head = (await tooltip(page).locator('[data-slot="tooltip-headline"]').innerText()).trim();
  await expectTexts(
    tooltip(page).locator('[data-breakdown-row] dt'),
    want.rows.map((r) => r.what),
    'its rows are the kinds the tokens are counted in',
  );
  await expectTexts(
    tooltip(page).locator('[data-breakdown-row] dd'),
    want.rows.map((r) => r.said),
    'each with its count',
  );
  page.off('request', hear);
  if (asked.length) throw new Refused(`the preview opens with no request: the row carries its tokens — the page asked ${asked.join(', ')}`);
  await page.mouse.move(0, 0);
  await expectCount(tooltip(page), 0, 'the pointer gone, it closes');

  await reachClock(page, row, where, 'cost');
  await expectVisible(tooltip(page), `and the ${where} row's cost opens it on focus too, with no pointer`);
  await photograph(page, path.join(OUT, `runs-cost-preview-${where}-${await themeOf(page)}.png`));
  await page.keyboard.press('Escape');
  await expectCount(tooltip(page), 0, 'Escape closes it');
  return head;
}

/** The two RunLists by state as the page itself was last given them, the open one and the finished runs' first page. */
type Given = { open?: OpenRuns; finished?: FinishedPage };

/**
 * The two RunLists by state as the page itself was last given them, kept as each answer arrives: each one's `asOf` is the instant its
 * rows drew their words against. `answered` reads the api apart from the page and a moment later, so near a minute's edge its `asOf`
 * says another word than the page drew.
 */
function answersDrawn(page: Page) {
  const last: Given = {};
  const seen = (response: Response) => {
    const url = new URL(response.url());
    const field = url.pathname === '/api/runs' ? url.searchParams.get('fieldSelector') : null;
    const keep =
      field === OPEN_SELECTOR
        ? (body: RunList) => void (last.open = openOf(body))
        : field === FINISHED_SELECTOR && !url.searchParams.has('continue')
          ? (body: RunList) => void (last.finished = finishedOf(body))
          : null;
    if (keep && response.ok()) response.json().then(keep, () => undefined);
  };
  page.on('response', seen);
  return { last: () => ({ ...last }), stop: () => page.off('response', seen) } satisfies { last: () => Given; stop: () => void };
}

/** How each heading of the table that is open is written: its case, its size and its weight. */
const headsDrawn = (page: Page) =>
  page.locator('[data-runs-page] th').evaluateAll((all) =>
    all.map((th) => {
      const style = getComputedStyle(th.querySelector('[data-slot=typography]') ?? th);
      return `${style.textTransform} ${style.fontSize} ${style.fontWeight}`;
    }),
  );

/**
 * A row in flight and a finished row say their plain facts: the id's end, the factory and workflow; in flight
 * the chip of what it does now in the tone `nowOf` gives it, its words never cut, and its rail; finished, how it ended, red only when it
 * failed, and when.
 */
async function rowsSay(page: Page, open: OpenRuns, finished: FinishedPage, given: () => Given) {
  await openRunsTab(page, 'in-flight');
  const flying = open.inFlight.filter(judged)[0];
  const row = section(page, 'in-flight').locator(`tr[data-run="${flying.id}"]`);
  await expectTexts(row.locator(`a[href="/runs/${flying.id}"]`), [titleOf(flying)], 'a row in flight says its title, a link to the run');
  await expectTexts(row.locator(`[data-copy-text="${flying.id}"] [data-run-id]`), [flying.id.slice(-4)], "its id's end");
  if ((await tipsOf(row.locator('[data-run-id]'), "the row's id")).join() !== flying.id)
    throw new Refused(`the row of ${flying.id} says its whole id in the kit's tooltip`);
  await expectCount(row.locator('[data-run-steps] [data-step]'), flying.steps.length, 'its own steps as a rail');
  const flights = open.inFlight.filter(judged);
  await expectCount(section(page, 'in-flight').locator('[data-now-word]'), 0, 'a row in flight draws no chip: its graph names its step');
  for (const run of flights) {
    const now = nowOf(run);
    if (now)
      await expectCount(
        section(page, 'in-flight').locator(`tr[data-run="${run.id}"] [data-run-steps] [data-step="${now.step}"]`),
        1,
        `the graph of ${run.id} draws its step now, ${now.step}`,
      );
  }
  const cut = await section(page, 'in-flight')
    .locator('[data-now-words]')
    .evaluateAll((all) => all.filter((words) => words.scrollWidth > words.clientWidth + 1).map((words) => words.textContent));
  if (cut.length) throw new Refused(`what a run does now is never cut — ${cut.join(', ')}`);
  await expectTexts(section(page, 'in-flight').locator('th'), ['Run', 'Now'], 'the table in flight has its two columns');
  const heads = await headsDrawn(page);
  await openRunsTab(page, 'finished');
  await expectTexts(
    section(page, 'finished').locator('th'),
    ['Run', 'Finished', 'Time', 'Cost', 'Outcome'],
    'the finished table has its columns',
  );
  const inks = await section(page, 'finished')
    .locator('tr[data-run] [data-ended]')
    .evaluateAll((all) => all.map((ended) => `${ended.closest('tr')!.getAttribute('data-outcome')}|${getComputedStyle(ended).color}`));
  const [failedInk, restInk] = [inks.filter((ink) => ink.startsWith('failed|')), inks.filter((ink) => !ink.startsWith('failed|'))].map(
    (side) => new Set(side.map((ink) => ink.split('|')[1])),
  );
  if (restInk.size > 1 || failedInk.size > 1 || [...failedInk].some((ink) => restInk.has(ink)))
    throw new Refused(`an outcome is a plain word, red only when the run failed — ${inks.join(', ')}`);
  heads.push(...(await headsDrawn(page)));
  if (heads.length !== 7 || heads.some((head) => head !== 'uppercase 11px 600'))
    throw new Refused(
      `every heading of the two tables is in the look's small caps, the small label role in capitals — ${heads.join(', ')}`,
    );
  await expectTexts(
    section(page, 'finished').locator('tr[data-run] [data-ended]'),
    finished.runs.map((run) => ENDED[run.outcome].word),
    'each finished row says how it ended, newest finished first as the api pages them',
  );
  await expectTexts(
    section(page, 'finished').locator('tr[data-run] [data-run-id]'),
    finished.runs.map((run) => run.id.slice(-4)),
    "and its id's end",
  );
  await expectNone(async () => {
    const last = given().finished;
    if (!last) return 'the page was given no first page of the finished RunList to draw its rows against';
    const asOf = new Date(last.asOf);
    const whens = finished.runs.map((run) => agoWords(new Date(run.finishedAt), asOf));
    const said = await section(page, 'finished')
      .locator('tr[data-run]')
      .evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll('time')].map((time) => time.textContent).join('|')));
    return said.join() === whens.join() ? null : `expected ${whens.join(', ')}, found ${said.join(', ')}`;
  }, 'a finished row says how long ago it finished, as `agoWords` writes it');
  const titles = await tipsOf(section(page, 'finished').locator('tr[data-run] time'), "the finished rows' times");
  if (!titles.length || titles.some((title) => !/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M$/.test(title)))
    throw new Refused(`each of them carries the whole instant on hover — ${titles.join(', ')}`);
  const drawn = await section(page, 'finished')
    .locator('tr[data-run] time')
    .evaluateAll((all) =>
      all.map((time) => {
        const cell = time.closest('td')!;
        const box = cell.getBoundingClientRect();
        const style = getComputedStyle(cell);
        return {
          words: time.textContent ?? '',
          width: Math.round(time.scrollWidth),
          room: Math.round(box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)),
        };
      }),
    );
  const refused = agosRefused(drawn);
  if (refused !== null) throw new Refused(findingSaid(refused), { assertion: 'the finished table says its times', finding: refused });
  const at = { trail: [], next: finished.continue, count: finished.runs.length, total: finished.total, size: FINISHED_SIZE };
  await expectTexts(page.locator('[data-pager-rows]'), [rowsSaid(at)], 'the pager says the rows of the first page');
}

/**
 * Where a finished run's workflow link leads: its workflow's page in the run's place where the list says one (`workflowPage`), else the
 * Workflows page.
 */
const workflowAddress = (workflowPage: WorkflowPageAddress | null) =>
  (workflowPage
    ? {
        path: `/workflows/${encodeURIComponent(workflowPage.from)}/${encodeURIComponent(workflowPage.workflow)}`,
        search: {
          ...(workflowPage.factory ? { factory: workflowPage.factory } : {}),
          ...(workflowPage.repo ? { repo: workflowPage.repo } : {}),
        },
      }
    : { path: '/workflows', search: {} }) satisfies { path: string; search: Record<string, string> };

/** A URL's path and its search, read as the board writes them, the quotes of a JSON string taken off. */
const addressParts = (href: string) => {
  const url = new URL(href, 'http://board');
  const search = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, value.replace(/^"(.*)"$/, '$1')]));
  return { path: url.pathname, search } satisfies { path: string; search: Record<string, string> };
};

/**
 * Each finished row names the workflow it ran, by its folder's name, the folder whole on hover, linked as `WorkflowLink` links a run's
 * workflow, and its title, where cut to its room, is whole on hover too; the first row's workflow link, pressed, leads to that
 * workflow's page, and the page comes back to Runs, on Finished.
 */
async function workflowsSay(page: Page, finished: FinishedPage) {
  await openRunsTab(page, 'finished');
  const links = section(page, 'finished').locator('tr[data-run] a[data-workflow]');
  await expectTexts(
    links,
    finished.runs.map((run) => workflowNameOf(run.workflowDir)),
    "each finished row names its workflow, by its folder's name",
  );
  const folders = await tipsOf(links, "the finished rows' workflows");
  const said = (await links.evaluateAll((all) => all.map((link) => link.getAttribute('href') ?? ''))).map((href, i) => ({
    title: folders[i] ?? '',
    href,
  }));
  const wrong = finished.runs.flatMap((run, i) => {
    const want = workflowAddress(run.workflowPage);
    const got = addressParts(said[i]?.href ?? '');
    return said[i]?.title === run.workflowDir && JSON.stringify(got) === JSON.stringify(want)
      ? []
      : [`${run.id}: ${JSON.stringify(said[i])}, expected ${run.workflowDir} to ${JSON.stringify(want)}`];
  });
  if (wrong.length) throw new Refused(`each workflow is whole on hover and links to its page — ${wrong.join('; ')}`);
  const titles = section(page, 'finished').locator('tr[data-run] a[href^="/runs/"]');
  const cut = await titles.evaluateAll((all) => all.map((title) => title.scrollWidth - title.clientWidth > 1));
  const titled: string[] = [];
  for (const [i, isCut] of cut.entries()) if (isCut) titled.push(...(await tipsOf(titles.nth(i), "the finished rows' cut titles")));
  const whole = finished.runs.map(titleOf).filter((_, i) => cut[i]);
  if (titled.join('|') !== whole.join('|'))
    throw new Refused(`and each run's title cut to its room is whole on hover — ${titled.join(', ')}`);
  const [first] = finished.runs;
  if (!first) throw new Refused('the seed holds a finished run, to press its workflow');
  const want = workflowAddress(first.workflowPage);
  await links.first().click();
  await page.waitForURL((url) => url.pathname === want.path, { timeout: WAIT_MS });
  const at = addressParts(page.url());
  if (JSON.stringify(at) !== JSON.stringify(want))
    throw new Refused(`pressed, ${first.id}'s workflow leads to its page — at ${page.url()}, expected ${JSON.stringify(want)}`);
  await idle(page);
  await page.goBack();
  await page.waitForURL((url) => url.pathname === '/runs', { timeout: WAIT_MS });
  await expectCount(section(page, 'finished').locator('tr[data-run]'), finished.runs.length, 'back on Runs, Finished is still open');
}

/** What the browser draws of each element `marks` finds under the runs page: the facts of its type, and how it is cut and lit. */
const drawnOf = (page: Page, marks: string) =>
  page
    .locator('[data-runs-page]')
    .locator(marks)
    .evaluateAll((all) =>
      all.map((element) => {
        const style = getComputedStyle(element);
        const shape =
          element.closest('[data-cut-tag] [data-cut-shape]') ?? element.querySelector(':scope[role="tab"] [data-slot="tab-content"]');
        return {
          face: style.fontFamily,
          tracking: style.letterSpacing,
          cut: shape ? getComputedStyle(shape).clipPath : 'none',
          bars: style.backgroundImage,
          glow: style.boxShadow,
        };
      }),
    );

/** Refuses with `said` unless `marks` finds at least one element and each is drawn with `fact` at `want`. */
async function expectDrawn(page: Page, marks: string, fact: 'tracking' | 'cut', want: string, said: string) {
  const found = (await drawnOf(page, marks)).map((drawn) => drawn[fact]);
  if (!found.length || found.some((value) => value !== want)) throw new Refused(`${said} — ${marks}: ${found.join(', ') || 'none drawn'}`);
}

const TAG_CUT = 'polygon(0px 0px, calc(100% - 7px) 0px, 100% 7px, 100% 100%, 0px 100%)';

/** What the browser draws, on the tab that is open, of a run's titles and of the short ids, which stand in no box. */
async function titlesAndIds(page: Page) {
  await page.mouse.move(0, 0);
  const titles = await page
    .locator('[data-runs-page] [data-text-link]')
    .evaluateAll((all) => all.map((link) => getComputedStyle(link).textDecorationLine));
  if (!titles.length || titles.some((line) => line !== 'none'))
    throw new Refused(`a run's title carries no line at rest — ${titles.join(', ') || 'no title'}`);
  const ids = await page
    .locator('[data-runs-page] [data-run-id]')
    .evaluateAll((all) => all.map((id) => `${getComputedStyle(id).borderTopWidth} ${getComputedStyle(id).paddingLeft}`));
  if (!ids.length || ids.some((box) => box !== '0px 0px')) throw new Refused(`a short id stands in no box — ${ids.join(', ') || 'no id'}`);
}

/** What the browser draws of the rule under the page's name and of the bars of steps done, in the rails of the cards and in flight. */
async function lookRules(page: Page) {
  const rule = await page.locator('[data-page-name]').evaluate((name) => {
    const text = document.createRange();
    text.selectNodeContents(name.querySelector('[data-page-name-text]')!.firstChild!);
    const [word, lit, line] = [
      text.getBoundingClientRect(),
      name.querySelector('[data-page-rule-lit]')!,
      name.querySelector('[data-page-rule]')!,
    ];
    const at = lit.getBoundingClientRect();
    const under = Math.round(at.left) === Math.round(word.left) && Math.round(at.right) === Math.round(word.right);
    return `${under ? 'lit under the name' : `lit ${Math.round(at.width)}px under a ${Math.round(word.width)}px name`}, ${getComputedStyle(line).height} thick, ${getComputedStyle(name).paddingBottom} under the name`;
  });
  if (rule !== 'lit under the name, 1px thick, 18px under the name')
    throw new Refused(`the rule under the page's name is lit under the whole name — ${rule}`);
  const done = await page
    .locator('[data-runs-page] [data-step]')
    .evaluateAll((all) =>
      all
        .filter((bar) => ['verified', 'unverified'].includes((bar as HTMLElement).dataset.state ?? ''))
        .map((bar) => `${(bar as HTMLElement).dataset.state} ${getComputedStyle(bar.querySelector('svg > :last-child')!).fill}`),
    );
  const fills = new Set(done.map((bar) => bar.split(' ').slice(1).join(' ')));
  if (!done.some((bar) => bar.startsWith('unverified')) || fills.size !== 1 || fills.has('rgba(0, 0, 0, 0)'))
    throw new Refused(`a step done is filled, on a check or on its own word — ${done.join(' | ') || 'no step done in a rail'}`);
}

/**
 * The details of the look, as the browser draws them: each label role's tracking where it is written, the chips that say a state or a
 * count cut, the pager's buttons in the face of a heading, and only the step at work alive with a pulse.
 */
async function lookDetails(page: Page) {
  for (const name of ['finished', 'in-flight'] as const) {
    await openRunsTab(page, name);
    await expectDrawn(
      page,
      'th [data-slot=typography]',
      'tracking',
      '1.1px',
      'a heading is the small label, tracked by a tenth of its 11 pixels',
    );
    await expectDrawn(page, '[data-count-chip]', 'cut', TAG_CUT, 'a chip that says a count has its top-right corner cut');
    await titlesAndIds(page);
  }
  await expectDrawn(page, '[data-cut-button] [data-cut-shape]', 'tracking', '0.84px', 'the cut button, by six hundredths of its 14');
  if ((await page.locator('[data-step][data-state="working"] [data-step-pulse]').count()) === 0)
    throw new Refused('the step at work pulses, on a layer of its own — no step at work has its pulse');
  await lookRules(page);
  const stray = await page.locator('[data-step]:not([data-mark="alive"]) [data-step-pulse]').count();
  if (stray > 0) throw new Refused(`no node but the step at work, or its check, pulses — ${stray} others do`);
  const rest = (await drawnOf(page, '[data-step]')).map((drawn) => drawn.glow);
  if (rest.some((glow) => glow !== 'none')) throw new Refused(`no node's holder casts a glow of its own — ${rest.join(' | ')}`);
  await openRunsTab(page, 'finished');
  await expectDrawn(
    page,
    '[data-pager-newer] [data-slot=typography], [data-pager-older] [data-slot=typography]',
    'tracking',
    '0.84px',
    "the pager's buttons, as the cut button",
  );
  const [head] = await drawnOf(page, 'th [data-slot=typography]');
  const buttons = await drawnOf(page, '[data-pager-newer] [data-slot=typography], [data-pager-older] [data-slot=typography]');
  const [count] = await drawnOf(page, '[data-pager-rows]');
  if (buttons.length !== 2 || buttons.some((button) => button.face !== head.face || button.face === count.face))
    throw new Refused(
      `the pager's buttons are in the face of a heading, not the mono of its counts — ${buttons.map((b) => b.face).join(' | ')}; a heading ${head.face}; a count ${count.face}`,
    );
}

/** The parts of the page this change draws, each as a picture of its own, three times the size: `runs-<what>-<theme>.png`. */
const CLOSE_UPS = {
  foot: (page: Page) => section(page, 'waiting').locator('article[data-run] [data-foot]').first(),
  'copy-card': (page: Page) => section(page, 'waiting').locator('article[data-run] h3').first().locator('xpath=..'),
  'copy-flight': (page: Page) => section(page, 'in-flight').locator('tr[data-run] td').first(),
  'finished-row': (page: Page) => section(page, 'finished').locator('tr[data-run]').first(),
} as const;

/**
 * The page's small parts photographed three times their size, in a window of the visit's own size and scheme opened for it and
 * closed after: a card's foot, the copy control on a card, in a row in flight and in a finished row, and a card's title with the
 * keyboard on it, its ring around it. Opens nothing unless the page is pictured.
 */
async function closeUps(page: Page) {
  if (!photographing) return;
  const theme = await themeOf(page);
  const context = await seated(
    await page.context().browser()!.newContext({ colorScheme: theme, viewport: page.viewportSize(), deviceScaleFactor: 3 }),
    page.url(),
  );
  try {
    const near = await context.newPage();
    await near.goto(page.url(), { waitUntil: 'load' });
    await idle(near);
    await expectVisible(near.locator('[data-runs-page="loaded"]'), 'the page is drawn in the window that pictures it enlarged');
    for (const [what, part] of Object.entries(CLOSE_UPS)) {
      await openRunsTab(near, what === 'finished-row' ? 'finished' : 'in-flight');
      await part(near).scrollIntoViewIfNeeded();
      await photograph(part(near), path.join(OUT, `runs-${what}-${theme}.png`));
    }
    const title = section(near, 'waiting').locator('article[data-run] h3 a').first();
    await section(near, 'waiting').locator('article[data-run]').first().scrollIntoViewIfNeeded();
    await near.keyboard.press('Tab');
    await title.focus();
    await expectVisible(section(near, 'waiting').locator('h3 a[data-focus-visible]'), 'the keyboard is on the title, and its ring shows');
    await photograph(CLOSE_UPS['copy-card'](near), path.join(OUT, `runs-title-ring-${theme}.png`));
  } finally {
    await context.close();
  }
}

/** Each row in flight's id, the left edges of its copy control and its factory, and what the line holds inside its cell, in pixels. */
const flightLines = (page: Page) =>
  section(page, 'in-flight')
    .locator('tr[data-run]:has([data-factory])')
    .evaluateAll((rows) =>
      rows.map((row) => {
        const [control, factory] = [row.querySelector('[data-copy-text] button')!, row.querySelector('[data-factory]')!];
        const [button, named, cell] = [control, factory, factory.closest('td')!].map((part) => part.getBoundingClientRect());
        const y = named.top + named.height / 2;
        return {
          id: row.getAttribute('data-run')!,
          control: Math.round(button.left),
          factory: Math.round(named.left),
          over: Math.round(named.right - (cell.right - parseFloat(getComputedStyle(factory.closest('td')!).paddingRight))),
          pressed: document.elementFromPoint(named.left + 1, y)?.closest('[data-factory]') !== factory,
        };
      }),
    );

/**
 * The second line of every row in flight lines up: each copy control at one edge and each factory at one edge, whatever the length of
 * each id; and the seed holds ids of more than one length, or the rule would hold for nothing.
 */
async function flightAligned(page: Page) {
  await expectVisible(section(page, 'in-flight').locator('tr[data-run]:has([data-factory])').first(), 'the rows in flight, read again');
  const lines = await flightLines(page);
  if (new Set(lines.map((line) => line.id.length)).size < 2)
    throw new Refused(`the runs in flight hold ids of more than one length — ${lines.map((line) => line.id).join(', ')}`);
  for (const edge of ['control', 'factory'] as const) {
    const at = lines.map((line) => line[edge]);
    if (Math.max(...at) - Math.min(...at) > 1)
      throw new Refused(
        `every ${edge} of a row in flight stands at one left edge — ${lines.map((line) => `${line.id} ${line[edge]}`).join(', ')}`,
      );
  }
}

/**
 * The in-flight rows are two columns that line up down the list: every title and every graph at one left edge; no graph scrolls inside
 * its box; a row's marks stand right beside its graph and whole inside the cell, and the column is no wider than the widest graph with
 * its marks (a few pixels over, since the marks' width is estimated); a note (what the run waits on, or its hold) stands inside the left
 * cell, at most 18rem wide, beside its title, and where the left cell is under 36rem under it; and the page never scrolls sideways. At
 * least two rows hold a note, or the check would prove nothing.
 */
async function rowsAlign(page: Page) {
  const rows = await section(page, 'in-flight')
    .locator('tr[data-run]:not([data-unreadable])')
    .evaluateAll((all) =>
      all.map((row) => {
        const inkRight = (holder: Element | null) => {
          if (!holder) return 0;
          const seen: number[] = [];
          const walk = (at: Node) => {
            if (at.nodeType === Node.TEXT_NODE && (at.textContent ?? '').trim() !== '') {
              const range = document.createRange();
              range.selectNodeContents(at);
              seen.push(range.getBoundingClientRect().right);
            } else if (at instanceof SVGElement) seen.push(at.getBoundingClientRect().right);
            else at.childNodes.forEach(walk);
          };
          walk(holder);
          const padded = holder.querySelector('[data-hold], [data-assignee]') ? 8 : 0;
          return seen.length ? Math.max(...seen) + padded : 0;
        };
        const box = (found: Element | null) => (found ? found.getBoundingClientRect() : null);
        const id = row.getAttribute('data-run') ?? '';
        const title = box(row.querySelector(`a[href="/runs/${id}"]`));
        const graph = row.querySelector('[data-run-steps]');
        const marks = box(row.querySelector('[data-run-marks]'));
        const note = box(row.querySelector('[data-now-words], [data-hold]'));
        const left = box(row.querySelector('[data-run-left]'));
        const now = row.querySelector('[data-run-marks]')?.closest('td') ?? graph?.closest('td') ?? null;
        const nowBox = box(now);
        const room = nowBox && now ? nowBox.right - parseFloat(getComputedStyle(now).paddingRight) : 0;
        return {
          id,
          title: title ? Math.round(title.left) : null,
          titleBottom: title ? title.bottom : 0,
          graph: graph ? Math.round(graph.getBoundingClientRect().left) : null,
          graphRight: graph ? graph.getBoundingClientRect().right : 0,
          scrolls: graph ? graph.scrollWidth > graph.clientWidth + 1 : false,
          stacked: row.querySelectorAll('td').length === 1,
          graphTop: graph ? graph.getBoundingClientRect().top : 0,
          marksLeft: marks ? marks.left : null,
          marksRight: marks ? marks.right : null,
          room,
          note: note ? { left: Math.round(note.left), right: note.right, top: note.top, width: note.width } : null,
          noteInk: inkRight(row.querySelector('[data-run-note]')),
          leftRight: left ? left.right : 0,
          under: left ? left.width < 576 : false,
        };
      }),
    );
  if (rows.length < 2) throw new Refused(`the runs in flight hold at least two judged rows — found ${rows.length}`);
  const noted = rows.filter((row) => row.note !== null);
  if (noted.length < 2) throw new Refused(`at least two rows in flight hold a note, or the notes prove nothing — ${noted.length}`);
  for (const row of rows.filter((one) => one.stacked)) {
    if (row.graph === null || Math.abs(row.graph - (row.title ?? 0)) > 1)
      throw new Refused(`a stacked row's graph stands at its text's left edge — ${row.id} graph ${row.graph}, title ${row.title}`);
    if (row.graphTop < row.titleBottom) throw new Refused(`a stacked row's graph stands under its text — ${row.id}`);
  }
  if (rows.some((row) => row.stacked !== rows[0].stacked)) throw new Refused('every row in flight stacks, or none does');
  const checked: Array<'title' | 'graph'> = rows[0].stacked ? ['title'] : ['title', 'graph'];
  for (const edge of checked) {
    const at = rows.map((row) => row[edge]);
    if (at.some((one) => one === null) || Math.max(...(at as number[])) - Math.min(...(at as number[])) > 1)
      throw new Refused(
        `every ${edge} of a row in flight stands at one left edge — ${rows.map((row) => `${row.id} ${row[edge]}`).join(', ')}`,
      );
  }
  for (const row of rows) {
    if (row.marksLeft !== null && row.marksLeft < row.graphRight - 1)
      throw new Refused(`the marks of ${row.id} stand beside its graph, not over it — ${row.marksLeft} against ${row.graphRight}`);
    if (row.marksRight !== null && row.marksRight > row.room + 1)
      throw new Refused(
        `the marks of ${row.id} stand whole inside the cell — they end at ${row.marksRight}, the cell's room at ${row.room}`,
      );
  }
  const sideBySide = !rows[0].stacked;
  const ends = rows.map((row) => Math.max(row.graphRight, row.marksRight ?? 0));
  const widest = Math.max(...ends);
  const room = Math.max(...rows.map((row) => row.room));
  if (sideBySide && room - widest > 24)
    throw new Refused(`the Now column is no wider than its widest graph and marks — ${Math.round(room - widest)}px of it holds nothing`);
  const wide = rows.filter((row) => row.note !== null && !row.under);
  const edges = wide.map((row) => Math.round(row.note!.left));
  if (edges.length > 1 && Math.max(...edges) - Math.min(...edges) > 1)
    throw new Refused(
      `every note of a row in flight starts at one left edge — ${wide.map((row) => `${row.id} ${Math.round(row.note!.left)}`).join(', ')}`,
    );
  const inkWidest = Math.max(...noted.map((row) => row.noteInk - row.note!.left));
  const columnWidth = Math.max(...noted.map((row) => row.note!.width));
  if (columnWidth - inkWidest > 48 && columnWidth < 288)
    throw new Refused(`the notes' column is no wider than its widest note — ${Math.round(columnWidth - inkWidest)}px of it holds nothing`);
  if (columnWidth - inkWidest > 48 + 0 && columnWidth >= 288 && inkWidest < 288 - 48)
    throw new Refused(
      `the notes' column is no wider than its widest note — ${Math.round(columnWidth)}px for notes of ${Math.round(inkWidest)}px`,
    );
  for (const row of noted) {
    const note = row.note!;
    if (note.width > 288 + 1) throw new Refused(`the note of ${row.id} is at most 18rem wide — ${Math.round(note.width)}px`);
    if (note.right > row.leftRight + 1) throw new Refused(`the note of ${row.id} stands inside its cell`);
    if (row.under) {
      if (Math.abs(note.left - (row.title ?? 0)) > 1 || note.top < row.titleBottom - 1)
        throw new Refused(`under 36rem the note of ${row.id} stands under its title — note ${note.left}, title ${row.title}`);
    } else if (note.left <= (row.title ?? 0)) throw new Refused(`the note of ${row.id} stands beside its title, right of it`);
  }
  const cut = rows.filter((row) => row.scrolls).map((row) => row.id);
  if (cut.length) throw new Refused(`no graph scrolls inside its box — ${cut.join(', ')}`);
  const past = await widthPast(page);
  if (past > 0) throw new Refused(`the page runs ${past}px past its window`);
}

/** Each row in flight's second line inside its cell, its factory under no copy control's target. */
async function flightWhole(page: Page) {
  for (const line of await flightLines(page)) {
    await section(page, 'in-flight').locator(`tr[data-run="${line.id}"] [data-factory]`).scrollIntoViewIfNeeded();
    const [again] = (await flightLines(page)).filter((each) => each.id === line.id);
    if (again.over > 0 || again.pressed)
      throw new Refused(
        `at 390 wide the second line of ${line.id} is whole, its factory clear of the copy control — ${JSON.stringify(again)}`,
      );
  }
}

/**
 * At a width where the two columns stand side by side but the first cell is under 36rem (the page's window at 1150 wide): no row
 * stacks, each note stands under its title, and the rows still line up.
 */
async function midWidth(page: Page) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  await page.setViewportSize({ width: 1150, height: 900 });
  try {
    await idle(page);
    const states = await section(page, 'in-flight')
      .locator('tr[data-run]:not([data-unreadable])')
      .evaluateAll((rows) =>
        rows.map((row) => ({
          stacked: row.querySelectorAll('td').length === 1,
          under: (row.querySelector('[data-run-left]')?.getBoundingClientRect().width ?? 0) < 576,
        })),
      );
    if (states.some((one) => one.stacked || !one.under))
      throw new Refused(`at 1150 wide the rows stand side by side with the first cell under 36rem — ${JSON.stringify(states)}`);
    await rowsAlign(page);
  } finally {
    await page.setViewportSize(size);
  }
}

/** At the width the window is, what waits is one row, its cards sharing one top edge, and the page does not run past its window. */
async function cardsInOneRow(page: Page) {
  const width = page.viewportSize()?.width;
  const tops = await section(page, 'waiting')
    .locator('article[data-run]')
    .evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().top)));
  if (tops.length < 2 || new Set(tops).size !== 1)
    throw new Refused(`at ${width} wide the cards stand in one row — their top edges are ${tops.join(', ')}`);
  const past = await widthPast(page);
  if (past > 0) throw new Refused(`at ${width} wide the page runs ${past}px past its window`);
}

/** Folded, what waits is still folded once the page is loaded again; then the cards are opened again, as every page after expects them. */
async function foldKept(page: Page) {
  const lines = section(page, 'waiting').locator('[data-waiting-list="lines"] [data-run]');
  const cards = section(page, 'waiting').locator('article[data-run]');
  const drawn = await cards.count();
  await section(page, 'waiting').getByRole('button', { name: 'Collapse' }).click();
  await expectCount(cards, 0, 'folded, no card is drawn');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectCount(lines, drawn, 'loaded again, the row is still folded, a line for each run');
  await section(page, 'waiting').getByRole('button', { name: 'Expand' }).click();
  await expectCount(cards, drawn, 'opened again, each run has its card');
}

/**
 * At 390 wide nothing breaks: the document does not scroll sideways, the cards stand in one row, the runs in flight
 * stack in one column, and the finished table scrolls inside its frame.
 */
async function narrow(page: Page) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  await page.setViewportSize({ width: 390, height: 844 });
  try {
    for (const name of ['finished', 'in-flight'] as const) {
      await openRunsTab(page, name);
      await expectNone(async () => {
        const past = await widthPast(page);
        return past <= 0 ? null : `the page runs ${past}px past its window`;
      }, `at 390 wide the page does not scroll sideways, ${name} open`);
    }
    await cardsInOneRow(page);
    const read = (all: Element[]) => all.map((box) => [box.scrollWidth, box.clientWidth, getComputedStyle(box).overflowX] as const);
    const flight = await page.locator('[data-table-box]').evaluateAll(read);
    if (flight.length !== 1 || flight.some(([wide, shown]) => wide > shown + 1))
      throw new Refused(`at 390 wide the runs in flight stack and the table does not scroll sideways — ${JSON.stringify(flight)}`);
    await flightWhole(page);
    await rowsAlign(page);
    await openRunsTab(page, 'finished');
    const finished = await page.locator('[data-table-box]').evaluateAll(read);
    if (finished.length !== 1 || finished.some(([wide, shown, how]) => wide <= shown || how !== 'auto'))
      throw new Refused(`at 390 wide the finished table scrolls sideways inside its frame — ${JSON.stringify(finished)}`);
  } finally {
    await page.setViewportSize(size);
  }
}

/** The cards in one row in a window `WIDE` across, which is put back. */
async function atWide(page: Page) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  await page.setViewportSize({ width: WIDE, height: size.height });
  try {
    await idle(page);
    await cardsInOneRow(page);
  } finally {
    await page.setViewportSize(size);
  }
}

/** REGATED written into the worker's store and said on the feed, and the page loaded again on it. */
async function regated(page: Page) {
  writeRegated(store!, Date.now());
  fed(REGATED.id, 'build', 'awaiting approval');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectCount(cardOf(page, REGATED.id), 1, `${REGATED.id}, written at its second gate, has its card`);
}

/** REGATED taken out of the worker's store, whatever of it was written, its record before its files (`takeBackRegated`); the feed told. */
async function regatedBack(page: Page) {
  await takeBackRegated(store!, () => passTaken(page));
  fed(REGATED.id, 'gone');
}

/** What the page asserts while REGATED is in the store, from its two reads to the menu's places and back. */
async function withRegated(page: Page, drawn: () => Given) {
  await regated(page);
  const open = await openAnswered(page);
  const finished = await finishedAnswered(page);
  await twoReads(page);
  await threeParts(page, open, finished);
  for (const run of open.waiting.filter(judged)) {
    await cardSays(page, run);
    await waitSaid(page, run, drawn);
  }
  const costly = open.waiting.filter(judged).find((run) => run.id === COSTLY.id);
  if (!costly?.clock || !costly.stepCosts) throw new Refused(`${COSTLY.id} waits on you, and the api breaks its clock and its cost down`);
  await photographBothWidths(page, OUT, 'runs', 'page');
  await closeUps(page);
  await footAtRight(page, open, costly);
  await copyDrawn(page, open, finished);
  await titleKeepsItsBox(page, open);
  await byKeyboard(page, costly);
  await secondGate(page, open);
  await tableByKeyboard(page, finished);
  await finger(page, open, finished);
  await openRunsTab(page, 'in-flight');
  await rowsAlign(page);
  await midWidth(page);
  await rowsSay(page, open, finished, drawn);
  await clocksSay(page, finished, drawn);
  await costsSay(page);
  await openRunsTab(page, 'in-flight');
  await flightAligned(page);
  await lookDetails(page);
  await narrow(page);
  await atWide(page);
  await foldKept(page);
  await openRunsTab(page, 'in-flight');
  await contrastHolds(page, ['[data-now-words]']);

  await enterOnPlace(page, 'Library', '/templates');
  await expectVisible(
    storeLineOf(page, 'Library').and(litOf(page)),
    'reached with Enter, Agents sits in the Library, which is lit in the rail',
  );
  await enterOnPlace(page, 'Waiting', '/runs');
  await expectCount(
    section(page, 'waiting').locator('article[data-run]'),
    open.counts.waiting,
    'back on Runs with Enter, its cards are drawn',
  );
  await workflowsSay(page, finished);
}

export default {
  /**
   * The runs page, "Your move first": on two reads and never the whole list, a card for every run that waits on a person and no row of
   * it, and under them the runs in flight and one page of the finished as two tabs, each saying the api's count. A card says its
   * plain words, how long it has waited this time, and opens its run; its button stands at the card's right, under its tiles or beside
   * them; its tiles open their breakdowns, and its id is copied, from the keyboard; a finger finds the copy control, and the title
   * above it keeps its box; 390 wide breaks nothing; and no text pair is under 4.5:1 in either scheme. The menu's places are reached
   * with Enter in the page, to the Inbox and back, and a finished row's workflow, pressed, leads to its page. It writes REGATED, the run
   * at its second gate, for itself, and takes it back at its end, on a refusal too.
   */
  name: 'runs',
  route: '/runs',
  expect: async (page) => {
    const drawn = answersDrawn(page);
    try {
      await withRegated(page, drawn.last);
      for (const name of TABS) {
        await openRunsTab(page, name);
        await expectTwoDeep(page, `the page is two boxes deep at most, ${name} open: a third box is a rule or a gap`);
      }
    } finally {
      drawn.stop();
      await regatedBack(page);
    }
    await expectCount(cardOf(page, REGATED.id), 0, `${REGATED.id} taken back, its card goes`);
  },
} satisfies PageSpec;
