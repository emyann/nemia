import { expectVisible, idle } from '../checks.ts';
import type { PageSpec } from '../visit.ts';

/** The template Nemia ships that a factory is made from, and an add-on for it. */
const TEMPLATE = 'sdlc';
const ADD_ON = 'security-review';

export default {
  /**
   * The Library's Templates, under the strip of its four tabs: sdlc's card opens its page, which lists its workflows and the add-ons
   * for it; an add-on there opens its page, and Add-ons lists every add-on Nemia ships.
   */
  name: 'library-packages',
  route: '/templates',
  expect: async (page) => {
    const tabs = page.getByRole('tablist', { name: 'Library' }).getByRole('tab');
    await expectVisible(tabs.filter({ hasText: 'Templates' }), 'the Templates tab');
    await expectVisible(page.locator(`[data-template="${TEMPLATE}"]`), `${TEMPLATE} listed`);
    await page.locator(`[data-template="${TEMPLATE}"] a[href="/templates/${TEMPLATE}"]`).click();
    await page.waitForURL((url) => url.pathname === `/templates/${TEMPLATE}`);
    await idle(page);
    await expectVisible(page.locator(`[data-template-page="${TEMPLATE}"] [data-template-workflow="build"]`), 'its build workflow');
    await page.locator(`[data-template-add-on="${ADD_ON}"] a`).click();
    await page.waitForURL((url) => url.pathname === `/add-ons/${ADD_ON}`);
    await idle(page);
    await expectVisible(page.locator(`[data-add-on-page="${ADD_ON}"] [data-add-on-place]`).first(), 'the step it inserts');
    await page.goto(new URL('/add-ons', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    for (const name of [ADD_ON, 'approve-candidates']) await expectVisible(page.locator(`[data-add-on="${name}"]`), `${name} listed`);
  },
} satisfies PageSpec;
