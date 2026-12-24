import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { StepRow } from './StepRow';
import { runOf } from '../../../.storybook/fixtures/steps';
import { waitingStep, type WaitState } from '../../../.storybook/fixtures/waits';

/** A step of a run's page whose check waits on a condition: its line under the row, a story a state, each narrow and wide. */
const meta: Meta<typeof StepRow> = {
  title: 'Run/StepRowWait',
  component: StepRow,
  args: { run: runOf(waitingStep('running')), step: 'design' },
};
export default meta;
type Story = StoryObj<typeof StepRow>;

/** The step's row waiting on the condition at `state`, in a column `width` across: one line, outside the row's press, and no overflow. */
const waits = (state: WaitState, width: number) =>
  ({
    args: { run: runOf(waitingStep(state)), step: 'design' },
    render: (args) => (
      <div style={{ width, maxWidth: '100%' }}>
        <StepRow {...args} />
      </div>
    ),
    play: async ({ canvasElement }) => {
      const row = canvasElement.querySelector<HTMLElement>('[data-step-row]')!;
      await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
      await expect(row.querySelectorAll('[data-waits-on]')).toHaveLength(1);
      await expect(row.querySelector('button [data-waits-on], a [data-waits-on]')).toBeNull();
      await expect(row.querySelector('[data-condition-by-hand]') !== null).toBe(state === 'down' || state === 'overdue');
    },
  }) satisfies Story;

/** The writer gave a state. */
export const Coded: Story = waits('running', 880);
export const CodedNarrow: Story = waits('running', 360);

/** The writer gave none: the status, and the first sentence of its message. */
export const NoState: Story = waits('plain', 880);
export const NoStateNarrow: Story = waits('plain', 360);

/** Nothing written yet. */
export const Unwritten: Story = waits('unwritten', 880);

/** Its writer is down: why, and the command to copy. */
export const WriterDown: Story = waits('down', 880);
export const WriterDownNarrow: Story = waits('down', 360);

/** Past its hour, its writer running. */
export const Overdue: Story = waits('overdue', 880);

/** The row's press still opens the step in the side sheet; the chevron's opens the message alone, and the address stays. */
export const Press: Story = {
  args: Coded.args,
  render: Coded.render,
  play: async ({ canvasElement, userEvent }) => {
    const at = () => document.querySelector<HTMLElement>('[data-story-ground]')?.dataset.at ?? '';
    const before = at();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'What tests says' }));
    await expect(canvasElement.querySelector('[data-condition-message]')).toBeVisible();
    await expect(at()).toBe(before);
    await userEvent.click(within(canvasElement).getByRole('button', { name: /design/ }));
    await waitFor(() => expect(at()).toContain('step'));
  },
};
