import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { GateWord } from './GateWord';

const AT_REST = { isPending: false, error: null };

/** A person's word and the gate's one press, whose words are what it does, with Send back beside it. */
const meta: Meta<typeof GateWord> = {
  title: 'Run/GateWord',
  component: GateWord,
  args: {
    step: 'design',
    press: { answers: false, act: 'none', count: 0, holds: false },
    waits: [],
    declined: [],
    files: 'approve',
    sending: AT_REST,
    onPress: fn(),
    back: { waits: [], bare: false, modes: true, sending: AT_REST, onSend: fn() },
  },
};
export default meta;

type Story = StoryObj<typeof GateWord>;

/** On its way: the press says so and takes no second press. */
export const Approving: Story = {
  args: { sending: { isPending: true, error: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Approving/ })).toHaveAttribute('aria-disabled', 'true');
  },
};

/** The longest press in a 360 px column: its words wrap, and nothing scrolls sideways. */
export const LongestNarrow: Story = {
  args: { press: { answers: true, act: 'file', count: 12, holds: true } },
  decorators: [
    (Drawn) => (
      <div data-holder style={{ width: 328, maxWidth: '100%' }}>
        <Drawn />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const holder = canvasElement.querySelector('[data-holder]')!;
    await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
  },
};

/** Held by three things at once, each on a line of its own. */
export const Waiting: Story = {
  args: {
    waits: [
      'Not answered: When does it start?',
      'No amount above $0 for: review',
      'Say yes or no to what widens access: Let the implementer run git diff',
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3);
  },
};
