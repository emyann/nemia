import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, startOf, themeOf, isRunStart } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, OUT, store, storedFactory, storeFactory, storedRuns, takeBackRuns } from '../world.ts';

/** The factory the page writes, and its two workflows: one taken off the factory while its start is open, and one that stays. */
const FACTORY = 'start-again-e2e';
const [GONE, STAYS] = ['ebb-e2e', 'tide-e2e'];

/** What the run is started with, kept from the refused start to the one that goes. */
const BRIEF = 'Read the tide tables';

/** The way out the page presses. */
const FIX = 'Pick a workflow';

/** The narrowest and the widest the refused form is seen at. */
const WIDTHS = [360, 1600] as const;

/** Where a workflow of yours is written. */
const folderOf = (name: string) => path.join(store!, 'workflows', name);

/** The factory as it offers `workflows`, on the repository the seed's own factory works on. */
const offers = (workflows: readonly string[]) =>
  storeFactory(
    FACTORY,
    JSON.stringify({ volumes: (JSON.parse(storedFactory(FACTORIES.hiring.name)) as { volumes: unknown }).volumes, workflows }, null, 2),
  );

/** The answer to the start a press sends, and what it sent. */
async function startedBy(page: Page, press: () => Promise<void>) {
  const [answer] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && isRunStart(new URL(r.url()).pathname), { timeout: WAIT_MS }),
    press(),
  ]);
  return { answer, sent: answer.request().postDataJSON() as { workflow?: string; brief?: string } };
}

/** The refused start drawn at `width` leaves the page scrolling down alone. */
async function neverSideways(page: Page, width: number) {
  await settled(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) throw new Refused(`at ${width} pixels the refused start never scrolls the page sideways — it is ${over} wider`);
  await photograph(page, path.join(OUT, `start-again-${width}-${await themeOf(page)}.png`));
}

/**
 * The whole of it, `width` pixels wide: the start refused, another workflow picked, the run started and linked.
 * @param page A tab of its own.
 * @param board The address of the board.
 * @param width The width of the window.
 */
async function startedAgain(page: Page, board: string, width: number) {
  offers([GONE, STAYS]);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(new URL(`/factories/${FACTORY}/runs`, board).href, { waitUntil: 'load' });
  await idle(page);
  await startOf(page).click();
  const bar = page.getByRole('complementary', { name: `Start a run in ${FACTORY}` });
  await bar.locator(`[data-workflow="user:${GONE}"]`).click();
  const form = bar.locator(`form[aria-label="Start a run of ${GONE}"]`);
  await form.getByRole('textbox').fill(BRIEF);

  offers([STAYS]);
  const refused = await startedBy(page, () => form.getByRole('button', { name: 'Start', exact: true }).click());
  if (refused.answer.ok()) throw new Refused(`a workflow the factory stopped offering is refused — it answered ${refused.answer.status()}`);
  const fix = bar.locator(`[data-refused] [data-fix-of="${FIX}"]`);
  await expectVisible(fix, 'the refusal gives its ways out under the form');
  await neverSideways(page, width);

  await fix.getByRole('button', { name: /Workflows/ }).click();
  await page.getByRole('option', { name: STAYS }).click();
  const again = await startedBy(page, () => fix.locator('[data-fix-press]').click());
  if (again.answer.status() !== 201)
    throw new Refused(`the picked workflow starts — it answered ${again.answer.status()}: ${await again.answer.text()}`);
  if (again.sent.workflow !== STAYS || again.sent.brief !== BRIEF)
    throw new Refused(`the same start is made of the workflow picked — it sent ${JSON.stringify(again.sent)}`);
  const { id } = (await again.answer.json()) as { id: string };
  await expectVisible(bar.locator(`[data-started="${id}"]`), `the form says ${id} started, and links to it`);
  await expectCount(bar.locator('[data-refused]'), 0, 'and the refusal goes');
}

export default {
  /**
   * A start refused, mended where it was refused: a factory's start form is open on a workflow when the factory stops offering it. Start is
   * refused with its ways out under the form, in sight on a phone and on a wide window. The other workflow is picked in the first and
   * pressed: the same brief starts it, the refusal goes, and the form links the run. A page of its own, since the refusal is the point; the
   * run, the factory and both workflows are taken back.
   */
  name: 'start-again',
  route: '/workflows',
  expect: async (page) => {
    const before = storedRuns();
    const other = await page.context().newPage();
    try {
      for (const name of [GONE, STAYS]) {
        fs.mkdirSync(folderOf(name), { recursive: true });
        fs.writeFileSync(path.join(folderOf(name), 'WORKFLOW.md'), '---\ndescription: A workflow the e2e starts.\n---\n');
        fs.writeFileSync(path.join(folderOf(name), 'ready.md'), '---\nkind: wait\nwaitsFor: [tide]\n---\n');
      }
      for (const width of WIDTHS) await startedAgain(other, page.url(), width);
    } finally {
      await other.close();
      takeBackRuns(before);
      dropStoredFactory(FACTORY);
      for (const name of [GONE, STAYS]) fs.rmSync(folderOf(name), { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
