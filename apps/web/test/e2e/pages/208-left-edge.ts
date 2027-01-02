import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { harnessFolder, sameIn, widthPast } from '../board.ts';
import { idle, Refused } from '../checks.ts';
import { AGENTS, CARDS, CHECKOUT, checkoutIn, FACTORIES, FOLDER, GATED, QUEUE, SESSION, FAKE, WORKFLOWS } from '../seed.ts';
import { launch, type PageSpec } from '../visit.ts';
import { dropStoredProposals, numberedDefinitions, store } from '../world.ts';

/** The route tree, whose routes the page visits. */
const TREE = path.join(import.meta.dirname, '../../../src/routeTree.gen.ts');

/** The factory the factory's routes are read in, and the workflow it is offered for the page's length. */
const AT = `/factories/${FACTORIES.hiring.name}`;
const DEV = WORKFLOWS.good.name;
const YOURS = WORKFLOWS.yours.name;

/** The scratch repository's folder, which is also the name its catalog is given. */
const CATALOG = 'left-edge-catalog-repo';

/** The address of a page that draws: one the seed holds, or the page files. */
type Drawn = { readonly at: string };

/** A proposal's route: it is read at the one the page files, whose name the api gives. */
type Filed = { readonly filed: 'proposal' };

/** A route that draws no page in the seeded store, and why. */
type Redirects = { readonly redirects: string };

/** Each route of the board by its full path, with an address that draws it. */
const ROUTES: Readonly<Record<string, Drawn | Filed | Redirects>> = {
  '/': { at: '/' },
  '/add-ons': { at: '/add-ons' },
  '/agents': { at: '/agents' },
  '/audit': { at: '/audit' },
  '/catalogs': { at: '/catalogs' },
  '/chat': { at: '/chat' },
  '/files': { at: '/files' },
  '/inbox': { at: '/inbox' },
  '/library': { at: '/library' },
  '/nemia': { at: '/nemia' },
  '/new-factory': { at: '/new-factory' },
  '/roles': { at: '/roles' },
  '/settings': { at: '/settings' },
  '/setup': { at: '/setup' },
  '/stats': { at: '/stats' },
  '/storage': { at: '/storage' },
  '/templates': { at: '/templates' },
  '/tokens': { at: '/tokens' },
  '/welcome': { redirects: 'a store that has a factory is sent on to Home; its steps, which redirect nobody, are visited' },
  '/workflows': { at: '/workflows' },
  '/add-ons/$addOn': { at: '/add-ons/github' },
  '/agents/new': { at: '/agents/new' },
  '/catalogs/$catalog': { at: `/catalogs/${CATALOG}` },
  '/factories/$factory': { at: '/factories/nowhere-such' },
  '/inbox/$name': { at: `/inbox/${CARDS.rich.name}` },
  '/runs/$runId': { at: `/runs/${GATED.id}` },
  '/templates/$template': { at: '/templates/sdlc' },
  '/welcome/card': { at: '/welcome/card' },
  '/welcome/factory': { at: '/welcome/factory' },
  '/welcome/next': { at: '/welcome/next' },
  '/welcome/volume': { at: '/welcome/volume' },
  '/runs/': { at: '/runs' },
  '/agents/$from/$agent': { at: `/agents/user/${AGENTS.seeded.name}` },
  '/agents/skills/new': { at: '/agents/skills/new' },
  '/factories/$factory/agents': { at: `${AT}/agents` },
  '/factories/$factory/first-folder': { at: `${AT}/first-folder` },
  '/factories/$factory/inbox': { at: `${AT}/inbox` },
  '/factories/$factory/mcp': { at: `${AT}/mcp` },
  '/factories/$factory/permissions': { at: `${AT}/permissions` },
  '/factories/$factory/roles': { at: `${AT}/roles` },
  '/factories/$factory/settings': { at: `${AT}/settings` },
  '/factories/$factory/skills': { at: `${AT}/skills` },
  '/factories/$factory/stats': { at: `${AT}/stats` },
  '/factories/$factory/volume': { at: `${AT}/volume` },
  '/factories/$factory/workflows': { at: `${AT}/workflows` },
  '/labels/$key/$value': { at: '/labels/team/core' },
  '/workflows/$from/$workflow': { at: `/workflows/user/${YOURS}` },
  '/agents/skills/$from/$skill': { at: '/agents/skills/builtin/create-an-agent' },
  '/factories/$factory/agents/$agent': { at: `${AT}/agents/${WORKFLOWS.good.agent.name}?from=repo` },
  '/factories/$factory/inbox/$name': { at: `${AT}/inbox/${QUEUE.first.name}` },
  '/factories/$factory/proposals/$name': { filed: 'proposal' },
  '/factories/$factory/runs/$runId': { at: `${AT}/runs/${FOLDER.id}` },
  '/factories/$factory/skills/$skill': { at: `${AT}/skills/${CHECKOUT.skill.dir}?from=repo` },
  '/runs/$runId/steps/$step': { at: `/runs/${FAKE.id}/steps/${SESSION.step}` },
  '/workflows/$from/$workflow/$step': { at: `/workflows/user/${YOURS}/plan` },
  '/factories/$factory/proposals/': { at: `${AT}/proposals` },
  '/factories/$factory/runs/': { at: `${AT}/runs` },
  '/factories/$factory/workflows/$from/$workflow': { at: `${AT}/workflows/repo/${DEV}` },
  '/runs/$runId/steps/$step/session': { at: `/runs/${FAKE.id}/steps/${SESSION.step}/session` },
  '/workflows/$from/$workflow/$step/edit': { at: `/workflows/user/${YOURS}/plan/edit` },
  '/factories/$factory/runs/$runId/steps/$step': { at: `${AT}/runs/${FOLDER.id}/steps/${FOLDER.steps[0]}` },
  '/factories/$factory/workflows/$from/$workflow/$step': { at: `${AT}/workflows/repo/${DEV}/review` },
  '/factories/$factory/runs/$runId/steps/$step/session': { at: `${AT}/runs/${FOLDER.id}/steps/${FOLDER.steps[0]}/session` },
  '/factories/$factory/workflows/$from/$workflow/$step/edit': { at: `${AT}/workflows/repo/${DEV}/review/edit` },
};

