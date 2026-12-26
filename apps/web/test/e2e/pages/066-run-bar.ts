import path from 'node:path';
import type { Page, Request } from 'playwright';
import { openFromBar, photograph, stepBar, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FAKE, FOLDER, SESSION } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The run's page the page reads. */
const RUN = `/runs/${FAKE.id}`;
/** The step the page presses first, and the one it switches to. */
const [FIRST, OTHER] = [FAKE.unverified, 'review'];

/** A window wide enough for the run's steps to be fitted beside the sheet at the canvas's least zoom. */
const WIDE = { width: 1920, height: 1080 };

/** The section that holds the run's canvas. */
const graphOf = (page: Page) => page.locator(`section[aria-label="The run's steps as a graph"]`);

/** The node of the step `step` on the run's canvas. */
const nodeOf = (page: Page, step: string) => graphOf(page).locator(`button[data-tile="${step}"]`);

/** What the address's search holds for `bar`, or null. */
const barInUrl = (page: Page) => new URL(page.url()).searchParams.get('bar');

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** Refuses unless no bar is drawn and the address names none, on the run's page. */
async function expectClosed(page: Page, assertion: string) {
  await expectCount(page.locator('aside[data-bar]'), 0, assertion);
  const url = new URL(page.url());
  if (url.searchParams.has('bar') || url.pathname !== RUN)
    throw new Refused(`${assertion}: the address keeps ${RUN} and names no bar — it is ${url.pathname}${url.search}`);
}

/** Refuses unless the bar shows `step`, and the address names it. */
async function expectShows(page: Page, step: string, assertion: string) {
  const bar = stepBar(page, FAKE.id, step);
  await expectVisible(bar, assertion);
  if (barInUrl(page) !== `step:${FAKE.id}/${step}`)
    throw new Refused(`${assertion}: the address names the bar as bar=step:${FAKE.id}/${step} — it is ${page.url()}`);
  return bar;
}

/** Refuses unless the page reaches `pathname` within the wait, with no bar named. */
async function expectAt(page: Page, pathname: string, assertion: string) {
  try {
    await page.waitForURL((url) => url.pathname === pathname, { timeout: WAIT_MS });
  } catch {
    throw new Refused(`${assertion} — the page is at ${page.url()}`);
  }
}

/** An old link to a step, `?step=`, lands on the bar that shows it, and the canvas is the section's whole width under it. */
async function oldLink(page: Page) {
  await visit(page, `${RUN}?step=${OTHER}`);
  await expectShows(page, OTHER, `an old link, ?step=${OTHER}, opens ${OTHER} in the bar`);
  if (new URL(page.url()).searchParams.has('step')) throw new Refused(`and the address keeps no step key — it is ${page.url()}`);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expectClosed(page, "the bar's Close closes it");
}

/** A press on a node shows it, the same node again closes it, another switches it, its regions in one scroll. */
async function presses(page: Page) {
  const was = page.viewportSize();
  await page.setViewportSize(WIDE);
  try {
    await pressed(page);
  } finally {
    if (was) await page.setViewportSize(was);
  }
}

