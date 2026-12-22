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
    press: { answers: false, act: 'none', count: 0 },
    waits: [],
    declined: [],
    approving: AT_REST,
    onApprove: fn(),
    back: { waits: [], bare: false, sending: AT_REST, onSend: fn() },
  },
};
export default meta;

type Story = StoryObj<typeof GateWord>;

/** On its way: the press says so and takes no second press. */
export const Approving: Story = {
  args: { approving: { isPending: true, error: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /Approving/ })).toBeDisabled();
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
