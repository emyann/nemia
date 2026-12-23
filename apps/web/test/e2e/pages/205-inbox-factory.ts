import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { boxOf, caught, same } from '../caught.ts';
import { cardsPath, photograph, heldIn, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { FACTORIES, hiringStarts, WORKFLOWS, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import {
  OUT,
  dropStoredCard,
  store,
  storeCard,
  storeFactory,
  storedCard,
  storedFactory,
  storedRecord,
  storedRuns,
  takeBackRuns,
} from '../world.ts';

/** The card this page files for the factory, and starts there. */
const CARD = 'hire-the-reviewer-in-the-factory-e2e0';
/** Its first line, and the brief its start is prefilled with. */
const BODY = 'Hire the reviewer in the factory\n\nA card that names its factory, started from the Inbox.';
/** The step of `dev` whose file names no agent, which leaves the workflow unfilled in a factory until it hires into it. */
const UNFILLED = 'review';

/**
 * The factory's file `text` with `hires` in place of the seed's, whose hire into `dev/implement`, a step whose file names its agent, leaves
 * `dev` unread in the factory.
 */
const withHires = (text: string, hires: Record<string, string>) => JSON.stringify({ ...(JSON.parse(text) as object), hires }, null, 2);

/** A card on the Inbox page, by its name. */
const cardIn = (page: Page, name: string) => page.locator(`[data-card="${name}"]`) satisfies Locator;

/** Open the card's start, in the sheet its menu's Start now opens, on a fresh load of the Inbox: the sheet. */
async function openStart(page: Page) {
  await page.goto(page.url(), { waitUntil: 'load' });
  await idle(page);
  await cardIn(page, CARD)
    .getByRole('button', { name: `More actions on ${CARD}` })
    .click();
  await page.getByRole('menuitem', { name: 'Start now, ahead of its chain' }).click();
  return page.getByRole('dialog', { name: `Start ${CARD}` });
}

/**
 * The card's start with the factory's file, as `factoryName` holds it now, on two repositories — the checkout and FACTORIES.bare's folder
 * — first wiring its workflow to none: the start says it is not wired, naming the edit that wires it and both folder names, with no
 * repository and no Start; then wiring it to the checkout's folder name: the start says the checkout as text. Never a Repository list.
 * The caller writes the file back.
 */
async function wiredOnTwo(page: Page, factoryName: string, theme: string) {
  const factory = FACTORIES.hiring.name;
  const checkout = path.join(store!, 'checkout');
  const second = path.join(store!, FACTORIES.bare);
  const found = JSON.parse(storedFactory(factoryName)) as object;
  const write = (workflowRepos: Record<string, string>) =>
    storeFactory(factoryName, JSON.stringify({ ...found, volumes: worked([checkout, second]), workflowRepos }, null, 2));

  write({});
  let item = await openStart(page);
  const unwired = item.locator('[data-unwired="unwired"]');
  await expectVisible(unwired, `on two repositories with ${WORKFLOWS.good.name} wired to none, the start says it is not wired`);
  const said = ((await unwired.textContent()) ?? '').trim();
  for (const fact of [`nemia edit factories/${factory}`, `workflowRepos.${WORKFLOWS.good.name}`, 'checkout', FACTORIES.bare])
    if (!said.includes(fact))
      throw new Refused(`naming the edit that wires it and the folder names (${fact}) — it said ${JSON.stringify(said)}`);
  await expectCount(item.locator('[data-factory-repo]'), 0, 'with no repository to start on');
  await expectCount(item.getByRole('combobox', { name: 'Repository' }), 0, 'and no list to pick one from');
  await expectCount(item.locator(`form[aria-label="Start ${CARD}"]`), 0, 'and no Start: the api would refuse it');
  await settled(page);
  await photograph(page, path.join(OUT, `inbox-factory-unwired-${theme}.png`), { fullPage: true });

  write({ [WORKFLOWS.good.name]: 'checkout' });
  item = await openStart(page);
  await expectTexts(item.locator('[data-factory-repo]'), [checkout], `wired to checkout, the start says ${checkout} as text`);
  await expectCount(item.getByRole('combobox', { name: 'Repository' }), 0, 'never a list of the two');
  await expectCount(item.locator('[data-unwired]'), 0, 'and no longer that it is not wired');
  await settled(page);
  await photograph(page, path.join(OUT, `inbox-factory-wired-${theme}.png`), { fullPage: true });
}

export default {
  /**
   * An inbox card that names a factory (`factory:`) is started in it. Its start lists the workflows the factory offers, by name, the
   * card's preset among them, and says as text the repository the factory gives it, never a list of them: its only one; on two
   * repositories, that it is not wired, naming the edit, then, wired, the one its wiring names (`wiredOnTwo`). A workflow whose step
   * the factory hires no one into says so in the package's words, with no Start. Once the factory hires into it, the start sends
   * `?factory=` and no repository, the record names the factory and the repository its wiring gives, and the card stays in the inbox,
   * started, its place on the page the one the run's head starts from. The card, the hires, the factory's file, the agent hired and the
   * run are taken back.
   */
  name: 'inbox-factory',
  route: '/inbox',
  expect: async (page) => {
    const checkout = path.join(store!, 'checkout');
    const factory = FACTORIES.hiring.name;
    const factoryName = factory;
    const factoryText = storedFactory(factoryName);
    const runsBefore = storedRuns();
    const theme = await themeOf(page);
    const other = await page.context().newPage();
    let unhire = () => {};
    try {
      storeFactory(factoryName, withHires(factoryText, {}));
      storeCard(CARD, `---\nworkflow: ${WORKFLOWS.good.name}\nfactory: ${factory}\n---\n${BODY}\n`);
      const { problems } = watch(other);
      await other.goto(page.url(), { waitUntil: 'load' });
      let item = await openStart(other);
      const pick = item.locator('[data-pick-workflow]');
      await expectVisible(pick, `Start opens ${CARD}'s start form`);
      if ((await heldIn(pick)) !== WORKFLOWS.good.name)
        throw new Refused(
          `the start is preset to the workflow the card names, among those ${factory} offers — it was ${JSON.stringify(await heldIn(pick))}`,
        );
      await expectTexts(item.locator('[data-factory-repo]'), [checkout], `and says the repository ${factory} gives it, its only one`);
      await expectCount(item.getByRole('combobox', { name: 'Repository' }), 0, 'as text, never a list');
      await expectVisible(
        item.locator('[data-unfilled]', { hasText: `nemia apply -f hire.yaml -n ${factory} (a Hire named dev.${UNFILLED})` }),
        `${WORKFLOWS.good.name}'s ${UNFILLED} has no agent in ${factory}: the start says so, and the hire that fills it`,
      );
      await expectCount(item.locator(`form[aria-label="Start ${CARD}"]`), 0, 'with no Start: the api would refuse it');
      await settled(other);
      await photograph(other, path.join(OUT, `inbox-factory-unfilled-${theme}.png`), { fullPage: true });
      await wiredOnTwo(other, factoryName, theme);
      storeFactory(factoryName, withHires(factoryText, {}));

      unhire = hiringStarts(store!);
      item = await openStart(other);
      const form = item.locator(`form[aria-label="Start ${CARD}"]`);
      await expectVisible(form, `hired into ${UNFILLED}, the card's start offers Start`);
      await expectVisible(
        form.getByText(`in the factory ${factory}`, { exact: false }),
        `and says the run runs in the factory (${factory})`,
      );
      await settled(other);
      await photograph(other, path.join(OUT, `inbox-factory-start-${theme}.png`), { fullPage: true });
      const card = await boxOf(other, `[data-travels="${CARD}"]`);
      const answered = other.waitForResponse(
        (r) => r.request().method() === 'POST' && cardsPath(CARD, 'start').test(new URL(r.url()).pathname),
        { timeout: WAIT_MS },
      );
      const move = await caught(other, () => form.getByRole('button', { name: 'Start' }).click(), '[data-travelled]', 600);
      const started = await answered;
      const sent = new URL(started.url()).searchParams;
      if (sent.get('factory') !== factory || sent.has('repo'))
        throw new Refused(`the start names the factory in its query, and no repository — it was sent to ${started.url()}`);
      if (started.status() !== 201)
        throw new Refused(`the api starts the card in ${factory} — it answered ${started.status()}: ${await started.text()}`);
      const { id } = (await started.json()) as { id: string };
      await other.waitForURL(`**/runs/${id}`, { timeout: WAIT_MS });
      if (move === null || !same(move.from, card))
        throw new Refused(
          `the card becomes its run's head — the head started at ${JSON.stringify(move?.from)}, the card stood at ${JSON.stringify(card)}`,
        );
      const record = storedRecord(id) as {
        factory?: string;
        repo?: string;
        from?: { inbox?: string };
      };
      const got = { factory: record.factory, repo: record.repo, from: record.from?.inbox };
      const expected = { factory, repo: checkout, from: CARD };
      if (JSON.stringify(got) !== JSON.stringify(expected))
        throw new Refused(
          `the record is the card's start in ${factory} — it holds ${JSON.stringify(got)}, not ${JSON.stringify(expected)}`,
        );
      if (storedCard(CARD) === null)
        throw new Refused(`the card stays in the inbox once its run is written — nemia get card ${CARD} shows none`);
      await idle(other);
      const seen = problems();
      if (seen.length)
        throw new Refused(
          `no console error and no failed request while starting a card in a factory — ${seen.length} seen:\n    ${seen.join('\n    ')}`,
        );
    } finally {
      await other.close();
      takeBackRuns(runsBefore);
      dropStoredCard(CARD);
      unhire();
      storeFactory(factoryName, factoryText);
    }
  },
} satisfies PageSpec;
