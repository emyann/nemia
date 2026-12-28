import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { atRest } from '../../stories/play.ts';
import { ASKS } from '../../stories/asked.ts';
import { LENT_REFUSING, TICK_REFUSED } from '../../stories/lent.tsx';
import { Asks } from './Asks.tsx';
import { fits, PartAt, type PartArgs } from '../../stories/partAt.tsx';

/** What a step asks around its gate: the work it waits for, and the things to do, ticked while the gate is the viewer's. */
const meta: Meta<PartArgs> = {
  title: 'Run/Asks',
  args: { answers: false, width: 720, onWrite: fn() },
  render: (args) => (
    <PartAt {...args} data={{ asks: Object.values(ASKS) }}>
      {(context) => <Asks context={context} />}
    </PartAt>
  ),
};
export default meta;

type Story = StoryObj<PartArgs>;

/** Read only: where each run or card waited for is, the command that lets one go, and no tick. */
export const Read: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('checkbox')).toBeNull();
    await expect(canvas.getByRole('link', { name: String(ASKS.open.on?.title) })).toHaveAttribute('href', '/runs/quick-7c2f');
    await expect(canvas.getByRole('link', { name: String(ASKS.notStarted.on?.title) })).toHaveAttribute('href', '/inbox/say-what-is-kept');
    const said = (name: string) => canvasElement.querySelector(`[data-ask="${name}"] [data-ask-command]`);
    await expect(said('place'), 'a run at work asks nothing').toBeNull();
    await expect(said('docs')).toHaveTextContent(String(ASKS.notStarted.command));
    await expect(said('keys')).toHaveTextContent(String(ASKS.never.command));
    await fits(canvasElement);
  },
};

/** Read only, in a phone's column: a long command wraps whole. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };

/** Answered: a thing to do is ticked, and the tick is seen. */
export const Answer: Story = {
  args: { answers: true },
  play: async ({ canvas, userEvent }) => {
    const tick = canvas.getByRole('checkbox', { name: `Done: ${ASKS.toDo.words}` });
    await expect(tick).not.toBeChecked();
    await userEvent.click(tick);
    await expect(tick).toBeChecked();
    atRest();
  },
};

/** Answered in a phone's column. */
export const AnswerNarrow: Story = { args: { answers: true, width: 360 }, play: async ({ canvasElement }) => fits(canvasElement) };

/** A tick that is refused falls back, and says why. */
export const Refused: Story = {
  args: { answers: true, width: 560 },
  render: (args) => (
    <PartAt {...args} data={{ asks: [ASKS.toDo] }} lends={LENT_REFUSING}>
      {(context) => <Asks context={context} />}
    </PartAt>
  ),
  play: async ({ canvas, userEvent }) => {
    const tick = canvas.getByRole('checkbox');
    await userEvent.click(tick);
    await expect(tick).not.toBeChecked();
    await expect(canvas.getByText(TICK_REFUSED)).toBeVisible();
    atRest();
  },
};
