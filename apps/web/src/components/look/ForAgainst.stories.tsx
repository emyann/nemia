import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { FenceCount, FigureMove } from './ForAgainst';

/**
 * For and against, outside a diff: a fence's rules counted, allowed and denied, each with its glyph, and a measure's move tinted by
 * what it means for a person, never by its direction. Nothing moves. One story a width.
 */
const meta: Meta<typeof FenceCount> = {
  title: 'Look/ForAgainst',
  component: FenceCount,
};
export default meta;

type Story = StoryObj<typeof Sheet>;

/** The moves of a Stats board, one a row: its figure, the way that is good for it, the way it moved, and the move in words. */
const MOVES = [
  { figure: 'Cost', good: 'down', moved: 'up', words: '+18%' },
  { figure: 'Failed checks', good: 'down', moved: 'down', words: 'down from 9' },
  { figure: 'Pass rate', good: 'up', moved: 'up', words: 'up from 0.42' },
  { figure: 'Pass rate', good: 'up', moved: 'down', words: 'down from 0.81' },
  { figure: 'Runs', good: 'neither', moved: 'up', words: '+40' },
] as const;

/** Every state at a column's width: three fence counts (both sides, nothing allowed, nothing denied), then a move judged each way. */
function Sheet({ width }: { width: number }) {
  return (
    <div style={{ width, padding: 16 }} className="grid gap-4 text-on-surface">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span data-case="both" className="inline-flex items-center gap-2">
          Tools <FenceCount allowed={5} denied={58} />
        </span>
        <span data-case="none-allowed" className="inline-flex items-center gap-2">
          Tools <FenceCount allowed={0} denied={12} />
        </span>
        <span data-case="none-denied" className="inline-flex items-center gap-2">
          Tools <FenceCount allowed={3} denied={0} />
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2">
        {MOVES.map(({ figure, good, moved, words }) => (
          <div key={`${figure}-${moved}`} data-case={`${figure}-${moved}`} className="col-span-full grid grid-cols-subgrid">
            <span className="min-w-0 truncate">{figure}</span>
            <FigureMove moved={moved} good={good}>
              {words}
            </FigureMove>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Which judgement each move of the sheet is drawn with, in order. */
const judgedIn = (canvas: HTMLElement) => [...canvas.querySelectorAll('[data-judged]')].map((move) => move.getAttribute('data-judged'));

/** A wide column: the counts on one line, the moves in a table of their figures. */
export const Wide: Story = {
  args: { width: 720 },
  render: (args) => <Sheet {...args} />,
  play: async ({ canvasElement }) => {
    await expect(judgedIn(canvasElement)).toEqual(['against', 'for', 'for', 'against', 'neither']);
    await expect(canvasElement.querySelector('[data-case="both"] [data-fence-count]')?.textContent).toContain('5 allowed');
    await expect(canvasElement.querySelector('[data-case="both"] [data-fence-count]')?.textContent).toContain('58 denied');
  },
};

/** A narrow column: the counts wrap under each other, and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { width: 360 },
  render: (args) => <Sheet {...args} />,
  play: async ({ canvasElement }) => {
    const sheet = canvasElement.firstElementChild;
    await expect(sheet?.scrollWidth ?? 0).toBeLessThanOrEqual((sheet?.clientWidth ?? 0) + 1);
    await expect(judgedIn(canvasElement)).toEqual(['against', 'for', 'for', 'against', 'neither']);
  },
};
