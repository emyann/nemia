import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { fits } from '../../stories/partAt.tsx';
import { atRest } from '../../stories/play.ts';
import { optionIn } from '../../stories/questions.ts';
import shaped from '../../stories/shaped.json' with { type: 'json' };
import { TriedView } from './TriedView.tsx';

const { view, ...data } = shaped;

/** What the view reads, as it would come over a wire. */
const PLAIN = { state: 'open', data: { run: 'r-1', ...data } } as unknown as ViewPlain;

/** The fields a visitor answers, alone: the rest is `Run/WholeView`'s. */
const ANSWERED: View = {
  root: 'root',
  elements: {
    ...(view as unknown as View).elements,
    root: { type: 'Stack', props: {}, children: ['field:open', 'field:changes', 'field:budgets', 'field:asks'] },
  },
};

const Tried = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }}>
    <TriedView view={ANSWERED} plain={PLAIN} />
  </div>
);

/** A view a visitor answers, drawn from plain data alone: each answer is kept in it and goes nowhere. */
const meta: Meta<typeof Tried> = { title: 'Run/TriedView', component: Tried, args: { width: 960 } };
export default meta;

type Story = StoryObj<typeof Tried>;

/** A question answered, a cap typed, a change unticked and a thing ticked, then unticked: each is seen where it was given. */
export const Answer: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(optionIn(canvasElement, 'split'));
    await expect(optionIn(canvasElement, 'split')).toHaveAttribute('data-selected', 'true');
    const cap = canvas.getByRole('textbox', { name: 'The budget of land, in dollars' });
    await userEvent.clear(cap);
    await userEvent.type(cap, '20');
    await expect(canvasElement.querySelector('[data-budget="land"] [data-above-words]')).not.toBeNull();
    const change = canvas.getByRole('checkbox', { name: /Review opens the pictures/ });
    await userEvent.click(change);
    await expect(change).not.toBeChecked();
    const [open, done] = ['Require the review on the main branch', 'Renew the token the pictures are read with'].map((words) =>
      canvas.getByRole('checkbox', { name: `Done: ${words}` }),
    );
    await userEvent.click(open);
    await expect(open).toBeChecked();
    await userEvent.click(done);
    await expect(done).not.toBeChecked();
    await fits(canvasElement);
    atRest();
  },
};

/** In a phone's column. */
export const AnswerNarrow: Story = { ...Answer, args: { width: 360 } };
