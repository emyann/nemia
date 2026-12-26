import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { AS_OF, OUT_OF_ROUNDS } from './approve.fixture';
import { WaitingCard } from './WaitingCard';

/** A run whose loop is out of rounds, as its card on the runs page, at a width: Fix it does not say what stopped it, so the line does. */
function Stopped({ width }: { width: number }) {
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <WaitingCard run={OUT_OF_ROUNDS} asOf={AS_OF} />
    </div>
  );
}

const meta: Meta<typeof Stopped> = {
  title: 'Run/WaitingCardStop',
  component: Stopped,
  play: async ({ canvas, canvasElement }) => {
    await document.fonts.ready;
    await expect(canvasElement.querySelector('[data-now-words]'), 'why it waits stays on the card').toHaveTextContent('out of rounds');
    await expect(canvas.getByRole('button', { name: 'Fix it review' })).toBeVisible();
    await expect(canvasElement.scrollWidth <= canvasElement.clientWidth, 'nothing scrolls sideways').toBe(true);
  },
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Where the page is narrow. */
export const Narrow: Story = { args: { width: 360 } };

/** Where the page is wide. */
export const Wide: Story = { args: { width: 760 } };
