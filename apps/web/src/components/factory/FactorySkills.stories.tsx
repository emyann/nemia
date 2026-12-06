import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { SkillsTable } from './FactorySkills';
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

/** A skill row, the fields a story does not set left as a skill of the factory's home. */
const skill = (name: string, extra: Partial<FactorySkillRow> = {}) =>
  ({
    name,
    description: `What ${name} is for.`,
    origin: 'factory',
    heldIn: 'home',
    volume: null,
    reach: 'every-run',
    off: null,
    usedBy: [],
    installed: null,
    ...extra,
  }) satisfies FactorySkillRow;

/**
 * Every kind of row: held in the home, a shared folder, a repository and its dependencies, the library and Nemia's; one off by the
 * factory, one by the home.
 */
const SKILLS = [
  skill('review-a-change'),
  skill('house-style', { heldIn: 'shared', volume: '/srv/notes', origin: 'repo' }),
  skill('repo-tips', { heldIn: 'repository', volume: '/srv/api', origin: 'repo', reach: 'its-repository' }),
  skill('vendor-helper', { heldIn: 'dependency', volume: '/srv/api', origin: 'repo', reach: 'its-repository' }),
  skill('tidy', { heldIn: 'library', origin: 'user', reach: 'named', usedBy: ['implementer', 'reviewer'] }),
  skill('grilling', { heldIn: 'builtin', origin: 'builtin', reach: 'named' }),
  skill('code-review', {
    heldIn: 'library',
    origin: 'user',
    reach: 'named',
    installed: {
      ...INSTALLED,
      source: 'mattpocock/skills',
      commit: '3f42807e90eff3946e623afa0688ee54c3b6843f',
      catalog: { name: 'mattpocock-skills', trust: 'trusted' },
    },
  }),
  skill('shell-tips', {
    heldIn: 'library',
    origin: 'user',
    reach: 'named',
    installed: { ...INSTALLED, source: 'acme/skills', edited: true },
  }),
  skill('draft-a-spec', { off: 'factory', reach: 'named' }),
  skill('old-habit', { off: 'home', reach: 'named' }),
] satisfies FactorySkillRow[];

/**
 * A factory's skills in one table, one story a state: every kind of row with its reach and its switch, a skill the home turns off with
 * its switch held, a press of a heading that sorts, a switch pressed, and a factory that reaches none.
 */
const meta: Meta<typeof SkillsTable> = {
  title: 'Factory/FactorySkills',
  component: SkillsTable,
  args: { skills: SKILLS, factory: 'acme', onSwitch: fn() },
};
export default meta;

type Story = StoryObj<typeof SkillsTable>;

/** Every kind of row; the home's off skill has its switch held and says why, the factory's off skill has its switch off. */
export const Mixed: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-factory-skill]').length).toBe(SKILLS.length);
    await expect(canvasElement.querySelector('[data-factory-skill="old-habit"] [data-skill-note]')).not.toBeNull();
    await expect(canvasElement.querySelector<HTMLInputElement>('[data-skill-switch="old-habit"] input')).toBeDisabled();
    await expect(canvasElement.querySelector<HTMLInputElement>('[data-skill-switch="draft-a-spec"] input')).not.toBeChecked();
    await expect(canvasElement.querySelector<HTMLInputElement>('[data-skill-switch="review-a-change"] input')).toBeChecked();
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

/** A press of Held in sorts the rows by it, and the table says which way. */
export const Sorted: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('columnheader', { name: 'Held in' }));
    const rows = [...canvasElement.querySelectorAll('[data-factory-skill]')].map((row) => row.getAttribute('data-factory-skill'));
    await expect(rows.length).toBe(SKILLS.length);
    await expect(rows[0]).not.toBe('review-a-change');
  },
};

/** A switch pressed tells its caller the skill's bare name and that it is now off. */
export const Switched: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('switch', { name: 'Offer review-a-change to sessions' }));
    await expect(args.onSwitch).toHaveBeenCalledWith('review-a-change', true);
  },
};

/** A factory that reaches no skill is told what a skill is and where it goes. */
export const None: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-skills-none]')).not.toBeNull();
  },
};
