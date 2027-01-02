import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photographBothWidths } from '../board.ts';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, dropStoredProposals, numberedDefinitions, OUT, store, storeFactory } from '../world.ts';

/** The skill the stand-in repository holds. */
const SKILL = 'stand-in-tidy';

/** The factory the page files, made from a template, with a workflow and an agent of its own in its tree. */
const FACTORY = 'skilled-tree';
const TEMPLATE = { source: '/drafts/team', version: '0.1.0', params: {} };
const FLOW = 'tidy-flow';
const STEP = 'sweep';
const AGENT = 'keeper';

/** The step's file before the skill is given: a comment and an order of keys a give must keep. */
const STEP_FILE = `---\n# who sweeps\nkind: step\nagent: ${AGENT}   # the factory's own\nplace: git\nbudget: 2\n---\n\nSweep the folder.\n`;

/** Makes the stand-in repository: one skill with a license. Answers the commit it is at. */
function repository(repo: string) {
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=e@e', '-c', 'user.name=e', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  fs.mkdirSync(path.join(repo, SKILL), { recursive: true });
  fs.writeFileSync(path.join(repo, SKILL, 'SKILL.md'), `---\nname: ${SKILL}\ndescription: Tidies a folder.\nlicense: MIT\n---\nTidy it.\n`);
  fs.writeFileSync(path.join(repo, 'LICENSE'), 'MIT License\n');
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  return git('rev-parse', 'HEAD');
}

/** Files the factory, its tree holding its own workflow and the agent that works its step. Answers the step's and the agent's file. */
function madeFactory() {
  const tree = path.join(store!, 'factories', FACTORY, 'tree');
  const put = (at: string, text: string) => {
    const to = path.join(tree, at);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
    return to;
  };
  put('factory.json', `${JSON.stringify({ workflows: [FLOW], hires: {} }, null, 2)}\n`);
  put(`workflows/${FLOW}/WORKFLOW.md`, '---\ndescription: Tidies the folder.\n---\n');
  const step = put(`workflows/${FLOW}/${STEP}.md`, STEP_FILE);
  const agent = put(
    `workflows/agents/${AGENT}.md`,
    '---\ndescription: Keeps the folder tidy.\nharness: claude\nmodel: sonnet\n---\n\nKeep it tidy.\n',
  );
  storeFactory(FACTORY, `${JSON.stringify({ volumes: worked([path.join(store!, 'elsewhere')]), template: TEMPLATE }, null, 2)}\n`);
  numberedDefinitions();
  return { step, agent };
}

/** The row of the Give sheet for `holder`, once its press reads `word`. */
const pressed = (page: Page, holder: string, word: string) =>
  page.locator(`[data-give-holder="${holder}"]`).getByRole('button', { name: new RegExp(`^${word} `) });

/** Refuses unless the file at `at` holds exactly `text`. */
function holds(at: string, text: string, what: string) {
  const now = fs.readFileSync(at, 'utf8');
  if (now !== text) throw new Refused(`${what} — it holds:\n${now}`);
}

