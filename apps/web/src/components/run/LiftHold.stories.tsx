import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { LiftHold } from './LiftHold';

/** Lift, where a run is held: asked once a menu's Lift… was pressed. */
const meta: Meta<typeof LiftHold> = {
  title: 'Run/LiftHold',
  component: LiftHold,
  args: { id: 'board-hold-the-floor-a1b2', onClose: fn() },
  render: (args) => (
    <div style={{ width: 400 }}>
      <LiftHold {...args} />
    </div>
  ),
};
export default meta;

/** Asked, once a menu's Lift… was pressed: what a lift does, Lift and Keep it, which closes the question. */
export const Asking: StoryObj<typeof meta> = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('button', { name: 'Lift' })).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Keep it' }));
    await expect(args.onClose).toHaveBeenCalled();
  },
};
