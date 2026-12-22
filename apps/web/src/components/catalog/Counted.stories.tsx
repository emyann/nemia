import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { Count, First } from './Counted';

const LONG =
  'The first night removes months of records at once and holds the disk while it does, so it is cut into batches of a hundred runs, each a pass of its own, and a run started that night still gets its turn.';

/** The two parts that show some of a list, in a column `width` wide: a count of none, one and many, and the first few, cut or whole. */
const Counted = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }} className="space-y-6">
    <ul className="flex flex-wrap gap-x-5 gap-y-1">
      <li>
        <Count items={[]} one="test" many="tests" />
      </li>
      <li>
        <Count items={['a']} one="file" many="files" />
      </li>
      <li>
        <Count items={Array.from({ length: 25 }, (_, i) => i)} one="check" many="checks a person reads by eye" />
      </li>
    </ul>
    <First
      title="Cut, with a way to the rest"
      items={['A short one.', LONG, '**Bold**, and `code`.', 'd']}
      most={3}
      clamped
      onAll={() => undefined}
    />
    <First title="Cut, with no way to the rest" items={[LONG, 'b']} most={1} />
    <First title="Whole" items={['one', 'two']} most={3} />
    <First title="Objects" items={[{ step: 'review', usd: 7 }, 3]} most={3} />
  </div>
);

const meta: Meta<typeof Counted> = {
  title: 'Run/Counted',
  component: Counted,
  play: async ({ canvasElement, canvas }) => {
    await expect([...canvasElement.querySelectorAll('[data-count]')].map((one) => one.textContent)).toEqual([
      '0 tests',
      '1 file',
      '25 checks a person reads by eye',
    ]);
    await expect([...canvasElement.querySelectorAll('[data-first]')].map((one) => one.querySelectorAll('li').length)).toEqual([3, 1, 2, 2]);
    await expect(canvas.getAllByRole('button').length, 'only a cut list with a way to the rest has a press').toBe(1);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
export default meta;

/** With room. */
export const Wide: StoryObj<typeof Counted> = { args: { width: 672 } };

/** In a phone's window: the counts wrap, and a long item with them. */
export const Narrow: StoryObj<typeof Counted> = {
  args: { width: 360 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
};