export default {
  /**
   * A skill from its source to a step, all on the board. An address that names a source fills the Library's Add with it; the Add looks a
   * stand-in repository up, shows the commit and license it will pin, and adds its skill to the library, on whose page no factory uses
   * it. A factory's Add picks it from the library, offering no source and linking to the Library, and Give to… gives it to a step of the
   * factory's own workflow, whose file changes by its `skills:` line alone, and to the factory's own agent. The skill's page then names
   * the factory and has no Remove; once both are taken back and the row removed, Remove… asks and the skill is gone. The page puts
   * everything back.
   */
  name: 'library-skill',
  route: '/library',
  expect: async (page) => {
    const to = async (route: string) => {
      await page.goto(new URL(route, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    };
    const lockFile = path.join(store!, 'workflows', 'skills-lock.json');
    const lockWas = fs.existsSync(lockFile) ? fs.readFileSync(lockFile, 'utf8') : null;
    const repo = path.join(store!, 'stand-in-skill-repo');
    const commit = repository(repo);
    const files = madeFactory();
    try {
      await to(`/library?add=skill&from=${encodeURIComponent(repo)}`);
      const add = page.getByRole('dialog', { name: 'Add a skill' });
      await expectVisible(add, "an address opens the Library's box");
      const typed = await add.getByRole('textbox', { name: /Source/ }).inputValue();
      if (typed !== repo) throw new Refused(`a loaded address fills the source — it holds "${typed}"`);
      await add.getByRole('button', { name: 'Cancel' }).click();
      await expectCount(add, 0, 'Cancel closes it');
      await page.getByRole('button', { name: 'Add a skill' }).click();
      await expectVisible(add, "Add a skill opens the Library's box");
      await add.getByRole('textbox', { name: /Source/ }).fill(repo);
      await expectCount(add.getByRole('button', { name: 'Add', exact: true, disabled: false }), 0, 'Add waits for the look');
      await add.getByRole('button', { name: 'Look it up' }).click();
      const plan = add.locator(`[data-skill-source-plan="${SKILL}"]`);
      await expectVisible(
        plan.locator('[data-skill-source-commit]', { hasText: commit.slice(0, 7) }),
        'the commit it will pin shows before Add',
      );
      await expectVisible(plan.getByText('MIT'), 'with its license');
      await photographBothWidths(page, OUT, 'library-skill', 'plan');
      await add.getByRole('button', { name: 'Add', exact: true }).click();
      await page.waitForURL((url) => url.pathname === `/agents/skills/user/${SKILL}`);
      const use = page.locator('[data-library-skill-use]');
      await expectVisible(use.getByText('No factory uses it.'), "Add leads to the skill's page, which no factory uses yet");
      const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8')) as { skills: Record<string, { commit: string }> };
      if (lock.skills[SKILL]?.commit !== commit) throw new Refused(`the lock file pins ${SKILL} at ${commit}`);

      await to(`/factories/${FACTORY}/skills`);
      await page.locator('[data-add-skill-open]').click();
      const pick = page.getByRole('dialog', { name: 'Add a skill' });
      await expectVisible(pick.locator(`[data-add-skill-choice="${SKILL}"]`), "the factory's Add offers the library's skill");
      await expectCount(pick.getByRole('textbox'), 0, 'and asks for no source');
      await expectVisible(pick.locator('[data-add-skill-new] a[href="/library?add=skill"]'), 'a new one is added in the Library');
      await pick.locator(`[data-add-skill-choice="${SKILL}"]`).click();
      await pick.locator('[data-add-skill-gets="named"]').click();
      await photographBothWidths(page, OUT, 'library-skill', 'pick');
      await pick.getByRole('button', { name: 'Add', exact: true }).click();
      const row = page.locator(`[data-factory-skill="${SKILL}"]`);
      await expectVisible(row, 'the skill is in the list');

      const step = `${FLOW}/${STEP}`;
      await row.locator('[data-skill-give]').click();
      await pressed(page, step, 'Give').click();
      await expectVisible(pressed(page, step, 'Take back'), 'the step is given it');
      holds(
        files.step,
        STEP_FILE.replace('budget: 2\n', `budget: 2\nskills: ${SKILL}\n`),
        "the step's file changes by its skills: line alone",
      );
      await pressed(page, AGENT, 'Give').click();
      await expectVisible(pressed(page, AGENT, 'Take back'), "and so is the factory's own agent");
      if (!fs.readFileSync(files.agent, 'utf8').includes(`skills: ${SKILL}\n`)) throw new Refused("the agent's file names the skill");
      await photographBothWidths(page, OUT, 'library-skill', 'give');

      await to(`/agents/skills/user/${SKILL}`);
      await expectVisible(use.locator(`[data-library-skill-factory="${FACTORY}"] a`), "the skill's page names the factory");
      await expectCount(use.locator('[data-library-skill-remove]'), 0, 'and offers no Remove while it uses it');
      await photographBothWidths(page, OUT, 'library-skill', 'used');

      await use.locator(`[data-library-skill-factory="${FACTORY}"] a`).click();
      await row.locator('[data-skill-give]').click();
      await pressed(page, step, 'Take back').click();
      await expectVisible(pressed(page, step, 'Give'), 'taken back from the step');
      holds(files.step, STEP_FILE, "the step's file is as it was before");
      await pressed(page, AGENT, 'Take back').click();
      await expectVisible(pressed(page, AGENT, 'Give'), 'and from the agent');
      await page.keyboard.press('Escape');
      await row.locator('[data-skill-remove]').click();
      await expectCount(row, 0, "Remove takes it off the factory's list");

      await to(`/agents/skills/user/${SKILL}`);
      await use.locator('[data-library-skill-remove]').click();
      await expectVisible(use.locator('[data-library-skill-asks]', { hasText: SKILL }), 'Remove… names the folder first');
      await use.getByRole('button', { name: 'Remove', exact: true }).click();
      await page.waitForURL((url) => url.pathname === '/library');
      if (fs.existsSync(path.join(store!, 'workflows', 'skills', SKILL))) throw new Refused("the skill's folder is gone");
      await idle(page);
    } finally {
      const read = await page.request.get(new URL(`/api/skills/${SKILL}`, page.url()).href);
      if (read.ok()) fs.rmSync(path.join(store!, 'workflows', 'skills', SKILL), { recursive: true, force: true });
      dropStoredProposals(FACTORY);
      dropStoredFactory(FACTORY);
      fs.rmSync(path.join(store!, 'factories', FACTORY), { recursive: true, force: true });
      fs.rmSync(repo, { recursive: true, force: true });
      if (lockWas === null) fs.rmSync(lockFile, { force: true });
      else fs.writeFileSync(lockFile, lockWas);
    }
  },
} satisfies PageSpec;
