import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { openRunsTab, photograph, sidebarPlaceLitOf, sidebarPlaceOf, themeOf, openReceipt } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { AGENTS, FACTORIES, WORKFLOWS, seedFinished, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, storeFactory, store } from '../world.ts';

const { good, yours } = WORKFLOWS;

/** The workflow Nemia ships, which a factory may attach by its name. */
const BUILTIN_WORKFLOW = 'stats-review';

/** The factory the page files, made from a template, on a repository that is not the checkout, its workflows in its tree. */
const TREED = 'treed';
/** The template it is made from, as `nemia factory add --template` writes it into its file. */
const TEMPLATE = { source: '/drafts/team', version: '0.1.0', params: {} };
/**
 * The workflow only its tree has: a step whose agent is the tree's own, by its `agent:` line, and a step that names none, which the
 * factory's wiring hires the tree's own agent into.
 */
const OWN = { name: 'tree-only', step: 'only', hired: 'hired' };
/** What its tree's `dev` says of itself, which the checkout's does not, and its one step, which the checkout's lacks. */
const SHADOW = { description: "The tree's own dev, which shadows the checkout's.", step: 'draft' };

/** The agent only its tree has, in its `agents/`, which its own workflow's step names, given the tree's own skill. */
const TREE_AGENT = { name: 'drafter', body: 'You draft, as the tree says.' };
/** The skill only its tree has, in its `skills/`. */
const TREE_SKILL = { name: 'outline', description: "The tree's own outline." };

/** A finished run of the tree's `dev` in TREED, which links to that workflow's page in TREED. */
const TREE_RUN = { id: 'e2e-treed-finished', title: "A run of the factory's own dev", finishedAgo: 5 };

/** The factory the page files on two repositories, attaching nothing: its workflows are read on the one a person picks. */
const TWIN = { name: 'twin', repos: ['one', 'two'] };
/** A name no factory has. */
const GONE = 'gone';
/** The factory the page files, attaching the workflow Nemia ships (`BUILTIN_WORKFLOW`). */
const SHIPPED = 'shipped';

/** A step file with no agent, told `body`. */
const stepFile = (body: string) => `---\nkind: step\nharness: claude\nmodel: sonnet\nplace: git\n---\n${body}\n`;

/** Writes TREED's file and its tree, and TWIN's file; returns what takes them back. */
function written() {
  const folder = path.join(store!, 'factories', TREED);
  const workflows = path.join(folder, 'tree', 'workflows');
  const put = (to: string, text: string) => {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
  };
  put(
    path.join(folder, 'tree', 'factory.json'),
    `${JSON.stringify({ workflows: [good.name, OWN.name, yours.name], hires: { [`${yours.name}/${yours.steps[0]}`]: AGENTS.seeded.name, [`${OWN.name}/${OWN.hired}`]: TREE_AGENT.name } }, null, 2)}\n`,
  );
  put(path.join(workflows, good.name, 'WORKFLOW.md'), `---\ndescription: ${SHADOW.description}\n---\n`);
  put(path.join(workflows, good.name, `${SHADOW.step}.md`), stepFile('Draft it.'));
  put(path.join(workflows, OWN.name, 'WORKFLOW.md'), '---\ndescription: A workflow only this factory has.\n---\n');
  put(path.join(workflows, OWN.name, `${OWN.step}.md`), `---\nkind: step\nagent: ${TREE_AGENT.name}\nplace: git\n---\nDo the one thing.\n`);
  put(path.join(workflows, OWN.name, `${OWN.hired}.md`), '---\nkind: step\nplace: git\n---\nDo the hired thing.\n');
  put(
    path.join(workflows, 'agents', `${TREE_AGENT.name}.md`),
    `---\nharness: claude\nmodel: sonnet\nskills: [${TREE_SKILL.name}]\n---\n${TREE_AGENT.body}\n`,
  );
  put(
    path.join(workflows, 'skills', TREE_SKILL.name, 'SKILL.md'),
    `---\nname: ${TREE_SKILL.name}\ndescription: ${TREE_SKILL.description}\n---\n# Outline\n`,
  );
  storeFactory(TREED, `${JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), template: TEMPLATE }, null, 2)}\n`);
  const twin = TWIN.name;
  storeFactory(twin, `${JSON.stringify({ volumes: worked(TWIN.repos.map((repo) => path.join(store!, repo))) }, null, 2)}\n`);
  return (() => {
    dropStoredFactory(twin);
    dropStoredFactory(TREED);
    fs.rmSync(folder, { recursive: true, force: true });
  }) satisfies () => void;
}

