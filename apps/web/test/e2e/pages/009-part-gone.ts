import type { BrowserContext, Page } from 'playwright';
import { themeOf } from '../board.ts';
import { expectVisible, Refused } from '../checks.ts';
import type { PageSpec } from '../visit.ts';

/** What a person opens whose code is not in the first load: its script's name, the page it is opened on, how, and what it draws. */
const PARTS: readonly { chunk: string; route: string; press?: string; drawn: string }[] = [
  { chunk: 'NewCardForm', route: '/inbox', press: 'New card', drawn: '[role=dialog] form' },
  { chunk: 'NewWorkflowForm', route: '/workflows', press: 'New workflow', drawn: 'form[aria-label="New workflow"]' },
  { chunk: 'GaugesBar', route: '/runs?bar=gauges', drawn: '[data-gauges]' },
  { chunk: 'FactoryStart', route: '/factories/nemia/runs?bar=start:nemia', drawn: '[data-bar-body]' },
];

/**
 * Opens `route` in `context` as a tab the board's scripts were replaced under: `chunk`'s script is asked by a name the
 * server has no file of, until `back` is called.
 */
async function staleTab(context: BrowserContext, base: string, { chunk, route }: { chunk: string; route: string }) {
  const tab = await context.newPage();
  const gone = `**/assets/${chunk}-*.js`;
  await tab.route(gone, (asked) => asked.continue({ url: new URL('/assets/gone.js', base).href }));
  await tab.goto(new URL(route, base).href, { waitUntil: 'load' });
  return { tab, back: () => tab.unroute(gone) };
}

/** The part of `tab` that says its code did not load, and the press in it that loads the page again. */
const saidIn = (tab: Page) => {
  const said = tab.locator('[data-not-loaded]');
  return { said, reload: said.getByRole('button', { name: 'Reload page' }) };
};

export default {
  /**
   * A tab left open across a release, whose scripts the server no longer has: New card, New workflow, the gauges and the start of a run
   * each say in their own place that they did not load, with the press that loads the page again, and the frame stands around them. The
   * press brings the part back. The page that asks for a token, which stands in no frame, says so too, in a browser with no token as wide as a
   * phone, where it wraps. Each
   * tab's failed script is the point, so none is watched for a failed request.
   */
  name: 'part-gone',
  route: '/',
  expect: async (page) => {
    const base = page.url();
    for (const part of PARTS) {
      const { tab, back } = await staleTab(page.context(), base, part);
      const open = async () => {
        if (part.press !== undefined) await tab.getByRole('button', { name: part.press }).first().click();
      };
      await open();
      const { said, reload } = saidIn(tab);
      await expectVisible(said, `${part.chunk}, whose script is gone, says it did not load`);
      await expectVisible(tab.locator('[data-frame-row]'), 'and the frame stands around it');
      await back();
      await Promise.all([tab.waitForEvent('load'), reload.click()]);
      await open();
      await expectVisible(tab.locator(part.drawn), 'once the page is loaded again the part opens');
      await tab.close();
    }
    const bare = await page
      .context()
      .browser()!
      .newContext({ colorScheme: await themeOf(page), viewport: { width: 360, height: 800 } });
    try {
      const { tab, back } = await staleTab(bare, base, { chunk: 'TokenPage', route: '/' });
      const { said, reload } = saidIn(tab);
      await expectVisible(said, 'the page that asks for a token, its script gone, says it did not load');
      if (await said.evaluate((part) => part.scrollWidth > part.clientWidth))
        throw new Refused('at the width of a phone nothing of it is cut or scrolls sideways');
      await back();
      await reload.click();
      await expectVisible(tab.locator('form[data-token-page]'), 'and is there once the page is loaded again');
    } finally {
      await bare.close();
    }
  },
} satisfies PageSpec;
