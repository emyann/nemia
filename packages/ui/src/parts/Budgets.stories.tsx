import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { budgetsOf } from '../../stories/asked.ts';
import { Budgets } from './Budgets.tsx';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';

/** A step's budgets: read, answered while its gate is the viewer's, and as a closeout says them with no gate. */
const meta: Meta<PartArgs> = {
  title: 'Run/Budgets',
  args: { answers: false, width: 720, onWrite: fn() },
  render: (args) => (
    <PartAt {...args} data={{ budgets: budgetsOf('proposed') }}>
      {(context) => <Budgets context={context} />}
    </PartAt>
  ),
};
export default meta;

type Story = StoryObj<PartArgs>;

const fieldOf = (root: HTMLElement) => within(root).getByRole('textbox', { name: 'The budget of review, in dollars' });
const aboveIn = (root: HTMLElement) => root.querySelector('[data-budget="review"] [data-above-words]');

/** That review's row is drawn whole: its bar with its cap and what recent runs measured, each figure in words. */
const drawsReview = async (root: HTMLElement) => {
  const row = root.querySelector('[data-budget="review"]')!;
  await expect([...row.querySelectorAll('[data-mark]')].map((mark) => mark.getAttribute('data-mark'))).toEqual(['median', 'p90', 'cap']);
  await expect(row.querySelector('[data-median]')).toHaveTextContent('median $21.40');
  await expect(row.querySelector('[data-p90]')).toHaveTextContent('p90 $48.00');
};

/** Read only: each cap as an amount beside its bar, and no field. */
export const Read: Story = {
  play: async ({ canvasElement, canvas }) => {
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-amount]')).toHaveLength(2);
    await drawsReview(canvasElement);
    await fits(canvasElement);
  },
};

/** Read only, in a phone's column. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };

/** Answered: review's $60 is above its workflow's $40. The words above it follow the amount as it is typed, before the field is left. */
export const Answer: Story = {
  args: { answers: true },
  play: async ({ args, canvasElement, userEvent }) => {
    const field = fieldOf(canvasElement);
    await expect(field).toHaveValue('$60.00');
    await drawsReview(canvasElement);
    await expect(aboveIn(canvasElement)).not.toBeNull();
    await userEvent.clear(field);
    await expect(args.onWrite).toHaveBeenLastCalledWith('amounts', { review: '' });
    await userEvent.type(field, '35');
    await expect(field).toHaveFocus();
    await expect(aboveIn(canvasElement)).toBeNull();
    const bar = canvasElement.querySelector('[data-budget="review"] [role="meter"]')!;
    await expect(bar, 'the bar follows the cap as it is typed').toHaveAttribute('aria-valuetext', expect.stringContaining('of $35.00'));
    await expect(args.onWrite).toHaveBeenLastCalledWith('amounts', { review: '35' });
    await userEvent.type(field, '0');
    await expect(aboveIn(canvasElement)).not.toBeNull();
    atRest();
    await expect(field).toHaveValue('$350.00');
  },
};

/** Answered in a phone's column: each step and its cap on one line, the bar and its figures under them. */
export const AnswerNarrow: Story = {
  args: { answers: true, width: 360 },
  play: async ({ canvasElement }) => {
    await drawsReview(canvasElement);
    const bar = canvasElement.querySelector('[data-budget="review"] [role="meter"]')!.getBoundingClientRect();
    await expect(bar.top).toBeGreaterThanOrEqual(fieldOf(canvasElement).getBoundingClientRect().bottom);
    await fits(canvasElement);
  },
};

/** Past the line its factory set: the sentence follows the caps typed, and goes once they keep the run within the line. */
export const PastTheLine: Story = {
  args: { answers: true, width: 560 },
  render: (args) => (
    <PartAt {...args} data={{ budgets: budgetsOf('proposed', true) }}>
      {(context) => <Budgets context={context} />}
    </PartAt>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const past = () => canvasElement.querySelector('[data-past-line]');
    await expect(past()).toHaveTextContent(/passes the line of \$50/);
    const field = fieldOf(canvasElement);
    await userEvent.clear(field);
    await userEvent.type(field, '10');
    await expect(past()).toBeNull();
    await userEvent.clear(field);
    await userEvent.type(field, '1450');
    await expect(past()).toHaveTextContent('$1461.10');
    atRest();
    await expect(field.scrollWidth, 'a cap of four figures is whole in its field').toBeLessThanOrEqual(field.clientWidth);
  },
};

/**
 * Approved: the same rows with the caps the approval set, read only though the viewer may answer, what each has spent under its cap, and
 * why each was proposed a press away.
 */
export const Approved: Story = {
  args: { answers: true },
  render: (args) => (
    <PartAt {...args} data={{ budgets: budgetsOf('approved') }}>
      {(context) => <Budgets context={context} />}
    </PartAt>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await drawsReview(canvasElement);
    await expect(canvasElement.querySelector('[data-budget="review"] [data-spent]')).toHaveTextContent('spent $31.20');
    await expect(canvasElement, 'nothing says a figure is still to come').not.toHaveTextContent('not measured yet');
    await fits(canvasElement);
    const why = canvas.getByRole('button', { name: 'Why these caps' });
    await userEvent.click(why);
    await waitFor(() => expect(canvas.getByText('Five parts, as the two wide runs took.')).toBeVisible());
    await userEvent.click(why);
    await waitFor(() => expect(why).toHaveAttribute('aria-expanded', 'false'));
    atRest();
  },
};

/** Approved, in a phone's column. */
export const ApprovedNarrow: Story = { ...Approved, args: { answers: true, width: 360 } };

/** With no gate, a closeout's own field: each amount and its reason, and nothing worked out from a gate. */
export const NoGate: Story = {
  render: (args) => (
    <PartAt {...args} data={{}}>
      {(context) => (
        <Budgets
          context={context}
          value={[
            { step: 'review', usd: 60, why: 'Five parts, as the two wide runs took.' },
            { step: 'land', usd: 8, why: 'One merge.' },
          ]}
        />
      )}
    </PartAt>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await expect(canvasElement).toHaveTextContent('Five parts, as the two wide runs took.');
    await expect(canvasElement).not.toHaveTextContent(/no budget of its own|At most/);
    await fits(canvasElement);
  },
};

/** The same in a phone's column. */
export const NoGateNarrow: Story = { ...NoGate, args: { width: 360 } };
