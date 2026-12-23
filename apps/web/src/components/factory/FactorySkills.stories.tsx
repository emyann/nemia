import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { SkillsTable } from './FactorySkills';
import { ROOT_FOLDER } from '../../../.storybook/fixtures/reviewer';
import type { FactorySkillRow } from '../../lib/api/skills';

/** What an installed skill's pin holds, the fields a story does not set left as an unedited install of a MIT skill. */
const INSTALLED = {
  source: 'acme/skills',
  sourceType: 'github',
  url: 'https://github.com/acme/skills',
  ref: 'main',
  commit: '0123456789abcdef0123456789abcdef01234567',
  path: 'skills/tidy/SKILL.md',
  license: { name: 'MIT', file: 'LICENSE' },
  digest: 'd1',
  edited: false,
} satisfies NonNullable<FactorySkillRow['installed']>;

/** A skill row, the fields a story does not set left as a skill of the factory's home that every run gets. */
const skill = (name: string, extra: Partial<FactorySkillRow> = {}) =>
  ({
    name,
    written: name,
    description: `What ${name} is for.`,
    origin: 'factory',
    storedIn: 'home',
    volume: null,
    folder: null,
    gets: 'every-run',
    repository: null,
    chosen: false,
    workflowOnly: false,
    homeOff: false,
    namedBy: [],
    missing: false,
    installed: null,
    ...extra,
  }) satisfies FactorySkillRow;

/**
 * Every kind of row: stored in the home, a shared folder, a repository and its dependencies, the library and Nemia's; one named with its
 * folder in the repository, and one that folder does not hold; one the home turns
 * off, one whose folder is gone, one of the library named and not added, three a built-in workflow alone holds (two its own
 * agent names, one of them with a row, and one another agent names), and one several steps name.
 */
const SKILLS = [
  skill('review-a-change'),
  skill('house-style', { storedIn: 'shared', volume: '/srv/notes', origin: 'repo' }),
  skill('repo-tips', { storedIn: 'repository', volume: '/srv/api', origin: 'repo', gets: 'one-repository' }),
  skill('apps/site:set-type', {
    storedIn: 'repository',
    volume: '/srv/api',
    folder: `apps/site/${ROOT_FOLDER}`,
    origin: 'repo',
    gets: 'named',
    namedBy: ['typeset/compose', 'typesetter'],
  }),
  skill('apps/site:lost-type', {
    origin: null,
    storedIn: null,
    folder: `apps/site/${ROOT_FOLDER}`,
    gets: 'named',
    namedBy: ['typesetter'],
    missing: true,
  }),
  skill('vendor-helper', { storedIn: 'dependency', volume: '/srv/api', origin: 'repo', gets: 'one-repository' }),
  skill('tidy', { storedIn: 'library', origin: 'user', gets: 'named', chosen: true, namedBy: ['implementer', 'reviewer'] }),
  skill('grilling', { storedIn: 'builtin', origin: 'builtin', gets: 'named', chosen: true }),
  skill('code-review', {
    storedIn: 'library',
    origin: 'user',
    gets: 'named',
    installed: {
      ...INSTALLED,
      source: 'mattpocock/skills',
      commit: '3f42807e90eff3946e623afa0688ee54c3b6843f',
      catalog: { name: 'mattpocock-skills', trust: 'trusted' },
    },
  }),
  skill('shell-tips', {
    storedIn: 'library',
    origin: 'user',
    gets: 'one-repository',
    repository: 'api',
    chosen: true,
    installed: { ...INSTALLED, source: 'acme/skills', edited: true },
  }),
  skill('old-habit', { gets: 'named', homeOff: true }),
  skill('lost-skill', {
    origin: null,
    storedIn: null,
    gets: 'named',
    chosen: true,
    namedBy: ['reviewer'],
    missing: true,
  }),
  skill('unadded-skill', { origin: 'user', storedIn: 'library', gets: 'named', namedBy: ['reviewer'], missing: true }),
  skill('judge-the-instructions', { origin: 'builtin', storedIn: 'builtin', gets: 'named', namedBy: ['themis'], workflowOnly: true }),
  skill('read-the-stats', { origin: 'builtin', storedIn: 'builtin', chosen: true, namedBy: ['argus'], workflowOnly: true }),
  skill('groom-the-inbox', {
    origin: 'builtin',
    storedIn: 'builtin',
    gets: 'named',
    namedBy: ['reviewer'],
    missing: true,
    workflowOnly: true,
  }),
  skill('running-tests-before-a-push', {
    storedIn: 'factory',
    gets: 'named',
    namedBy: ['build/implement', 'quick/implement', 'instructions-review/apply-changes'],
  }),
] satisfies FactorySkillRow[];

