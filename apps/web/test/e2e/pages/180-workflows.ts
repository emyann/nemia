import { nextVisit, storeLineOf, litOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { store } from '../world.ts';

const { hiring } = FACTORIES;

export default {
  /**
   * The Workflows page: a card per workflow in a grid, each its glyph and name linked to its page, its description, its shape drawn by
   * GraphMark, and its foot; with the legend of the marks behind an (i), and New workflow in the page's head. With no factory picked,
   * the default one working on no repository, it lists yours alone, none said to be this repository's; in FACTORIES' `hiring`, the factory
   * on the checkout, made to offer the checkout's two and yours, it lists those three, each linked to its page in the factory, a folder the
   * loader refuses saying so on its card. Its steps table and its start are on its page (`181-workflow`).
   */
  name: 'workflows',
  route: '/workflows',
  expect: async (page) => {
    await expectVisible(storeLineOf(page, 'Library').and(litOf(page)), 'the sidebar lights Library on the store’s Workflows');
    const { good, broken, yours } = WORKFLOWS;
    const card = (name: string) => page.locator(`section[aria-label="Workflow ${name}"]`);
    await expectCount(page.locator('section[aria-label^="Workflow "]'), 1, 'with no factory, a card for yours alone');
    await expectVisible(
      card(yours.name).getByText('the user library', { exact: true }),
      `${yours.name}, under workflows/ in the store, is yours`,
    );
    await expectCount(page.getByText('this repository', { exact: true }), 0, "the default factory says no workflow is this repository's");
    await page.getByRole('button', { name: 'How to read the marks' }).click();
    await expectVisible(page.getByRole('dialog', { name: 'How to read the marks' }), 'the legend of the marks opens behind its (i)');
    await page.keyboard.press('Escape');

    const takeBack = checkoutIn(store!, [good.name, broken.name, yours.name]);
    try {
      await page.goto(new URL(`/workflows?factory=${hiring.name}`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectCount(
        page.locator('section[aria-label^="Workflow "]'),
        3,
        `in ${hiring.name}, a card per workflow: the checkout's two, and yours`,
      );

      const dev = card(good.name);
      await expectVisible(dev.getByText(good.description, { exact: true }), `${good.name} with its README's first paragraph`);
      await expectCount(dev.getByText(good.more), 0, 'and not the rest of its README, which its page shows');
      await expectCount(dev.getByText(/ steps?$/), 0, 'and no step count');
      await expectCount(
        dev.locator('[data-graph-mark="workflow"] [data-node]'),
        good.steps.length,
        `${good.name}'s card draws its shape, a node per step (${good.steps.join(', ')})`,
      );
      await expectCount(page.locator('article .react-flow, article textarea'), 0, 'no card draws a canvas or a start: their pages do');
      await expectVisible(page.getByRole('button', { name: 'New workflow' }), 'New workflow stands in the page’s head');

      const bad = card(broken.name);
      await expectVisible(bad.locator('[data-refusal]'), 'a folder the loader refuses says so on its card');
      const mine = card(yours.name);
      await expectVisible(
        mine.getByText('the user library', { exact: true }),
        `${yours.name}, under workflows/ in the store, is marked as yours`,
      );

      for (const [from, name] of [
        ['repo', good.name],
        ['repo', broken.name],
        ['user', yours.name],
      ] as const) {
        const href = await card(name).getByRole('heading').getByRole('link').getAttribute('href');
        const to = `/factories/${hiring.name}/workflows/${from}/${name}`;
        if (href !== to) throw new Refused(`${name}'s card links its page in ${hiring.name}, ${to} — it goes to ${href}`);
      }
      await nextVisit(page, async (again) => {
        await again.locator(`section[aria-label="Workflow ${good.name}"]`).getByRole('heading').getByRole('link').click();
        await again.waitForURL((url) => url.pathname === `/factories/${hiring.name}/workflows/repo/${good.name}`, { timeout: WAIT_MS });
        await expectVisible(again.locator('h1', { hasText: new RegExp(`^${good.name}$`) }), "a card's name opens the workflow's page");
        await again.goBack({ waitUntil: 'load' });
        await again.waitForURL((url) => url.pathname === `/factories/${hiring.name}/workflows`, { timeout: WAIT_MS });
        await idle(again);
      });
    } finally {
      takeBack();
    }
  },
} satisfies PageSpec;
