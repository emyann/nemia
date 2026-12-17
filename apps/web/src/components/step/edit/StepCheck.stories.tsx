import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { settled } from '../../../../.storybook/play';
import { StepCheck } from './StepCheck';

const PLACED = {
  above: [
    {
      step: 'other',
      key: 'consumes',
      line: null,
      column: null,
      reason: 'FieldValueInvalid',
      message: 'other: waits on a step that is not there.',
    },
  ],
  placed: [
    {
      step: 'review',
      key: 'consumes',
      line: 5,
      column: 11,
      reason: 'FieldValueInvalid',
      message: 'review: reads `specs`, which no node produces.',
    },
    { step: 'review', key: 'effort', line: 6, column: 9, reason: 'FieldValueNotSupported', message: '`medum` is not an effort.' },
  ],
} as const;

/**
 * Nemia's check beside the editor: its word, the problems of no line first, each problem on a line with a press to go to it, and the
 * changes since the file was read. It draws what the api answered and works out no suggestion.
 */
const meta: Meta<typeof StepCheck> = {
  title: 'Run/StepCheck',
  component: StepCheck,
  args: { word: '3 problems', failing: true, placed: PLACED, step: 'review', changes: [], onGoTo: fn() },
  render: (args) => (
    <div style={{ width: 340 }}>
      <StepCheck {...args} />
    </div>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Three problems: the one of another step first, then those on lines; a press on a line goes to it. */
export const Problems: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    await expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(3);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Line 6' }));
    await expect(args.onGoTo).toHaveBeenCalledWith(6);
    await settled(canvasElement);
  },
};

/** A clean check: no problem, and no change yet. */
export const Clean: Story = {
  args: { word: 'Valid', failing: false, placed: { above: [], placed: [] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(0);
    await expect(canvasElement.querySelector('[data-changes]')).toHaveTextContent('Nothing changed yet.');
    await settled(canvasElement);
  },
};
