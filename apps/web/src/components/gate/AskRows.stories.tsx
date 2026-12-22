import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ASKS } from '../../../.storybook/fixtures/gate';
import { DoRow, WaitRow } from './AskRows';

/** One ask at a gate, at a width: a wait's line, or a thing to do, read only. */
function Row({ ask, width }: { ask: keyof typeof ASKS; width: number }) {
  return (
    <div className="@container/gate" style={{ width, maxWidth: '100%' }}>
      {ASKS[ask].kind === 'wait' ? <WaitRow ask={ASKS[ask]} place="gate" /> : <DoRow ask={ASKS[ask]} />}
    </div>
  );
}

/** What a step asks around its gate, a story a way it stands. */
const meta: Meta<typeof Row> = { title: 'Run/AskRows', component: Row, args: { width: 680 } };
export default meta;

type Story = StoryObj<typeof Row>;

/** A wait on work going on: where that is now, and that there is nothing to do. */
export const WaitOpen: Story = {
  args: { ask: 'open' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link')).toHaveAttribute('href', '/runs/quick-7c2f');
    await expect(canvasElement.querySelector('[data-ask-command]')).toBeNull();
  },
};

/** A wait on work that asks the person itself. */
export const WaitYours: Story = { args: { ask: 'yours' } };

/** A wait on a card no run was started from: a link to the card, and the command that starts it. */
export const WaitNotStarted: Story = {
  args: { ask: 'notStarted' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link')).toHaveAttribute('href', '/inbox/say-what-is-kept');
    await expect(canvasElement.querySelector('[data-ask-command]')).toHaveTextContent(String(ASKS.notStarted.command));
  },
};

/** A wait already met, with when. */
export const WaitMet: Story = { args: { ask: 'met' } };

/** A wait that is never met without the person, with the command that lets it go. */
export const WaitNever: Story = {
  args: { ask: 'never' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-ask-command]')).toHaveTextContent(String(ASKS.never.command));
  },
};

/** The same in a 360 px column: the command wraps whole, and nothing scrolls sideways. */
export const WaitNeverNarrow: Story = {
  args: { ask: 'never', width: 328 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A thing to do, read only: it says it is not done, and offers no tick. */
export const ToDoOpen: Story = {
  args: { ask: 'toDo' },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('checkbox')).toBeNull();
  },
};

/** A thing done, with who did it and when. */
export const ToDoDone: Story = { args: { ask: 'done' } };
