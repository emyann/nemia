import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { ON_CARD } from '../../stories/grounds.ts';
import { Count, First } from './Counted.tsx';

const ROWS = ['The sign-in keeps the cart', 'The till prints the date', 'The shelf label shows the price'];

/** Some of a list a step gave: how many items it holds, and its first few under its title, with one way to the whole. */
const meta: Meta<typeof First> = {
  title: 'Run/Counted',
  component: First,
  args: { title: 'Fixed', items: ROWS, most: 2, onAll: fn() },
  render: (args) => (
    <div style={{ ...ON_CARD, width: 328 }}>
      <First {...args} />
    </div>
  ),
};
export default meta;

/** Some left out: how many are shown of how many, and the one press that opens them all. */
export const SomeLeftOut: StoryObj<typeof First> = {
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2);
    await expect(canvas.getByText(/the first 2 of 3/)).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'All 3, Fixed' }));
    await expect(args.onAll).toHaveBeenCalledOnce();
  },
};

/** How many, alone. */
export const HowMany: StoryObj<typeof Count> = {
  args: { items: ROWS, one: 'fix', many: 'fixes' },
  render: (args) => (
    <div style={{ ...ON_CARD, width: 328 }}>
      <Count {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-count]')).toHaveTextContent('3 fixes');
  },
};