/** The full path of every route in the tree the board is built from. */
function routesOfTree() {
  const paths = /export interface FileRoutesByFullPath \{([^}]*)\}/.exec(fs.readFileSync(TREE, 'utf8'))?.[1] ?? '';
  return [...paths.matchAll(/^\s*'([^']+)':/gm)].map(([, route = '']) => route);
}

/** The widths each page is read at: a laptop's, and one past the widest the content area grows. */
const WIDTHS = [1440, 2560];

/** The most the first text may stand in from the edge: the padding of the card or the cell that holds it, its border with it. */
const INSET = 24;

/**
 * Where the head's row starts, where the leftmost text of the page's column starts and what it says, and the page's `h1`s. The frame's
 * lines, the strip of tabs and what is not shown are left out.
 */
const readPage = (page: Page) =>
  page.evaluate(() => {
    const head = document.querySelector('[data-frame-head-row]')!.getBoundingClientRect().left;
    const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const main = document.querySelector('main[data-frame-page]')!;
    const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let first: { left: number; text: string } | null = null;
    while (texts.nextNode()) {
      const text = texts.currentNode;
      const holder = text.parentElement;
      if (!holder || !text.textContent?.trim() || holder.closest('[data-frame-lines], [role="tablist"]') || !shown(holder)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const box = range.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1 || holder.getBoundingClientRect().width <= 1) continue;
      if (first === null || box.left < first.left) first = { left: box.left, text: text.textContent.trim().slice(0, 40) };
    }
    return { head, first, names: [...document.querySelectorAll('h1')].filter(shown).map((h1) => h1.textContent) };
  });

/** What is wrong with the page drawn now, at `width`: one line each. */
async function wrongAt(page: Page, width: number) {
  const { head, first, names } = await readPage(page);
  const past = await widthPast(page);
  return [
    ...(first === null ? ['draws no text'] : []),
    ...(first !== null && (first.left < head - 0.5 || first.left > head + INSET)
      ? [`starts at ${Math.round(first.left)}, "${first.text}", and its head at ${Math.round(head)}`]
      : []),
    ...(names.length === 1 ? [] : [`has ${names.length} h1s: ${names.join(', ')}`]),
    ...(past > 0 ? [`runs ${past}px past its window`] : []),
  ].map((wrong) => `at ${width} it ${wrong}`);
}

/** What the api's writes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/**
 * A catalog of one skill added to the store, from a repository the page writes at `repo`.
 * @param page The page whose board's api is asked.
 * @param repo The repository's folder.
 */