/**
 * What the list promises at any width: every skill's name is drawn whole, what names it is never broken across two lines, where it is
 * stored stays in its column, and the choice of who gets it is no wider than its word asks, with a few pixels of
 * its column to spare: a screen that draws text at fractions of a pixel draws the word wider than this browser does. It is measured once
 * the board's face is loaded, since the first story of the file is drawn before it, in a wider one.
 */
async function expectReadable(canvasElement: HTMLElement) {
  await document.fonts.ready;
  const names = [...canvasElement.querySelectorAll('[data-factory-skill]')].map((row) => row.firstElementChild?.firstElementChild);
  for (const name of names) await expect(name?.scrollWidth).toBeLessThanOrEqual(name?.clientWidth ?? 0);
  for (const namer of canvasElement.querySelectorAll('[data-skill-namer]')) {
    const line = Number.parseFloat(getComputedStyle(namer).lineHeight);
    await expect(namer.getBoundingClientRect().height).toBeLessThan(line * 1.5);
  }
  for (const stored of canvasElement.querySelectorAll('[data-skill-stored]'))
    await expect(stored.scrollWidth).toBeLessThanOrEqual(stored.clientWidth);
  for (const button of canvasElement.querySelectorAll('[data-skill-gets-control] button')) {
    const { width } = button.getBoundingClientRect();
    await expect(width).toBeLessThanOrEqual(192);
    await expect(width + 4).toBeLessThanOrEqual(button.closest('[data-skill-gets-control]')?.getBoundingClientRect().width ?? 0);
  }
}

/**
 * A factory's skills in one list, one story a state: every kind of row with its choice of who gets it, a skill the home turns off with
 * its choice held, a missing skill with its fix, a choice made, a column of a narrow room, and a factory that uses none.
 */
const meta: Meta<typeof SkillsTable> = {
  title: 'Factory/FactorySkills',
  component: SkillsTable,
  args: { skills: SKILLS, factory: 'acme', repositories: ['api', 'web'], onChange: fn(), onRemove: fn(), onGive: fn() },
};
export default meta;

type Story = StoryObj<typeof SkillsTable>;

/** Every kind of row; the home's off skill has its choice held and says why, the missing one says Missing and the fix. */
export const Mixed: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-factory-skill]').length).toBe(SKILLS.length);
    await expect(canvasElement.querySelector('[data-factory-skill="old-habit"] [data-skill-note]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-skill="lost-skill"] [data-skill-missing]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-skill="review-a-change"] [data-skill-missing]')).toBeNull();
    await expect(canvasElement.querySelector('[data-factory-skill="judge-the-instructions"] [data-skill-missing]')).toBeNull();
    for (const missing of canvasElement.querySelectorAll('[data-skill-missing]')) await expect(missing).not.toHaveTextContent('nemia');
    await expect(canvasElement.querySelector('[data-factory-skill="shell-tips"] [data-skill-repository]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-skill="repo-tips"] [data-skill-repository]')).toBeNull();
    const nested = canvasElement.querySelector<HTMLElement>('[data-factory-skill="apps/site:set-type"]');
    await expect(nested?.querySelector('a')).toHaveAttribute(
      'href',
      expect.stringMatching(/\/factories\/acme\/skills\/apps%2Fsite(:|%3A)set-type\?/),
    );
    await expect(nested?.querySelector('[data-skill-folder]')).toHaveTextContent(`apps/site/${ROOT_FOLDER}`);
    await expect(nested?.querySelector('[data-skill-gets-control]')).toHaveTextContent('Only where named');
    await expect(nested?.querySelector('[data-skill-gets-control] button')).toBeNull();
    await expect(canvasElement.querySelector('[data-factory-skill="apps/site:lost-type"] [data-skill-missing]')).toHaveTextContent(
      `Write it in apps/site/${ROOT_FOLDER}, or take it off typesetter.`,
    );
    const removes = [...canvasElement.querySelectorAll('[data-skill-remove]')].map((one) => one.getAttribute('data-skill-remove'));
    await expect(removes.sort((a, b) => String(a).localeCompare(String(b)))).toEqual(['grilling', 'shell-tips']);
    await expect(canvasElement.querySelector('[data-factory-skill="tidy"] [data-skill-kept]')).not.toBeNull();
    await expectReadable(canvasElement);
  },
};

