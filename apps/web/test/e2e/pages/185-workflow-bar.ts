import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectLeftOf, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

const { good, yours } = WORKFLOWS;
/** The factory the checkout's `dev` is read in: FACTORIES' `hiring`, on the checkout; the default one works on no repository. */
const { hiring } = FACTORIES;

/** The step the page inspects first, which waits on the other: `review`, after `implement`. */
const [FIRST, WAITS] = good.steps;

/** The page of the workflow `name`, read from `from`: the checkout's in FACTORIES' `hiring`, under its path, yours at the store's. */
const pageOf = (from: string, name: string) => `${from === 'repo' ? `/factories/${hiring.name}` : ''}/workflows/${from}/${name}`;

/** The shape of the workflow `name`, whose page is open. */
const shapeOf = (page: Page, name: string) => page.locator(`article[aria-label="Workflow ${name}"] [data-graph-mark="workflow"]`);

/** The node of the step `step` on the shape of the workflow `name`: the button a press on it is. */
const nodeOf = (page: Page, name: string, step: string) => shapeOf(page, name).locator(`[data-tile="${step}"]`);

/** The bar showing the step `step` of the workflow `name`, read from `from`. */
const specBar = (page: Page, from: string, name: string, step: string) => page.locator(`aside[data-bar="spec:${from}/${name}/${step}"]`);

/** What the address's search holds for `bar`, or null. */
const barInUrl = (page: Page) => new URL(page.url()).searchParams.get('bar');

