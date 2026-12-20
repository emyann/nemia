import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { backToRun, openFold, photograph, themeOf, widthPast, openedPart, closeReceipt, openReceipt } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { DIAMOND, FACTORIES, WORKFLOWS, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, dropStoredRun, store, storeFactory, storeRecord, storedFactory, keptSteps } from '../world.ts';

/** The agent the page writes into the checkout's `workflows/agents/` for FACTORIES' `hiring` to hire into `dev`'s `review`. */
const REVIEWER = 'reviewer-e2e';

/** The run of `dev` the page writes in `hiring`, started `--after` DIAMOND's `running`, so it never files `review`. */
const RECENT = { id: 'reviews-in-a-factory-e2e47', title: 'Reviews in a factory' } as const;

const PHONE = { width: 390, height: 844 };

/** The layers a step with an agent is told, read in a factory, in the order the Overview draws them. */
const LAYERS = ['instructions', 'custom', 'folder', 'factory', 'policy'];

/** What the factory's row says of a step told no rules. */
const NONE_TOLD = 'none that can be told';

const goto = async (page: Page, to: string) => {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
};

/** Refuses unless the link `selector` on the page goes to `href`. */
async function expectHref(page: Page, selector: string, href: string, what: string) {
  const link = page.locator(selector).first();
  await expectVisible(link, what);
  const at = await link.getAttribute('href');
  if (at !== href) throw new Refused(`${what}: it links ${href} — it links ${at}`);
}

/**
 * Plants a directory where the store keeps `factory`'s rules, which cannot be told, and reads the step's page there (`placed`) again:
 * refuses unless the page reads all the same, its rules' layer saying the step is told none and never that the factory wrote none. Takes
 * the directory back.
 */
async function untold(page: Page, placed: string, factory: string) {
  const folder = path.join(store!, 'factories', factory);
  const had = fs.existsSync(folder);
  fs.mkdirSync(path.join(folder, 'RULES.md'), { recursive: true });
  try {
    await goto(page, placed);
    const rules = page.locator('[data-layer="factory"]');
    await expectVisible(
      rules.getByText(NONE_TOLD, { exact: true }),
      'rules that cannot be told: the step is told none, and its page says so',
    );
    await expectVisible(page.locator('aside a[href*="/agents/"]'), 'the listing refuses nothing: the hire still reads');
  } finally {
    fs.rmSync(had ? path.join(folder, 'RULES.md') : folder, { recursive: true, force: true });
  }
}

/** A second factory the page files on the checkout, offering `dev` and hiring nothing: where `review`'s own file is read. */
const PLAIN = 'plain';

/**
 * Writes PLAIN's file, the hire of REVIEWER into `hiring`'s `dev/review`, as its one hire (the seeded one into `dev/implement` is refused
 * beside the step's own `agent:` line, as 181-workflow finds), the agent's file, and RECENT's record on the checkout from its `main`, as
 * `wf start` freezes one; returns what takes them back.
 */
function written(checkout: string) {
  const factoryName = FACTORIES.hiring.name;
  const factoryText = storedFactory(factoryName);
  const reviewerFile = path.join(checkout, 'workflows', 'agents', `${REVIEWER}.md`);
  const base = execFileSync('git', ['rev-parse', 'main'], { cwd: checkout, encoding: 'utf8' }).trim();
  fs.writeFileSync(reviewerFile, '---\ndescription: Use this when a change needs reviewing.\n---\nYou review the change.\n');
  storeFactory(
    factoryName,
    JSON.stringify({ ...(JSON.parse(factoryText) as object), hires: { [`${WORKFLOWS.good.name}/review`]: REVIEWER } }, null, 2),
  );
  const run = {
    id: RECENT.id,
    repo: checkout,
    workspace: checkout,
    baseRef: base,
    branch: 'main',
    isolate: true,
    brief: `${RECENT.title}\n\nA run written by the step-told page, in the factory ${FACTORIES.hiring.name}.`,
    workflowDir: path.join(checkout, 'workflows', WORKFLOWS.good.name),
    stepsFiles: keptSteps([
      { name: 'implement', after: [], body: 'Implement what was asked.', harness: 'claude' },
      { name: 'review', after: ['implement'], body: 'Review it.', harness: 'claude' },
    ]),
    after: [DIAMOND.running.id],
    factory: FACTORIES.hiring.name,
    createdAt: new Date().toISOString(),
    steps: { implement: { taskId: null }, review: { taskId: null } },
  };
  storeRecord(RECENT.id, JSON.stringify(run, null, 2));
  const plain = PLAIN;
  storeFactory(plain, JSON.stringify({ volumes: worked([checkout]), workflows: [WORKFLOWS.good.name] }, null, 2));
  return (() => {
    dropStoredFactory(plain);
    dropStoredRun(RECENT.id);
    fs.rmSync(reviewerFile, { force: true });
    storeFactory(factoryName, factoryText);
  }) satisfies () => void;
}

/** On a phone, the step's page is photographed and no wider than the phone; then the window is put back. */
async function onPhone(page: Page) {
  const was = page.viewportSize();
  await page.setViewportSize(PHONE);
  try {
    await settled(page);
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`the step's page fits a phone — it runs ${past}px past it`);
    await photograph(page, path.join(OUT, `step-told-phone-${await themeOf(page)}.png`));
  } finally {
    if (was) await page.setViewportSize(was);
  }
}

