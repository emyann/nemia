import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { settled } from '../../../../.storybook/play';
import { StepConflict } from './StepConflict';

const ROWS = [
  { kind: 'removed', was: 5, now: null, words: [{ text: 'effort: low', changed: false }] },
  { kind: 'added', was: null, now: 5, words: [{ text: 'effort: high', changed: false }] },
] as const;

/**
 * The note a conflict leaves: the workflow changed since the file was read, nothing was written and the text typed is kept. Compare
 * draws the file as it is now against the text typed; Take theirs puts the file as it is now in place of it.
 */
const meta: Meta<typeof StepConflict> = {
  title: 'Step/StepConflict',
  component: StepConflict,
  args: { rows: ROWS, onTake: fn() },
  render: (args) => (
    <div style={{ width: 440 }}>
      <StepConflict {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Compare draws the diff, and Take theirs is pressed. */
export const Compare: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const note = within(canvasElement);
    await userEvent.click(note.getByRole('button', { name: 'Compare' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-compare]')).toHaveTextContent('effort: high'));
    await userEvent.click(note.getByRole('button', { name: 'Take theirs' }));
    await expect(args.onTake).toHaveBeenCalled();
    await settled(canvasElement);
  },
};

/** Their file not read yet: both presses wait. */
export const Reading: Story = {
  args: { rows: null },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Compare' })).toBeDisabled();
    await settled(canvasElement);
  },
};