/** Goes to `to` in this tab and waits for its reads. */
async function visit(page: Page, to: string) {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** Refuses unless no bar is drawn and the address names none. */
async function expectNoBar(page: Page, assertion: string) {
  await expectCount(page.locator('aside[data-bar]'), 0, assertion);
  if (barInUrl(page) !== null) throw new Refused(`${assertion}: the address names no bar — it is ${page.url()}`);
}

/**
 * Refuses unless the bar shows the step `step` of `name` read from `from`, the address names it, and its node alone on the page is
 * marked.
 */
async function expectSpec(page: Page, from: string, name: string, step: string, assertion: string) {
  const bar = specBar(page, from, name, step);
  const value = `spec:${from}/${name}/${step}`;
  await expectVisible(bar, assertion);
  if (barInUrl(page) !== value) throw new Refused(`${assertion}: the address names bar=${value} — it is ${page.url()}`);
  await expectVisible(nodeOf(page, name, step).and(page.locator('[aria-pressed="true"]')), `${assertion}: its node is pressed`);
  await expectCount(page.locator('[data-graph-mark] [aria-pressed="true"]'), 1, `${assertion}: and no other node on the page is`);
  return bar;
}

/** Refuses unless the page reaches `pathname` within the wait. */
async function expectAt(page: Page, pathname: string, assertion: string) {
  try {
    await page.waitForURL((url) => url.pathname === pathname, { timeout: WAIT_MS });
  } catch {
    throw new Refused(`${assertion} — the page is at ${page.url()}`);
  }
}

/**
 * A press on a step shows it in the bar, its node clear of the bar, and the bar says what the node says and what the step waits on;
 * again closes it; another step, on this shape or another workflow's, switches it; Enter shows one.
 */
async function presses(page: Page) {
  await shapeOf(page, good.name).scrollIntoViewIfNeeded();
  await nodeOf(page, good.name, WAITS).click();
  const bar = await expectSpec(page, 'repo', good.name, WAITS, `a click on ${WAITS}'s node shows the step in the bar`);
  await expectVisible(bar.getByRole('heading', { name: WAITS }), `the bar is titled ${WAITS}`);
  await expectVisible(bar.getByText(`a step of ${good.name} · the factory's`), `and says it is a step of ${good.name}, the factory's`);
  await expectVisible(bar.locator('[data-runs-on]', { hasText: new RegExp(`^${good.runsOn}$`) }), `what it runs on (${good.runsOn})`);
  await expectVisible(
    bar.locator('dd', { hasText: new RegExp(`^${good.loop}$`) }),
    `its keys as its node lists them, its loop (${good.loop})`,
  );
  await expectVisible(bar.locator('[data-waits-on]', { hasText: new RegExp(`^${FIRST}$`) }), `and the step it waits on, ${FIRST}`);
  await settled(page);
  const node = nodeOf(page, good.name, WAITS);
  await expectLeftOf(node, bar, `${WAITS}'s node is clear of the bar`);
  await photograph(page, path.join(OUT, `workflow-bar-open-${await themeOf(page)}.png`));

  await nodeOf(page, good.name, WAITS).click();
  await expectNoBar(page, `a click on ${WAITS}'s node again closes the bar`);
  await expectCount(page.locator('[data-graph-mark] [aria-pressed="true"]'), 0, 'and no node is pressed');
  await settled(page);

  await nodeOf(page, good.name, FIRST).click();
  const first = await expectSpec(page, 'repo', good.name, FIRST, `a click on ${FIRST}'s node shows it`);
  await expectVisible(first.locator('[data-waits-on]', { hasText: /^nothing: it starts first$/ }), `${FIRST} waits on nothing`);
  await settled(page);
  await nodeOf(page, good.name, WAITS).click();
  await expectSpec(page, 'repo', good.name, WAITS, `a click on ${WAITS}'s node then switches the bar to it`);
  await settled(page);
  const [mine] = yours.steps;
  await visit(page, `/factories/${hiring.name}/workflows/user/${yours.name}?bar=spec:repo/${good.name}/${WAITS}`);
  await expectVisible(specBar(page, 'repo', good.name, WAITS), `the bar showing ${WAITS} stays open on ${yours.name}'s page`);
  await nodeOf(page, yours.name, mine).click();
  const theirs = await expectSpec(
    page,
    'user',
    yours.name,
    mine,
    `a click on ${mine}'s node, on ${yours.name}'s page, switches the bar to it`,
  );
  await expectVisible(
    theirs.getByText(`a step of ${yours.name} · the user library`),
    `and says it is a step of ${yours.name}, the user library's`,
  );
  await settled(page);
  await nodeOf(page, yours.name, mine).click();
  await expectNoBar(page, 'a click on the same node closes the bar');
  await visit(page, pageOf('repo', good.name));

  await nodeOf(page, good.name, FIRST).focus();
  await page.keyboard.press('Enter');
  await expectSpec(page, 'repo', good.name, FIRST, `Enter on ${FIRST}'s node shows it in the bar`);
  await page.keyboard.press('Escape');
  await expectNoBar(page, 'Escape closes it');
}

/** The bar's Open opens the step's page, with no bar. */
async function opens(page: Page) {
  const to = `/factories/${hiring.name}/workflows/repo/${good.name}/${WAITS}`;
  const inHiring = (assertion: string) => {
    if (!new URL(page.url()).pathname.startsWith(`/factories/${hiring.name}/`))
      throw new Refused(`${assertion}, in ${hiring.name} — it is ${page.url()}`);
  };
  await nodeOf(page, good.name, WAITS).click();
  const bar = await expectSpec(page, 'repo', good.name, WAITS, `a click on ${WAITS}'s node shows it`);
  await bar.getByRole('link', { name: 'Open', exact: true }).click();
  await expectAt(page, to, "the bar's Open opens the step's page");
  inHiring("the bar's Open opens the step's page");
  if (barInUrl(page) !== null) throw new Refused(`the step's page opens with no bar — it is ${page.url()}`);
}

/**
 * Build, pressed from the keyboard beside the bar in the sheet, swaps a workflow's shape for its builder and closes the bar showing
 * one of its steps; a click on a step in the builder selects it for its form, and shows no bar.
 */
async function builds(page: Page) {
  const [mine] = yours.steps;
  await visit(page, pageOf('user', yours.name));
  await nodeOf(page, yours.name, mine).click();
  await expectSpec(page, 'user', yours.name, mine, `a click on ${mine}'s node shows it`);
  await page.getByRole('button', { name: 'Build', exact: true }).focus();
  await page.keyboard.press('Enter');
  const builder = page.locator(`section[data-builder="${yours.name}"]`);
  await expectVisible(builder, `Build opens ${yours.name}'s builder`);
  if (new URL(page.url()).searchParams.get('build') !== 'true')
    throw new Refused(`the address says the builder is open, ?build=true — it is ${page.url()}`);
  await expectNoBar(page, `and closes the bar showing a step of ${yours.name}`);
  await builder.locator(`.react-flow__node[data-id="${mine}"]`).click();
  await expectVisible(builder.locator(`[data-step-form="${mine}"]`), `a click on ${mine} in the builder selects it for its form`);
  await expectNoBar(page, 'and shows no bar');
  await builder.getByRole('button', { name: 'Close', exact: true }).click();
  await expectVisible(nodeOf(page, yours.name, mine), `Close puts ${yours.name}'s shape back`);
  if (new URL(page.url()).searchParams.has('build')) throw new Refused(`and the address no longer says build — it is ${page.url()}`);
}

export default {
  /**
   * A workflow's shape, on its page, and the frame's bar: a press or Enter on a step shows it in the bar, pressed, clear of the bar; the
   * bar says what it runs on, its keys and what it waits on; again closes it, and another step, on this shape or another workflow's
   * page, switches it. Open opens the step's page. Build swaps the shape for the builder, closes the bar showing one of its steps, and
   * keeps a click on a step to edit it. The checkout's `dev` is read in FACTORIES' `hiring`, made to offer it and yours and taken back
   * after.
   */
  name: 'workflow-bar',
  route: pageOf('repo', good.name),
  expect: async (page) => {
    const takeBack = checkoutIn(store!, [good.name, yours.name]);
    try {
      await visit(page, pageOf('repo', good.name));
      await presses(page);
      await opens(page);
      await builds(page);
    } finally {
      takeBack();
    }
  },
} satisfies PageSpec;
