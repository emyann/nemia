import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { backToRun, LEDGER, photograph, themeOf, openedPart } from '../board.ts';
import { expectCount, expectVisible, Refused, settled } from '../checks.ts';
import { GATED } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The run page's parts, in the order a person reads them, each by what marks it. */
const ORDER: ReadonlyArray<readonly [string, string]> = [
  ['header', 'header[data-run-header]'],
  ['ask', 'section[data-run-ask]'],
  ['graph', `section[aria-label="The run's steps as a graph"]`],
  ['steps', LEDGER],
  ['at rest', '[data-run-at-rest]'],
  ['receipts', 'section[aria-label="Receipts"]'],
];

/** The slots a part at its gate draws, in their one order (`PART_SLOTS`), each by what marks it in a part drawn whole. */
const SLOTS: ReadonlyArray<readonly [string, string]> = [
  ['head', '[data-step-head="L"]'],
  ['asks', '[data-part-asks]'],
  ['got', '[data-part-got]'],
  ['said', '[data-part-said]'],
  ['gave', '[data-part-gave="L"]'],
  ['detail', '[data-part-detail]'],
];

/** The names of `marks` found under `scope`, in the document's order. */
async function drawnIn(scope: Page | Locator, marks: ReadonlyArray<readonly [string, string]>) {
  const root = 'goto' in scope ? scope.locator('body') : scope;
  return root.evaluate((el, all) => {
    const found = all.flatMap(([name, mark]) => {
      const at = el.querySelector(mark);
      return at ? [{ name, at }] : [];
    });
    found.sort((a, b) => (a.at.compareDocumentPosition(b.at) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return found.map((f) => f.name);
  }, marks);
}

export default {
  /**
   * The run page in its reading order: GATED, waiting at plan's gate, reads its header, its one ask, its graph, the rows of the steps that
   * did work, the panel at rest and its receipts, each once and in that order. Every step is a closed row; pressed, its part draws its
   * slots in the one order — head, asks, got, said, gave, detail — leaving out the ones it has nothing for, never reordering them. The
   * receipts are links, and none is open at first.
   */
  name: 'run-ledger',
  route: `/runs/${GATED.id}`,
  expect: async (page) => {
    for (const [name, mark] of ORDER) await expectCount(page.locator(mark), 1, `the page draws its ${name} once`);
    const read = await drawnIn(page, ORDER);
    if (read.join() !== ORDER.map(([name]) => name).join())
      throw new Refused(`the page reads ${ORDER.map(([name]) => name).join(', ')} — it reads ${read.join(', ')}`);

    const rows = await page
      .locator(LEDGER)
      .locator('article[data-step-row]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-step-row') ?? ''));
    if (rows.length === 0) throw new Refused('the page lists a row for each step that did work');
    await expectCount(page.locator(LEDGER).locator('article[data-step-part]'), 0, 'and no step body, which is read once a row is opened');
    const order = SLOTS.map(([name]) => name);
    for (const step of rows) {
      const slots = await drawnIn(await openedPart(page, step), SLOTS);
      const kept = order.filter((name) => slots.includes(name));
      if (slots.join() !== kept.join() || slots[0] !== 'head')
        throw new Refused(`${step}'s part draws its slots in the one order, its head first — it draws ${slots.join(', ')}`);
    }
    const gated = await drawnIn(await openedPart(page, GATED.gated), SLOTS);
    if (gated.join() !== order.join()) throw new Refused(`${GATED.gated}, at its gate, draws all six slots — it draws ${gated.join(', ')}`);

    await backToRun(page);
    const receipts = page.locator('section[aria-label="Receipts"]');
    if ((await receipts.locator('[data-receipt-link]').count()) === 0) throw new Refused('the receipts are drawn as links');
    await expectCount(receipts.locator('[data-receipt-sheet]'), 0, 'every receipt closed');
    await expectVisible(receipts.locator('[data-receipt-link]').first(), 'the receipts show their links, closed');
    await settled(page);
    await photograph(page, path.join(OUT, `run-ledger-whole-${await themeOf(page)}.png`), { fullPage: true });
  },
} satisfies PageSpec;