const goto = async (page: Page, to: string) => {
  await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
  await idle(page);
};

/** Refuses unless the page reaches `pathname` under the factory TREED's path within the wait. */
async function expectIn(page: Page, pathname: string, assertion: string) {
  try {
    await page.waitForURL((url) => url.pathname === `/factories/${TREED}${pathname}`, { timeout: WAIT_MS });
  } catch {
    throw new Refused(`${assertion} — the page is at ${page.url()}`);
  }
  await idle(page);
}

export default {
  /**
   * A factory's workflows are read in that factory. TREED is on a repository that is not the checkout, and its workflows are in its
   * tree: picked, the Workflows page lists what the api lists in it, by name — its tree's `dev`, which shadows the checkout's, its
   * `tree-only`, and the one of yours it attaches — each tagged with it alone, none said to be this repository's, the tree's by the
   * origin `factory`. Its `dev` leads to the tree's folder: its one step, no Build, nothing about a checkout or this repository, and
   * why it cannot start there; a press on its step in the shape opens the bar on the tree's step, whose Open, as the step's name in
   * the table, lands on the step's page in the factory. One of yours it hires into still opens its builder, which drafts from the
   * list read with no factory, and starts its run in the factory. TWIN, on two repositories, asks which on the list and on a
   * workflow's page, and is read on the one picked; a name no factory has says so on the page and in the bar; a factory that does
   * not offer a workflow says so on its page. With no factory picked, the tree's workflows are not listed, nor the checkout's `dev`,
   * the default factory working on no repository: yours are. The tree's own agent, pressed on its workflow's step, and its skill
   * each open on their page in the factory, the top bar saying it, which says the factory's way and offers no write: the agent's
   * skill found in its tree, none read as not found, and the skill given by the agent. A finished run of the tree's `dev` in TREED
   * links to that workflow's page in TREED, from its run page and from its row in the runs page's Finished table. Each state is
   * photographed, and the factories and the run are taken back.
   */
  name: 'factory-workflows',
  route: '/workflows',
  expect: async (page) => {
    const theme = await themeOf(page);
    const shoot = async (what: string) => {
      await settled(page);
      await photograph(page, path.join(OUT, `factory-workflows-${what}-${theme}.png`), { fullPage: true });
    };
    const cards = page.locator('section[aria-label^="Workflow "]');
    const card = (name: string) => page.locator(`section[aria-label="Workflow ${name}"]`);
    const takeBack = written();
    try {
      await goto(page, `/workflows?factory=${TREED}`);
      await expectTexts(
        cards.locator('h2'),
        [good.name, OWN.name, yours.name].sort(),
        `with ${TREED} picked, Workflows lists what the api lists in it, by name as a list is paged: its tree's two and the one of yours it attaches`,
      );
      await expectCount(page.locator('section[data-from="factory"]'), 2, "the tree's folders are listed as the factory's, by its origin");
      await expectVisible(card(good.name).getByText(SHADOW.description), `${good.name}'s description is the tree's`);
      await expectCount(page.locator('[data-filtered-out]'), 0, 'and the factory is not said to hold none');
      await expectCount(cards.getByText('this repository'), 0, "no card says this repository's");
      await shoot('list');

      await card(good.name).getByRole('link', { name: good.name, exact: true }).click();
      await expectIn(page, `/workflows/factory/${good.name}`, `${good.name}'s card leads to its page in ${TREED}, by its origin`);
      const article = page.locator(`article[aria-label="Workflow ${good.name}"]`);
      const folder = path.join('factories', TREED, 'tree', 'workflows', good.name);
      await expectVisible(article.locator('[data-folder]', { hasText: folder }), `the page prints the tree's folder, ${folder}`);
      await expectTexts(article.locator('[data-step-cell] a'), [SHADOW.step], "its rows are the tree's one step");
      for (const step of good.steps) await expectCount(article.locator(`[data-step-row="${step}"]`), 0, `and not the checkout's ${step}`);
      await expectCount(article.getByRole('button', { name: 'Build', exact: true }), 0, 'and no Build');
      await expectVisible(
        article.locator('[data-why-not]', { hasText: `in the factory ${TREED}` }),
        'and, its step hired into by no one, why it cannot start there, in place of a start',
      );
      await expectCount(article.getByText('this repository'), 0, "and nothing on the page says this repository's");
      await shoot('workflow');

      await article.locator(`[data-tile="${SHADOW.step}"]`).click();
      const bar = page.locator(`aside[data-bar="spec:factory/${good.name}/${SHADOW.step}"]`);
      await expectVisible(bar.locator('[data-runs-on]'), "a press on the tree's step opens the bar on it, read in the factory");
      await expectCount(bar.getByText('has no step named'), 0, "and not on the checkout's workflow of the same name");
      await expectVisible(bar.getByText("the factory's"), "said to be the factory's");
      await shoot('bar');
      await bar.getByRole('link', { name: 'Open', exact: true }).click();
      await expectIn(page, `/workflows/factory/${good.name}/${SHADOW.step}`, "the bar's Open lands on the step's page in the factory");
      await expectVisible(page.locator('article h1', { hasText: SHADOW.step }), "and the tree's step is drawn");
      await expectVisible(page.locator('[data-from="factory"]', { hasText: "the factory's" }), "said to be the factory's too");
      await expectCount(page.locator('article').getByText('this repository'), 0, "and nothing on it says this repository's");
      await shoot('step');
      await goto(page, `/workflows/repo/${good.name}?factory=${TREED}`);
      await article.getByRole('link', { name: SHADOW.step, exact: true }).click();
      await expectIn(
        page,
        `/workflows/factory/${good.name}/${SHADOW.step}`,
        "the tree's step in the table lands on its page in the factory",
      );
      await expectVisible(page.locator('article h1', { hasText: SHADOW.step }), "and the tree's step is drawn there too");

      await goto(page, `/workflows/user/${yours.name}?factory=${TREED}&build=true`);
      const builder = page.locator(`section[data-builder="${yours.name}"]`);
      await expectVisible(builder, `one of yours opens its builder in ${TREED}, which hires into its step`);
      await expectCount(page.getByText('has hire'), 0, 'drafted from the list read with no factory, so nothing is refused');
      await builder.getByRole('button', { name: 'Close', exact: true }).click();
      await expectCount(builder, 0, 'closed unsaved');
      await page.getByRole('button', { name: 'Start run' }).click();
      await expectVisible(
        page.getByRole('form', { name: `Start a run of ${yours.name}` }).getByText(`in the factory ${TREED}`),
        'and its start, every step filled, runs in the factory, in the side sheet',
      );
      await shoot('yours');

      await goto(page, `/workflows/factory/${OWN.name}?factory=${TREED}`);
      await page.locator(`[data-step-row="${OWN.step}"] [data-agent-link="${TREE_AGENT.name}"]`).click();
      await expectIn(page, `/agents/${TREE_AGENT.name}`, `${OWN.name}'s step row links the tree's own agent in ${TREED}`);
      await expectVisible(
        sidebarPlaceOf(page, 'Agents').and(sidebarPlaceLitOf(page)),
        `the sidebar has ${TREED} open, Agents lit, on the agent's page`,
      );
      const agentPage = page.locator('article');
      const readOnly = agentPage.locator('[data-read-only][data-way="factory"]', { hasText: 'Read only' });
      await expectVisible(readOnly, `the tree's own ${TREE_AGENT.name} opens on its page in ${TREED}, read only`);
      await readOnly.hover();
      await expectVisible(
        page.getByRole('tooltip').getByText(`Belongs to factory ${TREED}. Read-only.`),
        `and its hover says the factory ${TREED} owns it`,
      );
      await expectCount(agentPage.getByRole('button', { name: /^(Save|Remove…?)$/ }), 0, 'and offers no Save and no Remove');
      await expectCount(
        agentPage.locator(`[data-used-by] a[data-node="${OWN.name}/${OWN.step}"]`),
        1,
        `and it names the step of its tree it fills in ${TREED}, once`,
      );
      const hired = agentPage.locator(`[data-used-by] a[data-node="${OWN.name}/${OWN.hired}"]`);
      await expectCount(hired, 1, `and the step of its tree ${TREED} hires it into, which no step's own line names`);
      await expectVisible(
        agentPage.locator(`[data-used-by] a[href="/factories/${TREED}/workflows/factory/${OWN.name}/${OWN.hired}"]`),
        `linked to its page in ${TREED}`,
      );
      await expectVisible(
        agentPage.locator(`[data-skill-tile="${TREE_SKILL.name}"]`).locator('xpath=..').getByText(TREE_SKILL.description),
        `its ${TREE_SKILL.name} is found in its tree, as a start in ${TREED} finds it, and says what it is for`,
      );
      await expectCount(agentPage.getByText('Not found', { exact: true }), 0, 'and no skill it gives reads as not found');
      await shoot('agent');

      await goto(page, `/agents/skills/factory/${TREE_SKILL.name}?factory=${TREED}`);
      await expectVisible(
        sidebarPlaceOf(page, 'Skills').and(sidebarPlaceLitOf(page)),
        `the sidebar has ${TREED} open, Skills lit, on the skill's page`,
      );
      const skillPage = page.locator('article');
      await expectVisible(
        skillPage.locator('h1', { hasText: TREE_SKILL.name }),
        `the tree's own ${TREE_SKILL.name} opens on its page in ${TREED}`,
      );
      await expectVisible(
        skillPage.locator('[data-way="factory"]', { hasText: "edit the factory's tree from the CLI" }),
        "it says a factory's own skill is read-only, and how it changes",
      );
      await expectCount(skillPage.getByRole('button', { name: 'Save', exact: true }), 0, 'and offers no Save');
      await expectCount(skillPage.locator('[data-preload] input:not([disabled])'), 0, 'nor a switch that writes its preload');
      await expectVisible(
        skillPage.locator(`[data-skill-users] [data-agent-link="${TREE_AGENT.name}"]`),
        `it is given by the tree's own ${TREE_AGENT.name}`,
      );
      await shoot('skill');

      const ranBack = seedFinished(store!, {
        ...TREE_RUN,
        factory: TREED,
        workflowDir: path.join(store!, 'factories', TREED, 'tree', 'workflows', good.name),
      });
      try {
        const want = `/factories/${TREED}/workflows/factory/${good.name}`;
        await goto(page, `/factories/${TREED}/runs/${TREE_RUN.id}`);
        const where = await openReceipt(page, 'where');
        const ranFrom = where.locator(`a[data-workflow="${good.name}"]`);
        await expectVisible(ranFrom, `the run of the tree's ${good.name} names its workflow in its receipt of where it ran`);
        const href = await ranFrom.getAttribute('href');
        if (href?.split('?')[0] !== want) throw new Refused(`and links to its page in ${TREED}, ${want} — it links to ${href}`);
        await ranFrom.click();
        await expectIn(page, `/workflows/factory/${good.name}`, `pressed, it lands on the tree's ${good.name} in ${TREED}`);
        await expectVisible(
          page.locator(`article[aria-label="Workflow ${good.name}"] [data-folder]`, { hasText: path.join('factories', TREED, 'tree') }),
          "the tree's folder, not the checkout's",
        );

        await goto(page, `/factories/${TREED}/runs`);
        await openRunsTab(page, 'finished');
        const row = page.locator(`section[data-section="finished"] tr[data-run="${TREE_RUN.id}"] a[data-workflow="${good.name}"]`);
        await expectVisible(row, `its row in the Finished table names its workflow`);
        const rowHref = await row.getAttribute('href');
        if (rowHref?.split('?')[0] !== want) throw new Refused(`and links to its page in ${TREED}, ${want} — it links to ${rowHref}`);
      } finally {
        ranBack();
      }

      await goto(page, `/workflows?factory=${TWIN.name}`);
      const pick = page.locator(`[data-pick-repo="${TWIN.name}"]`);
      await expectTexts(pick.locator('a.font-mono'), TWIN.repos, `${TWIN.name}, on two repositories, asks which, a link each`);
      await expectCount(cards, 0, 'and lists nothing on a guess');
      await shoot('pick');
      await pick.getByRole('link', { name: TWIN.repos[1], exact: true }).click();
      await page.waitForURL(
        (url) => url.pathname === `/factories/${TWIN.name}/workflows` && url.searchParams.get('repo')?.endsWith(TWIN.repos[1]) === true,
      );
      await idle(page);
      await expectVisible(
        page.locator('[data-filtered-out]', { hasText: `No workflows in ${TWIN.name}.` }),
        'the repository picked, the factory is read on it, and offers none',
      );
      await goto(page, `/workflows/repo/${good.name}?factory=${TWIN.name}`);
      await expectCount(
        page.locator(`[data-pick-repo="${TWIN.name}"] a[href^="/factories/${TWIN.name}/workflows/repo/${good.name}?repo="]`),
        2,
        "a workflow's page asks the same, each link to that page in the factory on the repository",
      );

      await goto(page, `/workflows/repo/${good.name}?factory=${GONE}&bar=${encodeURIComponent(`spec:repo/${good.name}/${good.steps[0]}`)}`);
      const unplaced = page.locator(`[data-unplaced="${GONE}"]`, { hasText: `No factory is named ${GONE}.` });
      await expectVisible(unplaced, 'a factory of no such name lists nothing, and the page says why');
      await expectVisible(
        page.locator('aside[data-bar] [data-unplaced]', { hasText: `No factory is named ${GONE}.` }),
        'and so does the bar',
      );
      await expectCount(page.locator('aside[data-bar] [data-runs-on]'), 0, "which draws no step of the checkout's workflow of that name");
      await shoot('refused');
      await unplaced.getByRole('link', { name: "Show every factory's" }).click();
      await page.waitForURL((url) => url.pathname === '/workflows' && !url.searchParams.has('factory'));
      await idle(page);

      await goto(page, `/workflows/repo/${good.name}?factory=${FACTORIES.bare}`);
      await expectVisible(
        page.locator(`[data-not-offered="${FACTORIES.bare}"]`, { hasText: `nemia edit factories/${FACTORIES.bare}` }),
        `${FACTORIES.bare}, which does not offer ${good.name}, says so, with the line that attaches it`,
      );
      await shoot('not-offered');

      storeFactory(
        SHIPPED,
        `${JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), workflows: [BUILTIN_WORKFLOW] }, null, 2)}\n`,
      );
      try {
        await goto(page, `/workflows?factory=${SHIPPED}`);
        const shipped = card(BUILTIN_WORKFLOW);
        await expectVisible(shipped.locator('[data-builtin-tag]'), `${SHIPPED} attaches ${BUILTIN_WORKFLOW}, and its card says Built in`);
        await shoot('built-in');
        await shipped.locator('[data-builtin-tag]').click();
        await page.waitForURL((url) => url.pathname === `/workflows/builtin/${BUILTIN_WORKFLOW}`);
        await idle(page);
        await expectVisible(
          page.locator(`article[aria-label="Workflow ${BUILTIN_WORKFLOW}"]`),
          'the tag leads to the builtin workflow page in the Library, which reads with no factory',
        );
      } finally {
        dropStoredFactory(SHIPPED);
      }

      await goto(page, '/workflows');
      await expectCount(card(OWN.name), 0, "with no factory picked, the tree's own workflow is not listed");
      await expectCount(card(good.name), 0, `nor the checkout's ${good.name}: the default factory works on no repository`);
      await expectVisible(card(yours.name).getByText('the user library', { exact: true }), `and ${yours.name}, yours, is`);
    } finally {
      takeBack();
    }
  },
} satisfies PageSpec;
