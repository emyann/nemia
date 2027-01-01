import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { EVERY_CHANGE } from '../../stories/asked.ts';
import { Changes } from './Changes.tsx';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';

/** The changes a gate carries out: read, or answered, each a yes until it is unticked but one that widens access. */
const meta: Meta<PartArgs> = {
  title: 'Run/Changes',
  args: { answers: false, width: 720, onWrite: fn() },
  render: (args) => (
    <PartAt {...args} data={{ changes: EVERY_CHANGE }}>
      {(context) => <Changes context={context} value={[]} />}
    </PartAt>
  ),
};
export default meta;

type Story = StoryObj<PartArgs>;

/** Read only: every kind of change, why one cannot apply said on its row, and a definition's fields under a fold. */
export const Read: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.queryByRole('checkbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-change]')).toHaveLength(EVERY_CHANGE.length);
    await expect(canvas.getByText(/its run is at work/)).toBeVisible();
    await expect(canvas.getByText(/still names charts/)).toBeVisible();
    const fold = within(canvasElement.querySelector<HTMLElement>('[data-change-object]')!).getAllByRole('button')[0];
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(canvasElement.querySelectorAll('[data-diff-field]').length).toBeGreaterThan(0);
    await fits(canvasElement);
    atRest();
  },
};

/** Read only, in a phone's column. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };

/** Answered: a change unticked is declined, and the one that widens access starts unanswered and is accepted by its yes. */
export const Answer: Story = {
  args: { answers: true },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await expect(canvasElement.querySelectorAll('[data-unanswered]')).toHaveLength(1);
    await expect(canvas.getByRole('checkbox', { name: 'Yes: Let the implementer run git diff' })).not.toBeChecked();
    await userEvent.click(canvas.getByRole('checkbox', { name: /Move the reads/ }));
    await expect(args.onWrite).toHaveBeenLastCalledWith('changes', { declined: ['file-cards/move-the-reads'], accepted: [] });
    await userEvent.click(canvas.getByRole('checkbox', { name: 'Yes: Let the implementer run git diff' }));
    await expect(args.onWrite).toHaveBeenLastCalledWith('changes', {
      declined: ['file-cards/move-the-reads'],
      accepted: ['apply-changes/let-the-agent-diff'],
    });
    await expect(canvasElement.querySelectorAll('[data-unanswered]')).toHaveLength(0);
    atRest();
  },
};

/** Answered in a phone's column: each answer drops under its row. */
export const AnswerNarrow: Story = { args: { answers: true, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };
