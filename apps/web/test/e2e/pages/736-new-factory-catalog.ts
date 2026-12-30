import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { asked, factoryFolder, photographBothWidths, widthPast } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** What the api's writes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/** The scratch repository's folder, which is also the name its catalog is given, and the template it holds. */
const CATALOG = 'scratch-templates-repo';
const TEMPLATE = 'grinder';
const SOURCE = `${TEMPLATE}@${CATALOG}`;

/** The factory the page makes from it, and takes back. */
const MADE = 'ground';

/** A phone's window. */
const NARROW = { width: 360, height: 800 };

/**
 * A scratch repository of packages holding one template that asks one setting: a workflow of one step, whose check runs a command on the
 * machine.
 */
function repository(repo: string) {
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const kit = path.join(repo, 'kit/templates', TEMPLATE);
  const flow = path.join(kit, 'workflows/grind');
  fs.mkdirSync(flow, { recursive: true });
  fs.writeFileSync(
    path.join(kit, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: ${TEMPLATE}\n  description: Grinds a backlog into small changes.\nspec:\n  version: 1.0.0\n  settings:\n    grain: { type: string, description: How fine it grinds., default: coarse, ask: true }\n  hires: {}\n`,
  );
  fs.writeFileSync(path.join(flow, 'WORKFLOW.md'), '---\ndescription: Grinds one card.\n---\n\nGrind.\n');
  fs.writeFileSync(path.join(flow, 'pour.md'), '---\nkind: step\nplace: git\nbudget: 2\ncheck: npm run weigh\n---\n\nPour it.\n');
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'the template');
}

/** The answer of the create `press` makes: the dry run's where `dry`, else the filing's, with the body it sent. */
async function created(page: Page, dry: boolean, press: () => Promise<unknown>) {
  const [answer] = await Promise.all([
    page.waitForResponse(
      (r) => {
        const url = new URL(r.url());
        return r.request().method() === 'POST' && url.pathname === '/api/factories' && url.searchParams.has('dryRun') === dry;
      },
      { timeout: WAIT_MS },
    ),
    press(),
  ]);
  if (answer.status() !== 200)
    throw new Refused(`the ${dry ? 'preview' : 'create'} is answered — the api said ${answer.status()} ${await answer.text()}`);
  return { sent: answer.request().postDataJSON() as object, said: (await answer.json()) as { digest?: string } };
}

/** How far the page runs past a phone's window, the window put back after. */
async function pastNarrow(page: Page) {
  const before = page.viewportSize();
  await page.setViewportSize(NARROW);
  const past = await widthPast(page);
  if (before !== null) await page.setViewportSize(before);
  return past;
}

/** From the catalog's row: the template's name opens its page, which shows its workflow and its catalog's trust, at a phone's width too. */
async function opensItsPage(page: Page) {
  await page.locator(`[data-item="${TEMPLATE}"]`).getByRole('link', { name: TEMPLATE, exact: true }).click();
  await page.waitForURL((url) => decodeURIComponent(url.pathname) === `/templates/${SOURCE}`);
  await idle(page);
  const its = page.locator(`[data-template-page="${SOURCE}"]`);
  await expectVisible(its.locator('[data-template-workflow="grind"]'), 'its page shows its workflow');
  await expectVisible(its.locator('[data-trust="unreviewed"]'), "and its catalog's trust label");
  await expectCount(its.locator('[data-trust="official"]'), 0, 'never as one Nemia builds in');
  const past = await pastNarrow(page);
  if (past > 0) throw new Refused(`the template's page fits a phone's width — it runs ${past} px past it`);
}

/** From its page: Create opens the form with the template chosen, after sdlc, its catalog and trust label on its tile. */
async function opensOnTheTemplate(page: Page) {
  await page.getByRole('link', { name: 'Create a factory' }).click();
  await page.waitForURL((url) => url.pathname === '/new-factory' && url.searchParams.get('template') === SOURCE);
  await idle(page);
  const tile = page.locator(`[data-template-offer="${SOURCE}"]`);
  await expectVisible(tile.and(page.locator('[data-selected="true"]')), 'the template pressed is the one chosen');
  await expectVisible(tile.locator('[data-trust="unreviewed"]'), "its tile shows its catalog's trust label before any preview");
  await expectVisible(page.locator('[data-template-offer="sdlc"]'), 'beside the templates Nemia builds in');
}

/**
 * Its setting filled and previewed by the real dry run, which files nothing: what it installs, its trust and who may approve, and Create
 * in Preview's place.
 */
async function previews(page: Page) {
  await page.getByRole('textbox', { name: /^Name/ }).fill(MADE);
  await page.locator('[data-template-setting="grain"]').getByRole('textbox').fill('fine');
  const { sent, said } = await created(page, true, () => page.getByRole('button', { name: 'Preview' }).click());
  const plan = page.locator('[data-factory-plan]');
  await expectVisible(plan.locator('[data-plan-installs="runs"]').getByText('grind/pour'), 'the plan says what it runs on the machine');
  await expectVisible(plan.locator('[data-trust="unreviewed"]'), "the plan says the catalog's trust label");
  await expectVisible(plan.locator('[data-person-only]'), 'and that only a person may approve it');
  await expectCount(page.getByRole('button', { name: 'Preview' }), 0, 'the plan holds the one press');
  const filed = await asked(page, 'GET', `/api/factories/${MADE}`);
  if (filed.status !== 404) throw new Refused(`a preview files nothing — the api reads ${MADE}, ${filed.status}`);
  await photographBothWidths(page, OUT, 'new-factory-catalog', 'plan');
  const past = await pastNarrow(page);
  if (past > 0) throw new Refused(`the plan fits a phone's width — it runs ${past} px past it`);
  return { sent, digest: said.digest };
}

/** Created: exactly what was previewed is sent, with its digest, and the person is on the new factory's first folder. */
async function makes(page: Page, { sent, digest }: { sent: object; digest: string | undefined }) {
  const filing = await created(page, false, () => page.getByRole('button', { name: 'Create factory' }).click());
  const wanted = { ...sent, plan: digest };
  if (digest === undefined || JSON.stringify(filing.sent) !== JSON.stringify(wanted))
    throw new Refused(`Create sends ${JSON.stringify(wanted)} — it sent ${JSON.stringify(filing.sent)}`);
  await page.waitForURL((url) => url.pathname === `/factories/${MADE}/first-folder`);
  await idle(page);
  const read = await asked(page, 'GET', `/api/factories/${MADE}`);
  const source = (read.body as { spec?: { template?: { source?: string } } } | undefined)?.spec?.template?.source;
  const { sets } = sent as { sets?: readonly string[] };
  if (sets?.join() !== 'grain=fine') throw new Refused(`the setting filled is sent — the create sent ${JSON.stringify(sent)}`);
  if (!/"grain":\s*"fine"/.test(JSON.stringify(read.body)))
    throw new Refused(`${MADE} holds the setting — the api answered ${JSON.stringify(read.body)}`);
  if (source !== SOURCE) throw new Refused(`${MADE} is made from ${SOURCE} — the api answered ${read.status} ${source}`);
}

export default {
  /**
   * A factory made from a template a catalog lists, through the real api: a scratch repository holding one is added as an unreviewed
   * catalog; its row on the catalog's page opens its page, which opens the form on it, the form previews it with its setting filled and
   * Create files the plan's digest. The page takes back the factory, the catalog and the repository.
   */
  name: 'new-factory-catalog',
  route: '/',
  expect: async (page) => {
    const api = (route: string) => new URL(route, page.url()).href;
    const repo = path.join(store!, CATALOG);
    const sources = path.join(store!, 'sources');
    const had = new Set(fs.existsSync(sources) ? fs.readdirSync(sources) : []);
    repository(repo);
    try {
      const added = await page.request.post(api('/api/catalogs'), { headers: JSON_BODY, data: { source: repo, trust: 'unreviewed' } });
      if (!added.ok()) throw new Refused(`the scratch catalog is added — the api answered ${added.status()} ${await added.text()}`);
      await page.goto(api(`/catalogs/${CATALOG}`), { waitUntil: 'load' });
      await idle(page);
      await opensItsPage(page);
      await opensOnTheTemplate(page);
      await makes(page, await previews(page));
    } finally {
      await page.goto(api('/templates'), { waitUntil: 'load' });
      await idle(page);
      await asked(page, 'DELETE', `/api/factories/${MADE}`);
      fs.rmSync(factoryFolder(MADE), { recursive: true, force: true });
      await page.request.delete(api(`/api/catalogs/${CATALOG}`), { headers: JSON_BODY }).catch(() => undefined);
      fs.rmSync(repo, { recursive: true, force: true });
      for (const read of fs.existsSync(sources) ? fs.readdirSync(sources) : [])
        if (!had.has(read)) fs.rmSync(path.join(sources, read), { recursive: true, force: true });
    }
    const gone = await asked(page, 'GET', `/api/factories/${MADE}`);
    if (gone.status !== 404) throw new Refused(`${MADE} is taken back — the api still reads it, ${gone.status}`);
  },
} satisfies PageSpec;
