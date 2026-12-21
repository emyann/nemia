import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Gate } from './Gate';

/** A step at its gate, with a send-back to itself: the gate the run page opens on, boxed with its own sentence. */
const meta: Meta<typeof Gate> = {
  title: 'Run/Gate',
  component: Gate,
  args: { runId: 'r-1', step: 'plan', approveLine: 'approve r-1 plan' },
  render: (args) => (
    <div style={{ width: 420 }}>
      <Gate {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof Gate>;

/** The gate of `plan`: its sentence, the box for words, Approve, and the send-back form. */
export const AtItsGate: Story = {
  play: async ({ canvasElement }) => {
    const gate = within(canvasElement).getByRole('region', { name: 'The gate of plan' });
    await expect(within(gate).getByRole('button', { name: 'Approve' })).toBeEnabled();
  },
};

/** A gate no send-back reaches: Approve alone. */
export const ApprovalAlone: Story = {
  args: { back: [] },
  play: async ({ canvasElement }) => {
    const gate = within(canvasElement).getByRole('region', { name: 'The gate of plan' });
    await expect(within(gate).getByRole('button', { name: 'Approve' })).toBeEnabled();
    await expect(within(gate).queryByRole('button', { name: /Send back/ })).toBeNull();
  },
};

/** A gate whose list holds a definition item that widens access: Approve waits until Yes or No answers it. */
export const WideningWaits: Story = {
  args: {
    changes: [
      {
        node: 'apply-changes',
        kind: 'Proposal',
        action: 'create',
        name: 'let-the-agent-diff',
        title: 'Let the implementer run git diff',
        declined: false,
        accepted: false,
        widenedBy: ['allow Bash(git diff *)'],
        message: null,
        objects: [{ kind: 'Agent', name: 'implementer', verb: 'update', access: null, fields: null }],
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const gate = within(within(canvasElement).getByRole('region', { name: 'The gate of plan' }));
    await expect(gate.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await userEvent.click(gate.getByRole('checkbox', { name: 'Yes' }));
    await expect(gate.getByRole('button', { name: 'Approve' })).toBeEnabled();
    await userEvent.click(gate.getByRole('checkbox', { name: 'Yes' }));
    await expect(gate.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await userEvent.click(gate.getByRole('checkbox', { name: 'No' }));
    await expect(gate.getByRole('button', { name: 'Approve' })).toBeEnabled();
  },
};
