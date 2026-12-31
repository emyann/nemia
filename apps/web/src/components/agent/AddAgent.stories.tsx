import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AddAgentForm } from './AddAgent';
import { floating } from '../../../.storybook/floating';

/** The agents of the library the box offers: two with their words, one with only its role. */
const AGENTS = [
  { name: 'scribe', description: 'Writes the notes of a change', role: 'Technical writer' },
  { name: 'critic', description: 'Reads a diff and says what is wrong with it', role: 'Reviewer' },
  { name: 'tinkerer', description: null, role: 'Prototyper' },
];

/**
 * The Add box's form, one story a state: nothing chosen yet, a choice made and pressed, a narrow column, a wide one, nothing to offer,
 * and a refusal of the api.
 */
const meta: Meta<typeof AddAgentForm> = {
  title: 'Factory/AddAgent',
  component: AddAgentForm,
  args: { agents: AGENTS, onAdd: fn(), onCancel: fn() },
  decorators: [
    floating,
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddAgentForm>;

/** Nothing is chosen: no tile is checked, and Add waits. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    for (const radio of page.getAllByRole('radio')) await expect(radio).not.toBeChecked();
    await expect(page.getAllByRole('radio').length).toBe(AGENTS.length);
    await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled();
  },
};

/** An agent chosen, Add pressed: the caller is told the agent's name. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: /scribe/ }));
    await expect(page.getByRole('button', { name: 'Add' })).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith('scribe');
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
    await expect(canvasElement.querySelector('[data-add-agent]')).not.toBeNull();
  },
};

/** Every agent of the library is in the factory already: the box says so and offers nothing. */
export const Nothing: Story = {
  args: { agents: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-agent-none]')).not.toBeNull();
    await expect(within(canvasElement).queryAllByRole('radio').length).toBe(0);
  },
};

/** The api refused the add: its words are shown above the buttons. */
export const Refused: Story = {
  args: { error: new Error('scribe is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('scribe is held by the factory already.')).toBeVisible();
  },
};
