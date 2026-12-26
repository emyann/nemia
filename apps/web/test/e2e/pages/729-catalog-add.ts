import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photographBothWidths } from '../board.ts';
import { atRest, expectCount, expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, dropStoredFactory, store, storeFactory, storeReconciled } from '../world.ts';

/** What the api's writes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/** The scratch repository's folder, which is also the name its catalog is given. */
const CATALOG = 'scratch-packages-repo';

/** The factory the block is added to, made from the builtin template, and taken back at the page's end. */
const FACTORY = 'catalogued';

/** The workflow block the repository holds, the name it takes in the factory, and the start it suggests. */
const BLOCK = 'writer';
const RENAMED = 'weekly';

/** A scratch repository of packages: one add-on, and beside it the workflow block `writer`, which suggests a weekly start. */
function repository(repo: string) {
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const flow = path.join(repo, 'kit/workflows', BLOCK);
  fs.mkdirSync(flow, { recursive: true });
  fs.writeFileSync(
    path.join(flow, 'WORKFLOW.md'),
    `---\ndescription: Writes the piece of the week.\nsuggests:\n  - kind: time\n    cron: '0 9 * * 1'\n    brief: Write the weekly piece.\n---\n\nWrite.\n`,
  );
  fs.writeFileSync(path.join(flow, 'write.md'), '---\nkind: step\nplace: git\nbudget: 2\n---\n\nWrite the piece.\n');
  const bundle = path.join(repo, 'kit/add-ons/bundle');
  fs.mkdirSync(bundle, { recursive: true });
  fs.writeFileSync(
    path.join(bundle, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: bundle\n  description: Brings the writer.\nspec:\n  version: 1.0.0\n  blocks:\n    workflows:\n      - ${BLOCK}\n`,
  );
  fs.cpSync(flow, path.join(bundle, 'workflows', BLOCK), { recursive: true });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'the writer');
}

/** The factory's own page on the sdlc version the store lists, so a block is added to a real tree. */
async function madeFactory(page: Page) {
  const listed = await page.evaluate(async () => (await fetch('/api/templates')).json());
  const version = (listed as { items: { metadata: { name: string }; spec?: { version?: string } }[] }).items.find(
    (t) => t.metadata.name === 'sdlc',
  )?.spec?.version;
  if (version === undefined) throw new Refused('/api/templates lists no sdlc version to make the factory from');
  const volumes = worked([path.join(store!, 'checkout')]);
  storeFactory(FACTORY, `${JSON.stringify({ volumes, template: { source: 'sdlc', version } }, null, 2)}\n`);
  storeReconciled();
}

/**
<<<<<<< HEAD
 * The api's answer to the upgrade that `act` makes the sheet ask, a dry run or the filing. The wait is armed before `act` and held with
 * it, so an `act` that fails is the page's failure, and the wait it leaves behind, refused as the page closes, is nobody's uncaught one.
 * @param page The page the sheet is open on.
 * @param kind Which of the two is waited for.
 * @param act What the page does to the sheet.
 */
async function upgradeAsked(page: Page, kind: 'dry run' | 'filing', act: () => Promise<void>) {
  const [answer] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === 'POST' &&
        r.url().includes('dryRun') === (kind === 'dry run') &&
        new URL(r.url()).pathname.endsWith('/upgrade'),
      { timeout: WAIT_MS },
    ),
    act(),
  ]);
  return answer;
}

/**
 * Makes a change to the sheet, and waits for its new dry run to be answered and drawn. The answer comes before the sheet draws it, and the
 * plan drawn takes the place of the one before, its checkbox included: a press between the two is let go on what has gone.
 * @param page The page the sheet is open on.
 * @param act The change.
 */
async function previewed(page: Page, act: () => Promise<void>) {
  await upgradeAsked(page, 'dry run', act);
  await expectCount(page.locator('[data-add-on-reading]'), 0, 'the dry run is drawn');
=======
 * Makes a change that asks the sheet's dry run, and waits for its answer and for the sheet to have drawn it: the line that says it is
 * reading goes with the answer, and moves what stands under it. A change that fails is what is said, not the answer that never came.
 */
async function dryRun(page: Page, change: () => Promise<unknown>) {
  await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().includes('dryRun') && new URL(r.url()).pathname.endsWith('/upgrade'),
    ),
    change(),
  ]);
  await expectCount(page.locator('[data-add-on-reading]'), 0, 'the sheet has read what the change brings');
>>>>>>> main-worktree/HEAD
}

export default {
  /**
   * A catalog's page offers Add on each block of a repository of packages. On a scratch repository holding the workflow `writer`, Add
   * opens the sheet with no factory picked; once the factory is, its real dry run shows what it brings and the start it suggests; the
   * workflow is renamed, the start ticked (each asks a new dry run) and Add files the plan's digest, which the api answers 200 with
   * the rename and the accepted start in the body. The Blocks tab then lists the block with its catalog's tag, used by the factory. The
   * page deletes the catalog, the repository and the factory.
   */
  name: 'catalog-add',
  route: '/',
  expect: async (page) => {
    const api = (route: string) => new URL(route, page.url()).href;
    const repo = path.join(store!, CATALOG);
    let there: Page | undefined;
    const sources = path.join(store!, 'sources');
    const had = new Set(fs.existsSync(sources) ? fs.readdirSync(sources) : []);
    repository(repo);
    try {
      await madeFactory(page);
      const added = await page.request.post(api('/api/catalogs'), { headers: JSON_BODY, data: { source: repo, trust: 'unreviewed' } });
      if (added.status() !== 201 && added.status() !== 200)
        throw new Refused(`the scratch catalog is added — the api answered ${added.status()}`);
      there = await page.context().newPage();
      await there.goto(api(`/catalogs/${CATALOG}`), { waitUntil: 'load' });
      await idle(there);
      const row = there.locator(`[data-item="${BLOCK}"]`);
      await expectVisible(row, 'the block is listed on its catalog');
      await row.getByRole('button', { name: `Add ${BLOCK}`, exact: true }).click();
      const sheet = there.locator('[data-catalog-add-sheet]');
      await expectVisible(sheet, 'the sheet opens');
<<<<<<< HEAD
      await sheet.getByRole('button', { name: /Factory/ }).click();
      const option = there.getByRole('option', { name: FACTORY, exact: true });
      await previewed(there, () => option.click());
=======
      const option = there.getByRole('option', { name: FACTORY, exact: true });
      await sheet.getByRole('button', { name: /Factory/ }).click();
      await dryRun(there, () => option.click());
>>>>>>> main-worktree/HEAD
      await expectVisible(sheet.locator('[data-add-section="brings"]'), "the real dry run's brings");
      await expectVisible(sheet.locator('[data-add-section="starts"]'), 'the start the workflow suggests');
      await photographBothWidths(there, OUT, 'catalog-add', 'sheet');
      const name = sheet.getByRole('textbox', { name: 'Name' });
      await name.fill(RENAMED);
<<<<<<< HEAD
      await previewed(there, () => name.blur());
      const start = sheet.locator('label', { has: there.getByRole('checkbox') });
      await atRest(start, "the renamed workflow's start comes to rest before it is ticked");
      await previewed(there, () => start.click());
      const press = sheet.locator('[data-upgrade-press]');
      const answer = await upgradeAsked(there, 'filing', () => press.click());
=======
      await dryRun(there, () => name.blur());
      await dryRun(there, () => sheet.getByRole('checkbox').check({ force: true }));
      const filed = there.waitForResponse(
        (r) => r.request().method() === 'POST' && !r.url().includes('dryRun') && new URL(r.url()).pathname.endsWith('/upgrade'),
      );
      await sheet.locator('[data-upgrade-press]').click();
      const answer = await filed;
>>>>>>> main-worktree/HEAD
      if (answer.status() !== 200)
        throw new Refused(`Add files the plan's digest — the api answered ${answer.status()} ${await answer.text()}`);
      const body = JSON.parse(answer.request().postData() ?? '{}') as { renames?: { name: string }[]; accept?: string[]; plan?: string };
      if (body.renames?.[0]?.name !== RENAMED || body.accept?.length !== 1 || body.plan === undefined)
        throw new Refused(`the filing carries the rename, the accepted start and the digest, it carries ${JSON.stringify(body)}`);
      await expectVisible(sheet.locator('[data-adding]'), 'the sheet waits for the factory to have it');
      storeReconciled();
      await expectCount(sheet, 0, 'and closes by itself once a pass has applied it');
      await there.goto(api('/library'), { waitUntil: 'load' });
      await idle(there);
      const card = there.locator(`[data-block="workflow/${BLOCK}@${CATALOG}"]`);
      await expectVisible(card, 'the Blocks tab lists the block');
      await expectVisible(card.locator(`[data-block-catalog="${CATALOG}"]`), 'with its catalog as its source');
      await expectVisible(card.locator('[data-used-by="1"]'), 'used by the factory it was added to');
      await photographBothWidths(there, OUT, 'catalog-add', 'blocks');
    } finally {
      await there?.close();
      await page.request.delete(api(`/api/catalogs/${CATALOG}`), { headers: JSON_BODY }).catch(() => undefined);
      dropStoredFactory(FACTORY);
      fs.rmSync(path.join(store!, 'factories', FACTORY), { recursive: true, force: true });
      fs.rmSync(repo, { recursive: true, force: true });
      for (const read of fs.existsSync(sources) ? fs.readdirSync(sources) : [])
        if (!had.has(read)) fs.rmSync(path.join(sources, read), { recursive: true, force: true });
      await idle(page);
    }
  },
} satisfies PageSpec;