export default {
  /**
   * What a step will be told, on its page, read now, on Overview. In a factory on the checkout that hires nothing into it, `dev`'s
   * `review` says on Agent that its file names no agent, nothing marked hired; in FACTORIES' `hiring`, which hires one into it, Agent marks
   * the hire, and Overview draws the five layers in order, each with its words, Read opening the policy in a dialog, the factory's row
   * saying none can be told, the agent linked in the aside and the run of `dev` in that factory among its newest runs. The File tab reads
   * the step's file as written. The run's step links back to the step's page in its place. With rules planted that cannot be told, the
   * page reads all the same. The page writes the hire, the agent, the run and those rules, and takes them back.
   */
  name: 'step-told',
  route: '/workflows',
  expect: async (page) => {
    const theme = await themeOf(page);
    const { good } = WORKFLOWS;
    const factory = FACTORIES.hiring.name;
    const checkout = path.join(store!, 'checkout');
    const takeBack = written(checkout);
    const step = `/workflows/repo/${good.name}/review`;
    const placed = `${step}?factory=${factory}`;
    try {
      await goto(page, `${step}?factory=${PLAIN}&tab=agent`);
      await expectVisible(
        page.locator('[data-step-agent]', { hasText: 'names no agent' }),
        `in ${PLAIN}, hiring nothing: its file names none`,
      );
      await expectCount(page.locator('[data-hired]'), 0, 'and nothing is marked hired');
      await settled(page);
      await photograph(page, path.join(OUT, `step-told-file-${theme}.png`));

      await goto(page, `${placed}&tab=agent`);
      await expectVisible(page.locator('[data-step-agent]', { hasText: `hired by ${factory}` }), 'the hire, marked hired, on Agent');
      await goto(page, placed);
      const order = await page.locator('[data-layer]').evaluateAll((all) => all.map((el) => el.getAttribute('data-layer')));
      if (order.join() !== LAYERS.join()) throw new Refused(`the layers are drawn ${LAYERS.join(', ')} — they are ${order.join(', ')}`);
      await expectHref(
        page,
        'aside a[href*="/agents/"]',
        `/factories/${factory}/agents/${REVIEWER}?from=repo`,
        "the aside links the agent's page, in the factory",
      );
      await expectVisible(
        page.locator('[data-layer="factory"]').getByText(NONE_TOLD, { exact: true }),
        "read in a factory, the factory's row says it tells the step none",
      );
      await page.getByRole('button', { name: 'Read Policy' }).click();
      await expectVisible(page.getByRole('dialog').getByText('Review the change.'), "Read opens the step's own words in a dialog");
      await page.keyboard.press('Escape');
      await expectCount(page.getByRole('dialog'), 0, 'and Escape closes it');
      const recent = page.locator(`[data-recent-run="${RECENT.id}"]`);
      await expectVisible(recent, `${RECENT.id} is among its newest runs`);
      await settled(page);
      await photograph(page, path.join(OUT, `step-told-factory-${theme}.png`));
      await onPhone(page);

      await goto(page, `${placed}&tab=file`);
      const file = page.locator('section[data-file-view]');
      await expectVisible(file.getByText('Review the change.', { exact: true }), "the file's own words, rendered");
      await expectCount(file.getByText('You review the change.'), 0, "and not the hire's, which the loader fills the step with");
      await goto(page, placed);

      await recent.getByRole('link', { name: RECENT.title }).click();
      await page.waitForURL((url) => url.pathname.endsWith(`/runs/${RECENT.id}`) && url.hash === '#step-review');
      await idle(page);
      const back = `/factories/${factory}${step}?repo=${encodeURIComponent(checkout)}`;
      await openFold(await openedPart(page, 'review'), 'detail');
      await expectHref(page, '[data-step-page-link="review"]', back, "the run's step links back to the step's page, in its place");
      await backToRun(page);
      await openReceipt(page, 'where');
      await expectHref(
        page,
        `[data-receipt-sheet="where"] a[data-workflow="${good.name}"]`,
        `/factories/${factory}/workflows/repo/${good.name}?repo=${encodeURIComponent(checkout)}`,
        "the run's receipt of where it ran links its workflow's page, in its place",
      );
      await closeReceipt(page);
      await settled(page);
      await photograph(page, path.join(OUT, `step-told-run-link-${theme}.png`));

      await openFold(await openedPart(page, 'review'), 'detail');
      await page.locator('[data-step-page-link="review"]').click();
      await page.waitForURL((url) => url.pathname === `/factories/${factory}${step}`);
      await idle(page);
      await expectVisible(page.locator('aside a[href*="/agents/"]'), 'back on the step, in the run’s factory');
      await expectHref(
        page,
        `article nav[aria-label="Where you are"] a:has(span:text-is("${good.name}"))`,
        `/factories/${factory}/workflows/repo/${good.name}?repo=${encodeURIComponent(checkout)}`,
        "whose trail's level of its workflow keeps the place",
      );
      await untold(page, placed, factory);
      await goto(page, '/workflows');
    } finally {
      takeBack();
    }
  },
} satisfies PageSpec;