async function catalogAdded(page: Page, repo: string) {
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo });
  fs.mkdirSync(path.join(repo, 'scratch-tidy'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'scratch-tidy', 'SKILL.md'), '---\nname: scratch-tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  const answer = await page.request.post(new URL('/api/catalogs', page.url()).href, {
    headers: JSON_BODY,
    data: { source: repo, trust: 'unreviewed' },
  });
  if (!answer.ok()) throw new Refused(`the catalog is added — the api answered ${answer.status()}: ${await answer.text()}`);
}

/**
 * A proposal filed in the factory, another agent for the step it hires one into, and the address of its page.
 * @param page The page whose board's api is asked.
 */
async function proposalFiled(page: Page) {
  const api = (route: string) => new URL(`/api/namespaces/${FACTORIES.hiring.name}/${route}`, page.url()).href;
  const [workflow = '', step = ''] = FACTORIES.hiring.hire.split('/');
  const hire = `${workflow}.${step}`;
  numberedDefinitions();
  const read = (await (await page.request.get(api(`hires/${hire}`))).json()) as { metadata: { resourceVersion: string } };
  const metadata = { name: hire, namespace: FACTORIES.hiring.name, resourceVersion: read.metadata.resourceVersion };
  const answer = await page.request.post(api('proposals'), {
    headers: JSON_BODY,
    data: {
      title: 'another agent for the step',
      objects: [{ kind: 'Hire', verb: 'update', metadata, spec: { workflow, step, agent: AGENTS.seeded.name } }],
    },
  });
  if (answer.status() !== 201) throw new Refused(`the proposal is filed — the api answered ${answer.status()}: ${await answer.text()}`);
  return `${AT}/proposals/${((await answer.json()) as { metadata: { name: string } }).metadata.name}`;
}

export default {
  /**
   * Every route of the board, read off the route tree, so a page added joins or is refused by its name: at 1440 and at 2560 its content
   * starts at the left edge of the frame, where its head starts, it says its name in one `h1`, and it never scrolls sideways. The
   * checkout's `dev` is offered in the factory for the page's length, a catalog is added and a proposal filed, since the seed has neither,
   * and all are taken back after, with what the harness writes as the MCP
   * page reads its servers' states (`harnessFolder`).
   */
  name: 'left-edge',
  route: '/runs',
  expect: async (from) => {
    const tree = routesOfTree();
    const unread = tree.filter((route) => !(route in ROUTES));
    if (unread.length > 0) throw new Refused(`every route has an address in 208-left-edge.ts — none for ${unread.join(', ')}`);
    const left = Object.keys(ROUTES).filter((route) => !tree.includes(route));
    if (left.length > 0) throw new Refused(`208-left-edge.ts names only routes the board has — it has no ${left.join(', ')}`);
    const takeBack = checkoutIn(store!, [DEV]);
    const harnessWas = [harnessFolder(), harnessFolder(path.join(store!, 'factories', FACTORIES.hiring.name, 'harness', 'claude'))];
    const repo = path.join(store!, CATALOG);
    const browser = await launch();
    try {
      await catalogAdded(from, repo);
      const proposal = await proposalFiled(from);
      const page = await sameIn(browser, from, 1440, 900);
      const wrong: string[] = [];
      for (const [route, one] of Object.entries(ROUTES)) {
        if ('redirects' in one) continue;
        const to = 'filed' in one ? proposal : one.at;
        await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
        await idle(page);
        const at = new URL(page.url()).pathname;
        if (at !== new URL(to, page.url()).pathname) wrong.push(`${route}: ${to} leads away, to ${at}`);
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          for (const line of await wrongAt(page, width)) wrong.push(`${route}: ${line}`);
        }
      }
      if (wrong.length > 0) throw new Refused(`every page starts at its frame's left edge, with one heading —\n  ${wrong.join('\n  ')}`);
    } finally {
      await browser.close();
      await from.request.delete(new URL(`/api/catalogs/${CATALOG}`, from.url()).href, { headers: JSON_BODY }).catch(() => undefined);
      dropStoredProposals(FACTORIES.hiring.name);
      fs.rmSync(repo, { recursive: true, force: true });
      for (const putBack of harnessWas) putBack();
      takeBack();
    }
  },
} satisfies PageSpec;
