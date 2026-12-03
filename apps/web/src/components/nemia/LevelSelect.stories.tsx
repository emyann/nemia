import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { LevelSelect } from './LevelSelect';

/** The pick among Manual, Semi-auto and Auto, shared by Nemia's page and a factory's settings. */
const meta: Meta<typeof LevelSelect> = {
  title: 'Pages/LevelSelect',
  component: LevelSelect,
  args: { label: 'Her level', level: 'manual', pending: false, onPick: () => undefined, marks: {} },
};
export default meta;

type Story = StoryObj<typeof LevelSelect>;

/** Showing Manual: opened, it offers the three. */
export const Picking: Story = {
  render: (args) => (
    <div style={{ width: 240, minHeight: 80 }}>
      <LevelSelect {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Her level$/ }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Auto' })).toBeVisible());
    await userEvent.keyboard('{Escape}');
  },
};
