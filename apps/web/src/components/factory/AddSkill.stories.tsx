import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AddSkillForm } from './AddSkill';
import type { LibrarySkillChoice } from '../../lib/api/skills';

/** The skills of the library the box offers: one of yours, with its words, and one of Nemia's own. */
const SKILLS = [
  { name: 'shell-tips', description: 'Shell habits that keep a session out of trouble', origin: 'user', error: null, found: null },
  { name: 'grilling', description: 'Interview a person until an idea is settled', origin: 'builtin', error: null, found: null },
  { name: 'write-a-decision', description: null, origin: 'user', error: null, found: null },
] satisfies LibrarySkillChoice[];

/**
 * The Add box's form, one story a state: nothing chosen yet, a choice made and pressed, a narrow column, a wide one, nothing to offer,
 * and a refusal of the api.
 */
const meta: Meta<typeof AddSkillForm> = {
  title: 'Factory/AddSkill',
  component: AddSkillForm,
  args: { skills: SKILLS, onAdd: fn(), onCancel: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddSkillForm>;

/** Nothing is chosen: no tile of either group is checked, and Add waits. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    for (const radio of page.getAllByRole('radio')) await expect(radio).not.toBeChecked();
    await expect(page.getAllByRole('radio').length).toBe(SKILLS.length + 2);
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
  },
};

/** A skill and Every run chosen, Add pressed: the caller is told the skill's name and who gets it. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /shell-tips/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: /Every run/ }));
    await expect(canvasElement.querySelector('[data-add-skill-press]')).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith('shell-tips', 'every-run');
  },
};

/** A narrow column (360 px): the tiles stack and nothing scrolls sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(within(canvasElement).getByRole('button', { name: 'Cancel' })).toBeVisible();
  },
};

/** A wide window: the form keeps its own width. */
export const Wide: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill]')).not.toBeNull();
  },
};

/** Every skill of the library is in the list already: the box says so and how to install another. */
export const Nothing: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill-none]')).not.toBeNull();
    await expect(within(canvasElement).queryAllByRole('radio').length).toBe(0);
  },
};

/** The api refused the add: its words are shown under the buttons. */
export const Refused: Story = {
  args: { error: new Error('shell-tips is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('shell-tips is held by the factory already.')).toBeVisible();
  },
};
