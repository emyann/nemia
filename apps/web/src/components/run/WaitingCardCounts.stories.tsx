import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { waitingStepSeen } from '../../../.storybook/play';
import { AS_OF, RUN } from './approve.fixture';
import { WaitingCard } from './WaitingCard';

/** A waiting run whose step asks more than its approval, as its card on the runs page, at a width. */
function Counted({ width }: { width: number }) {
  return (
    <div data-column style={{ width, maxWidth: '100%' }}>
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

/** Answers once the browser has drawn two frames: what a change of room moves has moved. */
const drawn = async () => {
  for (let i = 0; i < 2; i += 1) await new Promise((next) => requestAnimationFrame(next));
};

/**
 * Where the page is a 360 px column: the graph starts at the step that waits on the person, and stays where they scrolled it as its room
 * changes.
 */
export const Narrow: Story = {
  args: { width: 360 },
  play: async (context) => {
    await meta.play?.(context);
    await waitingStepSeen(context.canvasElement, 'land');
    const rail = context.canvasElement.querySelector<HTMLElement>('[data-scrolls]')!;
    const [start, column] = [rail.scrollLeft, rail.closest<HTMLElement>('[data-column]')!];
    rail.scrollLeft = 0;
    await drawn();
    column.style.width = '340px';
    await drawn();
    await expect(rail.scrollLeft, 'it stays where the person scrolled it').toBe(0);
    column.style.width = '360px';
    rail.scrollLeft = start;
    await drawn();
  },
};
