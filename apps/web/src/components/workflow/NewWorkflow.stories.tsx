import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { NewWorkflow } from './NewWorkflow';

/** A new workflow of the person's, one story a state: offered, and its form opened, its first step's place not yet chosen. */
const meta: Meta<typeof NewWorkflow> = {
  title: 'Factory/NewWorkflow',
  component: NewWorkflow,
  args: { folder: '/work/nemia/mine', onCreated: () => undefined },
  render: (args) => (
    <div style={{ width: 640, minHeight: 'calc(100dvh - 3rem)' }}>
      <NewWorkflow {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof NewWorkflow>;

/** Offered: New workflow as the list's one filled press. */
export const Offered: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'New workflow' }).closest('[data-cut-button]')).not.toBeNull();
  },
};

/** Opened, in the kit's dialog: its text fields, the two places as radios with neither chosen, Make it held until all are given. */
export const Opened: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'New workflow' }));
    const part = within(document.body);
    await waitFor(() => expect(part.getByRole('textbox', { name: 'Workflow name' })).toBeVisible());
    await expect(part.getByRole('textbox', { name: 'Instructions' })).toBeVisible();
    await expect(part.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked)).toHaveLength(0);
    await expect(part.getByRole('button', { name: 'Make it' })).toBeDisabled();
    atRest();
  },
};
