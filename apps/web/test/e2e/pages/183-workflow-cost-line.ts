import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { budgetWord } from '../../../src/lib/money.ts';
import { checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, storeFactory, storedFactory } from '../world.ts';

const { hiring } = FACTORIES;
const { good } = WORKFLOWS;

/** The line the page sets, in dollars. */
const USD = 80;

/** The factory's address: the api route a cost line writes. */
const FACTORY_ROUTE = `/api/factories/${hiring.name}`;

/** The cost lines the factory's file keeps, as it reads now. */
const costLinesIn = () => (JSON.parse(storedFactory(hiring.name)) as { costLines?: unknown }).costLines;

/** Press `button` in the aside's cost line, wait for the api's answer to the factory's write, and refuse any but a 200. */
async function wrote(page: Page, button: string) {
  const part = page.locator(`[data-workflow-cost-line="${good.name}"]`);
  const [answer] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === FACTORY_ROUTE, { timeout: WAIT_MS }),
    part.getByRole('button', { name: button, exact: true }).click(),
  ]);
  if (answer.status() !== 200) throw new Refused(`${button} writes — the api answered ${answer.status()}: ${await answer.text()}`);
  await idle(page);
}

export default {
  /**
   * A workflow's page in a factory that offers it: its aside has a Cost line, none set and nothing to clear. A line typed and saved is
   * the factory's file's `costLines`, shown with its done line and read again on a reload; cleared, the file keeps none and the part
   * says so. The factory's file and the checkout are taken back whatever happens.
   */
  name: 'workflow-cost-line',
  route: `/workflows/repo/${good.name}?factory=${hiring.name}`,
  expect: async (page) => {
    const factoryText = storedFactory(hiring.name);
    const takeBack = checkoutIn(store!, [good.name]);
    try {
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const part = page.locator(`[data-workflow-cost-line="${good.name}"]`);
      await expectVisible(part, `the aside holds ${good.name}'s cost line`);
      await expectVisible(part.locator('[data-cost-line-said="none"]'), 'none set yet, and it says so');
      await expectCount(part.getByRole('button', { name: 'Clear', exact: true }), 0, 'with no line set, there is nothing to clear');
      await part.getByRole('textbox', { name: `Cost line of ${good.name}, in dollars` }).fill(String(USD));
      await wrote(page, 'Save');
      const kept = costLinesIn();
      if (JSON.stringify(kept) !== JSON.stringify({ [good.name]: USD }))
        throw new Refused(`saved, the factory's file keeps ${JSON.stringify({ [good.name]: USD })} — it keeps ${JSON.stringify(kept)}`);
      const said = part.locator(`[data-cost-line-said="${USD}"]`, { hasText: budgetWord(USD) });
      await expectVisible(said, `the part shows the line, ${budgetWord(USD)}`);
      await expectVisible(part.locator('[data-cost-line-done]'), 'and says it is saved');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(said, 'the line, read again on a reload');
      await settled(page);
      await photograph(page.locator('[data-workflow-aside]'), path.join(OUT, `workflow-cost-line-${await themeOf(page)}.png`));
      await wrote(page, 'Clear');
      const left = costLinesIn();
      if (left !== undefined && JSON.stringify(left) !== '{}')
        throw new Refused(`cleared, the factory's file keeps no line — it keeps ${JSON.stringify(left)}`);
      await expectVisible(part.locator('[data-cost-line-said="none"]'), 'cleared, the part says none is set');
    } finally {
      storeFactory(hiring.name, factoryText);
      takeBack();
    }
  },
} satisfies PageSpec;
