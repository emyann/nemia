import path from 'node:path';
import type { Page } from 'playwright';
import { openRunsTab, photograph, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled } from '../checks.ts';
import { AGENTS, checkoutIn, FACTORIES, FOLDER, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredCard, store, storeCard, storeFactory, storedFactory } from '../world.ts';

/** The card this page files in the factory, to tag and filter. */
const CARD = 'tag-the-cards-by-factory-e2e0';

/** Open `route` of the board `page` shows, and wait for its reads. */
async function open(page: Page, route: string) {
  await page.goto(new URL(route, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/**
 * Every run the Runs page draws, its cards and the rows of both its tabs, once each, with the factories it says; and how many of those
 * are links. It leaves the page on Finished.
 */
async function runsDrawn(page: Page) {
  const factories = new Map<string, string[]>();
  let links = 0;
  for (const tab of ['in-flight', 'finished'] as const) {
    await openRunsTab(page, tab);
    const said = await page.locator('[data-runs-page] [data-run]').evaluateAll((all) =>
      all.map((run) => ({
        id: run.getAttribute('data-run')!,
        factories: [...run.querySelectorAll('[data-factory]')].map((at) => at.getAttribute('data-factory')!),
      })),
    );
    for (const run of said) factories.set(run.id, run.factories);
    links += await page.locator('[data-run] a[data-factory], [data-run] [data-factory] a').count();
  }
  return { factories, links };
}

export default {
  /**
   * Each item says which factory it is in. On Workflows, yours `mine`, which FACTORIES' `hiring` is made to attach beside the checkout's
   * `dev`, is tagged with it, linked to its address, and not with `broken`, whose file does not read, and the factory picked in the address
   * keeps its two, or none and says so; the default factory lists no repository's. On Agents, your agent is tagged with no factory until
   * that factory is made to hire it, then with it. On Runs, FOLDER's row says its factory and every other run `default`; the
   * factory picked in the address keeps its runs alone, counted by the api, and each part says when it keeps none. On the
   * Inbox, a card filed in the factory is tagged with it, linked, every other card says it has no factory yet and wears no tag, and
   * `default` picked leaves the tagged one out. The card is taken back.
   */
  name: 'factory-tags',
  route: '/runs',
  expect: async (page) => {
    const factory = FACTORIES.hiring.name;
    const theme = await themeOf(page);
    const shoot = async (what: string) => {
      await settled(page);
      await photograph(page, path.join(OUT, `factory-tags-${what}-${theme}.png`), { fullPage: true });
    };
    const runs = page.locator('[data-runs-page] [data-run]');
    await expectVisible(runs.first(), 'Runs draws its runs: a card or a row each');
    const all = await runsDrawn(page);
    const total = all.factories.size;
    await expectVisible(
      page.locator(`tr[data-run="${FOLDER.id}"] [data-factory="${factory}"]`, { hasText: factory }),
      `${FOLDER.id}'s row says the factory it was started in, ${factory}, in plain text`,
    );
    const plain = [...all.factories.values()].filter((said) => said.join('|') === 'default').length;
    if (plain !== total - 1) throw new Refused(`and every other run says the default factory — ${plain} of ${total - 1} do`);
    if (all.links) throw new Refused(`no run's factory is a link — ${all.links} are`);
    await open(page, `/runs?factory=${factory}`);
    const picked = await runsDrawn(page);
    if (picked.factories.size !== 1)
      throw new Refused(`with ${factory} picked, Runs keeps its one run — it draws ${[...picked.factories.keys()].join(', ')}`);
    await expectVisible(page.locator(`tr[data-run="${FOLDER.id}"]`), `and that run is ${FOLDER.id}`);
    const counts = await page.locator('[data-count-chip]').evaluateAll((all) => all.map((chip) => chip.getAttribute('data-count-chip')));
    if (counts.join('|') !== '0|1')
      throw new Refused(
        `and each tab says the factory's own count, as the api filtered it, with no part for what waits on you — ${counts.join(', ')}`,
      );
    await shoot('runs');

    await open(page, '/runs?factory=default');
    const plainRuns = (await runsDrawn(page)).factories;
    if (plainRuns.size !== total - 1)
      throw new Refused(`the page's address filtered by default keeps every run that names no factory — ${plainRuns.size} of ${total - 1}`);
    if (plainRuns.has(FOLDER.id)) throw new Refused(`and not ${FOLDER.id} — it is drawn`);

    const empty = FACTORIES.others[0];
    await open(page, `/runs?factory=${empty}`);
    await expectCount(page.locator('[data-section="waiting"]'), 0, `filtered by ${empty}, which holds no run, nothing waits on you`);
    for (const [tab, words] of [
      ['in-flight', 'Nothing is in flight.'],
      ['finished', 'No run has finished yet.'],
    ] as const) {
      await openRunsTab(page, tab);
      await expectCount(runs, 0, `and ${tab} draws no run`);
      await expectTexts(page.locator('[data-nothing]'), [words], 'and says so, plainly');
    }
    await expectCount(
      page.getByRole('link', { name: "Show every factory's" }),
      0,
      "with no link of its own back: the sidebar's factory lines do that",
    );

    const { good, yours } = WORKFLOWS;
    const brokenName = FACTORIES.broken;
    const brokenText = storedFactory(brokenName);
    const offered = checkoutIn(store!, [good.name, yours.name]);
    storeFactory(brokenName, JSON.stringify({ workflows: [good.name, yours.name] }, null, 2));
    try {
      await open(page, '/workflows');
      const mine = page.locator(`section[aria-label="Workflow ${yours.name}"]`);
      await expectTexts(
        mine.locator('[data-factory-tag]'),
        [factory],
        `${yours.name} is tagged with the factory that attaches it, not with ${FACTORIES.broken}, whose file does not read`,
      );
      await expectVisible(mine.locator(`a[data-factory-tag="${factory}"][href="/factories/${factory}"]`), 'its tag linked to its address');
      await expectCount(page.locator('[data-factory-tag="default"]'), 0, 'and no workflow is tagged with the default factory');
      await shoot('workflows');
      const cards = page.locator('section[aria-label^="Workflow "]');
      const every = await cards.count();
      await open(page, `/workflows?factory=${factory}`);
      await expectCount(cards, 2, `with ${factory} picked, Workflows keeps the two it offers`);
      await expectVisible(page.locator(`section[aria-label="Workflow ${good.name}"]`), `the checkout's ${good.name}`);
      await expectVisible(mine, `and ${yours.name}`);
      await open(page, '/workflows?factory=default');
      await expectCount(cards, every, 'with the default factory picked, every workflow, which it offers');
      await open(page, `/workflows?factory=${empty}`);
      await expectCount(cards, 0, `with ${empty} picked, which offers none, Workflows lists none`);
      await expectVisible(page.locator('[data-filtered-out]', { hasText: `No workflows in ${empty}.` }), 'and says so');
      await page.locator('[data-filtered-out]').getByRole('link', { name: "Show every factory's" }).click();
      await page.waitForURL((url) => url.pathname === '/workflows' && !url.searchParams.has('factory'));
      await expectCount(cards, every, 'which shows every workflow again');
    } finally {
      offered();
      storeFactory(brokenName, brokenText);
    }

    const scribe = page.locator(`section[data-agent="${AGENTS.seeded.name}"][data-from="user"]`);
    await open(page, '/agents');
    await expectVisible(scribe, `${AGENTS.seeded.name}, yours, is listed`);
    await expectCount(scribe.locator('[data-factory-tag]'), 0, 'and, hired nowhere, with no tag');
    const hiring = checkoutIn(store!, [good.name], { [`${good.name}/review`]: AGENTS.seeded.name });
    try {
      await open(page, '/agents');
      await expectTexts(scribe.locator('[data-factory-tag]'), [factory], `${AGENTS.seeded.name}, hired by ${factory}, is tagged with it`);
      await expectVisible(scribe.locator(`a[href="/factories/${factory}"]`), 'linked to its address');
      await shoot('agents');
    } finally {
      hiring();
    }

    try {
      storeCard(CARD, `---\nworkflow: ${WORKFLOWS.good.name}\nfactory: ${factory}\n---\nTag the cards by factory\n`);
      await open(page, '/inbox');
      const cards = page.locator('[data-card]');
      const card = page.locator(`[data-card="${CARD}"]`);
      await expectVisible(card.getByText(new RegExp(`^${factory} / `)), 'the card says the factory it is filed in');
      await expectCount(cards.getByText(/^default \/ /), 0, 'no card wears the default factory');
      await shoot('inbox');
    } finally {
      dropStoredCard(CARD);
    }
  },
} satisfies PageSpec;
