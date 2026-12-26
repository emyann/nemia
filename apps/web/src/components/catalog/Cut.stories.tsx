import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { page } from 'vitest/browser';
import { Count, First } from './Counted';

const LONG =
  'The first night removes months of records at once and holds the disk while it does, so it is cut into batches of a hundred runs, each a pass of its own, and a run started that night still gets its turn.';

/** What a part cuts and the control under it, seen in the two parts that show some of a list: a count of none, one and many, and the first few. */
const Listed = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }} className="@container/view space-y-6">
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
      onAll={() => undefined}
    />
    <First title="Every item, one long" items={[LONG]} most={3} onAll={() => undefined} />
    <First title="Cut, with no way to the rest" items={[LONG, 'b']} most={1} />
    <First title="Whole" items={['one', 'two']} most={3} />
    <First title="Objects" items={[{ step: 'review', usd: 7 }, 3]} most={3} />
  </div>
);

/** What is drawn of the counts and the lists, and that `ways` lists say how to read the rest. */
const drawn = (ways: number) =>
  (async ({ canvasElement, canvas }) => {
    await expect([...canvasElement.querySelectorAll('[data-count]')].map((one) => one.textContent)).toEqual([
      '0 tests',
      '1 file',
      '25 checks a person reads by eye',
    ]);
    await expect([...canvasElement.querySelectorAll('[data-first]')].map((one) => one.querySelectorAll('li').length)).toEqual([
      3, 1, 1, 2, 2,
    ]);
    await expect(canvas.getAllByRole('button').length, 'only what is cut and has a whole to open has a press').toBe(ways);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  }) satisfies StoryObj<typeof Listed>['play'];

const meta: Meta<typeof Listed> = { title: 'Run/Cut', component: Listed };
export default meta;

/** With room: every item shown is whole, so only the list that leaves some out has a press. */
export const Wide: StoryObj<typeof Listed> = { args: { width: 900 }, play: drawn(1) };

/** In a phone's window: the counts wrap, and a long item is cut, so its list has a press too. */
export const Narrow: StoryObj<typeof Listed> = {
  args: { width: 360 },
  play: drawn(2),
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
};
