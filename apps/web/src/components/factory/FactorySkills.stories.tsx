import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { SkillsTable } from './FactorySkills';
import type { FactorySkillRow } from '../../lib/api/skills';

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