/** The presses of `presses`, in the window it sets. */
async function pressed(page: Page) {
  await nodeOf(page, FIRST).scrollIntoViewIfNeeded();
  const top = () => nodeOf(page, FIRST).evaluate((node) => node.getBoundingClientRect().top);
  const scrolled = await top();
  await nodeOf(page, FIRST).click();
  await expectShows(page, FIRST, `a click on ${FIRST} shows it in the bar`);
  await settled(page);
  const now = await top();
  if (Math.abs(now - scrolled) > 2)
    throw new Refused(
      `the bar opens in the sheet beside the page and leaves the pressed node where it was — ${scrolled} became ${now} from the window's top`,
    );
  await nodeOf(page, FIRST).click();
  await expectClosed(page, `a click on ${FIRST} again closes the bar`);

  await nodeOf(page, FIRST).click();
  const first = await expectShows(page, FIRST, `a click on ${FIRST} shows it again`);
  await expectCount(first.getByRole('tab'), 0, 'the bar is one scroll, with no tabs');
  await expectVisible(first.locator(`[data-step-panel="${FIRST}"]`), `${FIRST}'s bar draws it`);
  const main = first.locator('[data-step-main]');
  const opensOn = (await main.getAttribute('data-step-main'))!;
  await first.getByRole('button', { name: 'Instructions', exact: true }).click();
  await expectVisible(first.locator('[data-step-main="told"]'), 'Instructions shows what it was told, in the bar');
  await expectShows(page, FIRST, 'and the bar stays in the address as it was');
  if (new URL(page.url()).searchParams.has('chip')) throw new Refused(`which names no chip of it — it is ${page.url()}`);
  await nodeOf(page, OTHER).click();
  const other = await expectShows(page, OTHER, `a click on ${OTHER} switches the bar to it`);
  await expectCount(stepBar(page, FAKE.id, FIRST), 0, `and ${FIRST} is no longer shown`);
  await expectVisible(other.locator(`[data-step-panel="${OTHER}"]`), `${OTHER}'s bar draws it`);
  await expectCount(other.locator('[data-step-main="told"]'), 0, 'and not the view chosen on the step before');
  await nodeOf(page, FIRST).click();
  await expectVisible(
    (await expectShows(page, FIRST, `a click on ${FIRST} switches back`)).locator(`[data-step-main="${opensOn}"]`),
    'on the view it first opened on',
  );
  await nodeOf(page, OTHER).click();
  await expectShows(page, OTHER, `and one on ${OTHER} to it again`);
  await expectVisible(nodeOf(page, OTHER).and(page.locator('[aria-pressed="true"]')), `${OTHER}'s node is drawn pressed`);

  await settled(page);
  await photograph(page, path.join(OUT, `run-bar-step-${await themeOf(page)}.png`));

  await nodeOf(page, OTHER).click();
  await expectClosed(page, `a click on ${OTHER} again closes the bar`);
}

/** Refuses unless the focus is on the node of the step `step`. */
async function expectFocused(page: Page, step: string, assertion: string) {
  const focused = await page.evaluate(() => {
    const now = document.activeElement;
    return now?.getAttribute('data-tile') ?? now?.tagName.toLowerCase() ?? null;
  });
  if (focused !== step) throw new Refused(`${assertion} — the focus is on ${focused}`);
}

/**
 * Enter on a focused node shows it, and Escape closes it and gives the focus back to the node; after a switch by Enter to another node,
 * and the focus taken into the bar from there, Escape gives it back to the node switched from, not to the one that opened the bar.
 */
async function keys(page: Page) {
  await nodeOf(page, OTHER).focus();
  await page.keyboard.press('Enter');
  await expectShows(page, OTHER, `Enter on ${OTHER}'s node shows it in the bar`);
  await page.keyboard.press('Escape');
  await expectClosed(page, 'Escape closes the bar');
  await expectFocused(page, OTHER, `and gives the focus back to ${OTHER}'s node`);

  await nodeOf(page, FIRST).focus();
  await page.keyboard.press('Enter');
  await expectShows(page, FIRST, `Enter on ${FIRST}'s node shows it`);
  await nodeOf(page, OTHER).focus();
  await page.keyboard.press('Enter');
  const other = await expectShows(page, OTHER, `Enter on ${OTHER}'s node switches the bar to it`);
  await other.focus();
  await page.keyboard.press('Escape');
  await expectClosed(page, 'Escape closes the switched bar');
  await expectFocused(page, OTHER, `and gives the focus back to ${OTHER}'s node, switched from, not to ${FIRST}'s, which opened the bar`);
}

/** The api's reads of a step's conversation: once, and followed. */
const TRANSCRIPT = /^\/api\/runs\/[^/]+\/steps\/[^/]+\/transcript(\/stream)?$/;

/** What the session page says of a step none of whose sessions has started. */
const NO_SESSION = 'No session yet.';

/** Refuses unless the session page says it has no conversation, in the family's empty shell, once its reads are done. */
async function expectNoConversation(page: Page, assertion: string) {
  await idle(page);
  await expectVisible(page.locator('[data-session-empty]').getByText(NO_SESSION, { exact: true }), assertion);
}

