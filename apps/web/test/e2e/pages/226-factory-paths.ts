import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, sidebarPlaceLitOf, sidebarPlaceOf, themeOf } from '../board.ts';
import { expectCount, expectNone, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { checkoutIn, FACTORIES, QUEUE, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The factory the page reads. */
const FACTORY = FACTORIES.hiring.name;

/** The workflow and the agent the page reads in it, the repository's. */
const { name: WORKFLOW, agent: AGENT } = WORKFLOWS.good;

/** The factory's address, which opens its Runs. */
const AT = `/factories/${FACTORY}`;

/** The page the factory's address opens, and the page each old link starts from. */
const BEFORE = `${AT}/runs`;

/**
 * Each old address, as a link of before the factory's paths wrote it, beside the path and search it reaches and the sidebar's place lit
 * there.
 */
const OLD: ReadonlyArray<[string, string, 'Runs' | 'Inbox' | 'Workflows' | 'Agents']> = [
  [`/?factory=${FACTORY}`, `${AT}/runs`, 'Runs'],
  [AT, `${AT}/runs`, 'Runs'],
  [`/runs?factory=${FACTORY}&l=a%3Db`, `${AT}/runs?l=a%3Db`, 'Runs'],
  [`/inbox?factory=${FACTORY}`, `${AT}/inbox`, 'Inbox'],
  [`/inbox/${QUEUE.first.name}`, `${AT}/inbox/${QUEUE.first.name}`, 'Inbox'],
  [`/workflows?factory=${FACTORY}`, `${AT}/workflows`, 'Workflows'],
  [`/workflows/repo/${WORKFLOW}?factory=${FACTORY}`, `${AT}/workflows/repo/${WORKFLOW}`, 'Workflows'],
  [`/workflows/repo/${WORKFLOW}/review?factory=${FACTORY}`, `${AT}/workflows/repo/${WORKFLOW}/review`, 'Workflows'],
  [`/agents?factory=${FACTORY}`, `${AT}/agents`, 'Agents'],
  [`/agents/repo/${AGENT.name}?factory=${FACTORY}`, `${AT}/agents/${AGENT.name}?from=repo`, 'Agents'],
];

/** Each place of the factory, a page its head names. */
const PLACES: readonly string[] = ['runs', 'inbox', 'workflows', 'agents', 'skills', 'proposals', 'settings'].map((one) => `${AT}/${one}`);

/** Pages beneath the places, each of one thing, which names itself. */
const THINGS: readonly string[] = [
  `${AT}/workflows/repo/${WORKFLOW}`,
  `${AT}/workflows/repo/${WORKFLOW}/review`,
  `${AT}/agents/${AGENT.name}?from=repo`,
];

/** Every page under the factory's path. */
const PAGES = [...PLACES, ...THINGS];

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** The address now, its path and search. */
const here = (page: Page) => {
  const url = new URL(page.url());
  return `${url.pathname}${url.search}`;
};

/**
 * Each old address reaches its page under the factory's path, its other keys kept, with the factory open in the sidebar and its
 * place lit; the old address
 * is replaced in the history, so Back from where it led returns to the page before it, never to it.
 */
async function oldLinks(page: Page) {
  for (const [from, to, lit] of OLD) {
    await visit(page, BEFORE);
    await visit(page, from);
    await page.waitForURL(() => here(page) === to, { timeout: WAIT_MS }).catch(() => undefined);
    if (here(page) !== to) throw new Refused(`${from} reaches ${to} — it is at ${here(page)}`);
    await expectVisible(
      sidebarPlaceOf(page, lit).and(sidebarPlaceLitOf(page)),
      `${from} reaches its page with the factory open and ${lit} lit`,
    );
    await expectCount(sidebarPlaceLitOf(page), 1, `and ${lit} alone lit`);
    await page.goBack({ waitUntil: 'load' });
    await page.waitForURL(() => here(page) === BEFORE, { timeout: WAIT_MS }).catch(() => undefined);
    if (here(page) !== BEFORE)
      throw new Refused(`Back from where ${from} led returns to ${BEFORE}, the page before it — it is at ${here(page)}`);
    await idle(page);
  }
}

/**
 * The head of every page under the factory's path reads the factory first, its mark and its name, which leads to its Runs; a store
 * page's head names no factory.
 */
async function headNamesFactory(page: Page) {
  const head = page.locator('header[data-frame-header]');
  for (const one of PAGES) {
    await visit(page, one);
    const factory = head.getByRole('link', { name: FACTORY, exact: true });
    await expectVisible(factory, `the head of ${one} names the factory ${FACTORY}`);
    await expectVisible(factory.locator('[data-factory-mark]'), `and draws its mark`);
    if (PLACES.includes(one)) await expectVisible(head.locator('[data-page-name]'), `and then the page's name`);
    else await expectCount(head.locator('[data-page-name]'), 0, `and not the name of ${one}, which its page says`);
    const href = await factory.getAttribute('href');
    if (href !== BEFORE) throw new Refused(`the factory in the head of ${one} leads to ${BEFORE} — it leads to ${href}`);
  }
  await head.getByRole('link', { name: FACTORY, exact: true }).click();
  await page.waitForURL(() => here(page) === BEFORE, { timeout: WAIT_MS }).catch(() => undefined);
  if (here(page) !== BEFORE) throw new Refused(`a press on the factory in the head opens ${BEFORE} — it is at ${here(page)}`);
  await visit(page, '/runs');
  await expectVisible(head.locator('[data-page-name]'), "a store page's head names its page");
  await expectCount(head.locator('[data-head-factory]'), 0, 'and no factory');
}

/** At 768 wide, no page under the factory's path lays out past its column beside the rail and the pane, nor moves the window sideways. */
async function inColumn(page: Page) {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 768, height: size?.height ?? 900 });
  try {
    for (const one of PAGES) {
      await visit(page, one);
      await expectNone(
        () =>
          page.evaluate(() => {
            const main = document.querySelector('main[data-frame-page]');
            const window = document.scrollingElement;
            if (!main || !window) return 'there is no column to measure';
            const right = Math.min(main.getBoundingClientRect().right, innerWidth);
            const past = [...document.body.querySelectorAll('*')].find((one) => one.getBoundingClientRect().right > right + 1);
            const named = past
              ? `, first ${past.tagName.toLowerCase()}.${past.className.toString().slice(0, 80)} to ${past.getBoundingClientRect().right}`
              : '';
            if (window.scrollWidth > innerWidth + 1) return `the window is ${window.scrollWidth} wide, past its ${innerWidth}${named}`;
            if (main.scrollWidth > main.clientWidth + 1) return `the column holds ${main.scrollWidth} in its ${main.clientWidth}${named}`;
            return null;
          }),
        `768 wide, ${one} lays out in its column`,
      );
    }
    await visit(page, `${AT}/runs`);
    await settled(page);
    await photograph(page, path.join(OUT, `factory-paths-runs-768-${await themeOf(page)}.png`));
  } finally {
    if (size) await page.setViewportSize(size);
  }
}

export default {
  /**
   * A factory's places under its path: its address opens its Runs, and every link of before the paths, `?factory=` on a store
   * page's address, reaches its page under
   * `/factories/<name>/`, its other keys kept, with the pane drawn and its place lit, and Back returns past it; a card of the factory
   * opened at the store's `/inbox/<name>` reaches its page under the path; and at 768 wide no page under the path lays out past its
   * column. Each page's head names the factory first, its name leading to its Runs, and a store page's head none. The checkout's
   * `dev` is offered in the factory for the page's length, and taken back after.
   */
  name: 'factory-paths',
  route: BEFORE,
  expect: async (page) => {
    const takeBack = checkoutIn(store!, [WORKFLOW]);
    try {
      await oldLinks(page);
      await headNamesFactory(page);
      await inColumn(page);
    } finally {
      takeBack();
      await visit(page, BEFORE);
    }
  },
} satisfies PageSpec;
