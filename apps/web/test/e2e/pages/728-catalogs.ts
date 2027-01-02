import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { photographBothWidths } from '../board.ts';
import { atRest, expectCount, expectVisible, idle } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** What the api's deletes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/** The scratch repository's folder, which is also the name its catalog is given. */
const CATALOG = 'scratch-catalog-repo';

export default {
  /**
   * The Library's Catalogs tab: the floating Add a catalog grows into its form, which takes a scratch git repository holding one skill,
   * left Unreviewed; it folds back, the focus on the FAB, and the catalog's card has arrived with that label and the count `1 skill`.
   * Update reads a second skill committed since; Remove asks in a dialog, Escape closes it back into the button, and its answer takes the
   * card away with no reload. The page deletes the repository after, and the catalog where it is left.
   */
  name: 'catalogs',
  route: '/catalogs',
  expect: async (page) => {
    const api = (route: string) => new URL(route, page.url()).href;
    const repo = path.join(store!, CATALOG);
    fs.mkdirSync(repo, { recursive: true });
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'main');
    fs.mkdirSync(path.join(repo, 'scratch-tidy'), { recursive: true });
    fs.writeFileSync(
      path.join(repo, 'scratch-tidy', 'SKILL.md'),
      '---\nname: scratch-tidy\ndescription: Tidies a folder.\n---\nTidy it.\n',
    );
    git('add', '-A');
    git('commit', '-q', '-m', 'first');
    try {
      const fab = page.getByRole('button', { name: 'Add a catalog' });
      const plate = page.getByRole('dialog', { name: 'Add a catalog' });
      await fab.click();
      await atRest(plate, 'the form has grown');
      await photographBothWidths(page, OUT, 'catalogs', 'adding');
      await plate.getByRole('textbox', { name: 'Source' }).fill(repo);
      await plate.getByRole('radio', { name: /^Unreviewed/ }).check({ force: true });
      await plate.getByRole('button', { name: 'Add', exact: true }).click();
      await expectCount(plate, 0, 'the form folds once the catalog is added');
      await expectVisible(fab.and(page.locator(':focus')), 'and the focus is on the FAB again');
      const card = page.locator(`[data-catalog="${CATALOG}"]`);
      await expectVisible(card, 'the added catalog has its card');
      await expectVisible(card.locator('[data-trust="unreviewed"]'), 'labelled unreviewed');
      await expectVisible(card.locator('[data-catalog-counts]', { hasText: '1 skill' }), 'and says it holds one skill');
      await photographBothWidths(page, OUT, 'catalogs', 'added');
      fs.mkdirSync(path.join(repo, 'scratch-pack'), { recursive: true });
      fs.writeFileSync(
        path.join(repo, 'scratch-pack', 'SKILL.md'),
        '---\nname: scratch-pack\ndescription: Packs a release.\n---\nPack it.\n',
      );
      git('add', '-A');
      git('commit', '-q', '-m', 'second');
      await card.locator('[data-catalog-update]').click();
      await expectVisible(card.locator('[data-catalog-counts]', { hasText: '2 skills' }), 'Update reads the second skill');
      const press = card.locator('[data-catalog-remove]');
      const question = page.getByRole('alertdialog', { name: `Remove ${CATALOG}?` });
      await press.click();
      await expectVisible(question.locator('[data-catalog-stays]', { hasText: 'Nothing from it is installed.' }), 'Remove says what stays');
      await page.keyboard.press('Escape');
      await expectCount(question, 0, 'Escape folds the question back');
      await expectVisible(card.locator('[data-catalog-remove]:focus'), 'and the focus is on Remove again');
      await press.click();
      await atRest(question, 'the question has grown');
      await question.getByRole('button', { name: 'Remove' }).click();
      await expectCount(page.locator(`[data-catalog="${CATALOG}"]`), 0, 'the removed catalog has no card');
      await expectVisible(page.locator('section[aria-label="Catalogs"]:focus'), 'and the focus is on the list');
    } finally {
      await page.request.delete(api(`/api/catalogs/${CATALOG}`), { headers: JSON_BODY }).catch(() => undefined);
      fs.rmSync(repo, { recursive: true, force: true });
      await idle(page);
    }
  },
} satisfies PageSpec;