/**
 * The bar's Open opens the step's page, whose Open the session opens the session's. The step has no session that started, so the session's
 * page asks for no conversation, and says it has none.
 */
async function opens(page: Page) {
  const asked: string[] = [];
  const ask = (request: Request) => {
    if (TRANSCRIPT.test(new URL(request.url()).pathname)) asked.push(request.url());
  };
  page.on('request', ask);
  try {
    await opened(page);
  } finally {
    page.off('request', ask);
  }
  if (asked.length) throw new Refused(`a step with no session that started asks for no conversation — asked ${asked.join(', ')}`);
}

/** The opens of `opens`, while it watches for a read of a conversation. */
async function opened(page: Page) {
  const step = `${RUN}/steps/${OTHER}`;
  await nodeOf(page, OTHER).click();
  const bar = await expectShows(page, OTHER, `a click on ${OTHER} shows it`);
  await idle(page);
  await openFromBar(bar);
  await expectAt(page, step, `the bar's Open opens ${OTHER}'s page`);
  await page.getByRole('link', { name: 'Open the session', exact: true }).click();
  await expectAt(page, `${step}/session`, `its Open the session opens ${OTHER}'s session`);
  await expectNoConversation(page, `${OTHER}'s session page says it has no conversation to show`);
  await visit(page, RUN);
  await visit(page, RUN);
}

/** With the start of a run open in the bar, a click on the empty canvas leaves it open, and it offers no Open. */
async function keepsTheStart(page: Page) {
  const start = `start:${FOLDER.factory}`;
  await visit(page, `${RUN}?bar=${start}`);
  const bar = page.locator(`aside[data-bar="${start}"]`);
  await expectVisible(bar, 'the start of a run opens in the bar on the run page');
  if (barInUrl(page) !== start) throw new Refused(`and the address keeps bar=${start} — it is ${page.url()}`);
  await expectCount(bar.getByRole('link', { name: 'Open', exact: true }), 0, 'the start of a run is no page, so the bar offers no Open');
  await bar.getByRole('button', { name: 'Close', exact: true }).click();
  await expectClosed(page, 'its Close closes it');
}

/**
 * The step whose session is on disk, shown in the bar: none of its conversation is read there, and its Open the session opens the
 * session's own page, which reads it.
 */
async function sessions(page: Page) {
  const asked: string[] = [];
  const ask = (request: Request) => {
    if (TRANSCRIPT.test(new URL(request.url()).pathname)) asked.push(request.url());
  };
  await visit(page, RUN);
  page.on('request', ask);
  try {
    await nodeOf(page, SESSION.step).click();
    const bar = await expectShows(page, SESSION.step, `a click on ${SESSION.step} shows it`);
    await expectVisible(bar.locator(`[data-step-panel="${SESSION.step}"]`), `${SESSION.step}'s bar draws it`);
    await idle(page);
    if (asked.length) throw new Refused(`the bar reads no conversation — asked ${asked.join(', ')}`);
    await bar.locator('[data-step-aside]').getByRole('link', { name: 'Open the session', exact: true }).click();
    await expectAt(page, `${RUN}/steps/${SESSION.step}/session`, `its Open the session opens ${SESSION.step}'s session`);
    await expectVisible(page.locator('[data-session-closeout]'), 'which draws its conversation');
    await idle(page);
  } finally {
    page.off('request', ask);
  }
  await visit(page, RUN);
}

export default {
  /**
   * A run's graph and the frame's side sheet: an old `?step=` link lands on the bar; a press on a node shows it, the same node again
   * closes it, another switches it, the bar one scroll with no tabs; Enter and Escape do as a press and Close, and Escape gives the focus
   * back to the node; the bar's Open opens the step's page, and its Open the session the session's. What is chosen in the bar is not in
   * the address, and is dropped as it moves to another step. No conversation is read in the bar. The start of a run stays open in the bar
   * until its Close.
   */
  name: 'run-bar',
  route: RUN,
  expect: async (page) => {
    await oldLink(page);
    await presses(page);
    await keys(page);
    await opens(page);
    await sessions(page);
    await keepsTheStart(page);
  },
} satisfies PageSpec;
