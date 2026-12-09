import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { photographBothWidths } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, watch } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** What the api's deletes ask of a request. */
const JSON_BODY = { 'content-type': 'application/json' };

/** The skill the stand-in catalog holds, and the catalog's name. */
const SKILL = 'stand-in-tidy';
const CATALOG = 'stand-in-catalog';

export default {
  /**
   * A factory's Skills page, on FACTORIES' `hiring`: the Add box takes a skill from a catalog. A stand-in catalog, a git repository
   * this page makes holding one skill with a license, is added over the api; the box, set to A catalog, shows the skill's source, the
   * commit it will pin, its license and the catalog's trust label before Add; Add with Only where named installs it into the library,
   * pinned in the lock file at that commit, and the row reads that it is stored in the library. A URL that cannot be fetched is then
   * refused, with the api's words shown and Add held. The page puts everything back: the factory's list, the library, the catalog.
   */
  name: 'factory-skills-source',
  route: `/factories/${FACTORIES.hiring.name}/skills`,
  expect: async (page) => {
    const api = (route: string) => new URL(route, page.url()).href;
    const record = path.join(store!, 'factories', FACTORIES.hiring.name, 'skills.json');
    const was = fs.existsSync(record) ? fs.readFileSync(record, 'utf8') : null;
    const lockFile = path.join(store!, 'workflows', 'skills-lock.json');
    const lockWas = fs.existsSync(lockFile) ? fs.readFileSync(lockFile, 'utf8') : null;
    const repo = path.join(store!, 'stand-in-catalog-repo');
    fs.mkdirSync(repo, { recursive: true });
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'main');
    fs.mkdirSync(path.join(repo, SKILL), { recursive: true });
    fs.writeFileSync(
      path.join(repo, SKILL, 'SKILL.md'),
      `---\nname: ${SKILL}\ndescription: Tidies a folder.\nlicense: MIT\n---\nTidy it.\n`,
    );
    fs.writeFileSync(path.join(repo, 'LICENSE'), 'MIT License\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'first');
    const commit = git('rev-parse', 'HEAD');
    try {
      const made = await page.request.post(api('/api/catalogs'), { data: { source: repo, name: CATALOG, trust: 'trusted' } });
      if (!made.ok()) throw new Error(`the stand-in catalog was not added: ${made.status()} ${await made.text()}`);
      await page.reload({ waitUntil: 'load' });
      await idle(page);

      await page.locator('[data-add-skill-open]').click();
      const box = page.locator('[data-add-skill]');
      await expectVisible(box, 'Add a skill opens the Add box');
      await box.locator('[data-add-skill-from-choice="catalog"]').click();
      await box.getByRole('button', { name: /Catalog/ }).click();
      await page.getByRole('option', { name: CATALOG }).click();
      await box.locator(`[data-add-skill-item="${SKILL}"]`).click();
      const plan = box.locator('[data-add-skill-plan]');
      await expectVisible(plan, 'the box shows what the install would pin before Add');
      await expectVisible(plan.locator('[data-add-skill-commit]', { hasText: commit.slice(0, 7) }), "the commit shown is the repository's");
      await expectVisible(plan.getByText('MIT'), 'its license');
      await expectVisible(plan.locator('[data-trust="trusted"]'), "and the catalog's trust label");
      await expectCount(box.locator('[data-add-skill-press]:not([data-disabled])'), 0, 'Add waits for who gets it');
      await box.locator('[data-add-skill-gets="named"]').click();
      await expectCount(box.locator('[data-add-skill-press]:not([data-disabled])'), 1, 'and is free once it is chosen');
      await photographBothWidths(page, OUT, 'factory-skills-source', 'plan');
      await box.locator('[data-add-skill-press]').click();

      const row = page.locator(`[data-factory-skill="${SKILL}"][data-skill-gets="named"]`);
      await expectVisible(row, `${SKILL} is in the list, read Only where named`);
      await expectVisible(row.locator('[data-skill-stored]', { hasText: /library/i }), 'and says it is stored in the library');
      const lock = JSON.parse(fs.readFileSync(path.join(store!, 'workflows', 'skills-lock.json'), 'utf8')) as {
        skills: Record<string, { commit: string }>;
      };
      if (lock.skills[SKILL]?.commit !== commit) throw new Error(`the lock file does not pin ${SKILL} at ${commit}`);
      if (!fs.existsSync(path.join(store!, 'workflows', 'skills', SKILL, 'SKILL.md')))
        throw new Error('the library holds no SKILL.md of it');
      await photographBothWidths(page, OUT, 'factory-skills-source', 'added');

      const other = await page.context().newPage();
      try {
        const { problems } = watch(other);
        await other.goto(page.url(), { waitUntil: 'load' });
        await idle(other);
        await other.locator('[data-add-skill-open]').click();
        const refusing = other.locator('[data-add-skill]');
        await refusing.locator('[data-add-skill-from-choice="url"]').click();
        await refusing.locator('[data-add-skill-source] input').fill(path.join(repo, 'nothing-here'));
        await refusing.locator('[data-add-skill-look]').click();
        await expectVisible(refusing.locator('[data-add-skill-refused]'), 'a source that cannot be fetched is refused, with why');
        await expectCount(refusing.locator('[data-add-skill-press]:not([data-disabled])'), 0, 'and Add stays held');
        await photographBothWidths(other, OUT, 'factory-skills-source', 'refused');
        await idle(other);
        const seen = problems();
        const others = seen.filter(
          (p) =>
            !p.startsWith('request answered 422: POST ') &&
            !/^console error: Failed to load resource: the server responded with a status of 422\b/.test(p),
        );
        if (seen.length === 0 || others.length)
          throw new Refused(
            `the page saw its one refusal as the browser reports it and nothing else — it saw:\n    ${seen.join('\n    ')}`,
          );
      } finally {
        await other.close();
      }
    } finally {
      await page.request
        .delete(api(`/api/namespaces/${FACTORIES.hiring.name}/skilluses/${SKILL}`), { headers: JSON_BODY })
        .catch(() => undefined);
      const read = await page.request.get(api(`/api/skills/${SKILL}`));
      if (read.ok()) {
        const version = ((await read.json()) as { metadata: { resourceVersion: string } }).metadata.resourceVersion;
        await page.request.delete(api(`/api/skills/${SKILL}?resourceVersion=${encodeURIComponent(version)}`), { headers: JSON_BODY });
      }
      await page.request.delete(api(`/api/catalogs/${CATALOG}`), { headers: JSON_BODY });
      if (was === null) fs.rmSync(record, { force: true });
      else fs.writeFileSync(record, was);
      fs.rmSync(repo, { recursive: true, force: true });
      if (lockWas === null) fs.rmSync(lockFile, { force: true });
      else fs.writeFileSync(lockFile, lockWas);
      await idle(page);
    }
  },
} satisfies PageSpec;