/** Remove tells its caller the name of the skill taken off. */
export const Removed: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove grilling' }));
    await expect(args.onRemove).toHaveBeenCalledWith('grilling');
  },
};

/** Give to… tells its caller the skill's name; a missing skill has none, nor has a built-in workflow's own, with a row or not. */
export const Given: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Give to… tidy' }));
    await expect(args.onGive).toHaveBeenCalledWith('tidy');
    for (const none of ['lost-skill', 'unadded-skill', 'judge-the-instructions', 'read-the-stats', 'groom-the-inbox'])
      await expect(canvasElement.querySelector(`[data-skill-give="${none}"]`)).toBeNull();
  },
};

/** A skill two repositories hold is given by the name a line writes for it, its volume's with it. */
export const GivenOfAVolume: Story = {
  args: { skills: [skill('look', { written: 'look@web', storedIn: 'repository', volume: 'web', origin: 'repo', gets: 'one-repository' })] },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Give to… look' }));
    await expect(args.onGive).toHaveBeenCalledWith('look@web');
  },
};

/** The same list in a narrow column (360 px): each row stacks, its fields named, and the page does not scroll sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-factory-skill]').length).toBe(SKILLS.length);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(canvasElement.querySelector('[data-factory-skill="grilling"] [data-skill-remove]')).toBeVisible();
    await expectReadable(canvasElement);
  },
};

/**
 * The same list in a wide window, where the page caps it at 768 px: the rows are a table under its headings, a long name takes a second
 * line and no step is split.
 */
export const Wide: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 768 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-factory-skill]').length).toBe(SKILLS.length);
    await expect(canvasElement.querySelector('[data-factory-skill="review-a-change"] [data-skill-stored] > span')).not.toBeVisible();
    await expectReadable(canvasElement);
  },
};

/** An installed skill says where it came from and at which commit, and an edited one says it was edited. */
export const Installed: Story = {
  play: async ({ canvasElement }) => {
    const from = (name: string) => canvasElement.querySelector(`[data-factory-skill="${name}"] [data-skill-installed]`)?.textContent;
    await expect(from('code-review')).toBe('From mattpocock/skills at 3f42807');
    await expect(from('shell-tips')).toBe('From acme/skills at 0123456 · edited');
    await expect(from('tidy')).toBeUndefined();
  },
};

/** A choice made tells its caller the skill's name and who now gets it. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: /Who gets review-a-change/ }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'Only where named' }));
    await expect(args.onChange).toHaveBeenCalledWith('review-a-change', 'named', undefined);
  },
};

/** A skill the home turns off has its choice held. */
export const Held: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: /Who gets old-habit/ })).toBeDisabled();
  },
};

/** A factory that uses no skill is told what a skill is and where it goes. */
export const None: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-skills-none]')).not.toBeNull();
  },
};

/** One choice still out: it shows what was asked and waits, and every other choice and Remove is off. */
export const ChoiceOut: Story = {
  args: {
    skills: SKILLS.filter((one) => ['review-a-change', 'shell-tips'].includes(one.name)),
    pending: true,
    asked: { skill: 'shell-tips', gets: 'named' },
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const out = page.getByRole('button', { name: /Who gets shell-tips/ });
    await expect(out).toHaveTextContent('Only where named');
    await expect(out.querySelector('[data-pending]')).not.toBeNull();
    const other = page.getByRole('button', { name: /Who gets review-a-change/ });
    await expect(other).toBeDisabled();
    await expect(other.querySelector('[data-pending]')).toBeNull();
    await expect(page.getByRole('button', { name: 'Remove shell-tips' })).toBeDisabled();
  },
};
