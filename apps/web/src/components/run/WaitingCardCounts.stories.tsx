import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { AS_OF, RUN } from './approve.fixture';
import { WaitingCard } from './WaitingCard';

/** A waiting run whose step asks more than its approval, as its card on the runs page, at a width. */
function Counted({ width }: { width: number }) {
  return (
    <div style={{ width, maxWidth: '100%' }}>
      <WaitingCard run={{ ...RUN, asking: [{ step: 'land', waits: 1, toDo: 1, toFile: 2 }] }} asOf={AS_OF} />
    </div>
  );
}

const meta: Meta<typeof Counted> = {
  title: 'Run/WaitingCardCounts',
  component: Counted,
  play: async ({ canvas, canvasElement }) => {
    await document.fonts.ready;
    const words = canvasElement.querySelector('[data-now-words]')!;
    await expect(words, 'the counts stay beside Approve').toHaveTextContent('approve land · 1 wait, 1 to do, 2 to file');
    await expect(words.scrollWidth, 'none of it cut').toBeLessThanOrEqual(words.clientWidth);
    await expect(canvas.getByRole('button', { name: 'Approve land' })).toBeVisible();
    const heights = [...canvasElement.querySelectorAll('[data-cut-button] [data-cut-shape]')].map((shape) =>
      Math.round(shape.getBoundingClientRect().height),
    );
    await expect(new Set(heights).size, 'Approve and Open the run are one height').toBe(1);
  },
};
export default meta;

type Story = StoryObj<typeof Counted>;

/** Where the page is wide. */
export const Wide: Story = { args: { width: 760 } };

/** Where the page is a 360 px column. */
export const Narrow: Story = { args: { width: 360 } };
