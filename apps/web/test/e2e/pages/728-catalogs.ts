import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { photographBothWidths } from '../board.ts';
import { expectVisible, idle } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** What the api's deletes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/** The scratch repository's folder, which is also the name its catalog is given. */
const CATALOG = 'scratch-catalog-repo';

export default {
  /**
   * The Library's Catalogs tab: the Add a catalog form takes a scratch git repository holding one skill, left Unreviewed, and its card
   * arrives with that label and the count `1 skill`. The page deletes the catalog and the repository after.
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
      await page.getByRole('textbox', { name: 'Source' }).fill(repo);
      await page.getByRole('radio', { name: 'unreviewed' }).check({ force: true });
      await page.locator('[data-add-catalog-press]').click();
      const card = page.locator(`[data-catalog="${CATALOG}"]`);
      await expectVisible(card, 'the added catalog has its card');
      await expectVisible(card.locator('[data-trust="unreviewed"]'), 'labelled unreviewed');
      await expectVisible(card.locator('[data-catalog-counts]', { hasText: '1 skill' }), 'and says it holds one skill');
      await photographBothWidths(page, OUT, 'catalogs', 'added');
    } finally {
      await page.request.delete(api(`/api/catalogs/${CATALOG}`), { headers: JSON_BODY }).catch(() => undefined);
      fs.rmSync(repo, { recursive: true, force: true });
      await idle(page);
    }
  },
} satisfies PageSpec;
