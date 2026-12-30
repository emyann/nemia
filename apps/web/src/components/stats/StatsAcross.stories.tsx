import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { idleWeek } from '../../../.storybook/fixtures/idle';
import { acrossHandlers, statsAcrossEmpty, statsAcrossOne, statsAcrossWeek } from '../../../.storybook/fixtures/stats';
import { StatsAcross } from './StatsAcross';

/**
 * The Stats page across factories: four number cards over every factory, a row for each factory against the window before, and the
 * machine's limits and queue, wide and in a narrow column. Nothing moves.
 */
const meta: Meta<typeof StatsAcross> = {
  title: 'Pages/StatsAcross',
  component: StatsAcross,
  tags: ['network'],
  args: { range: 7 },
  parameters: { msw: { handlers: acrossHandlers(statsAcrossWeek) } },
};
export default meta;

type Story = StoryObj<typeof StatsAcross>;

/** A container of `width` pixels, the page's own. */
const at = (width: number) => [
  (Story: () => React.JSX.Element) => (
    <div className="@container/page" style={{ width }}>
      <Story />
    </div>
  ),
];

/** The rows the page drew, by factory. */
const rowsOf = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('[data-stats-factory]')].map((el) => el.getAttribute('data-stats-factory'));

/** In the frame's wide column (1136 pixels, in a 1440 pixel window) the table and the machine stand side by side. */
export const Wide: Story = {
  decorators: at(1136),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(rowsOf(canvasElement)).toEqual(['nemia', 'hiring', 'notes']), { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-stats-machine]')).not.toBeNull();
  },
};

/** At 360 pixels the cards stack, each row stacks its name over two columns of figures, and the machine stands under. */
export const Narrow: Story = { decorators: at(360), play: Wide.play };

/** One factory. */
export const One: Story = {
  decorators: at(1136),
  parameters: { msw: { handlers: acrossHandlers(statsAcrossOne) } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(rowsOf(canvasElement)).toEqual(['nemia']), { timeout: 5000 });
  },
};

/** One factory in a narrow column. */
export const OneNarrow: Story = { ...One, decorators: at(360) };

/** Factories that ran nothing have a row too, after the one that ran: how long they sat idle, and no other figure. */
export const OnlyIdle: Story = {
  decorators: at(1136),
  parameters: { msw: { handlers: acrossHandlers(statsAcrossOne, idleWeek) } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(rowsOf(canvasElement)).toEqual(['nemia', 'hiring', 'notes']), { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-stats-factory="notes"]')).toHaveTextContent('93%');
  },
};

/** The same, narrow. */
export const OnlyIdleNarrow: Story = { ...OnlyIdle, decorators: at(360) };

/** A range with no run says so, and the machine says nothing was measured. */
export const None: Story = {
  decorators: at(1136),
  parameters: { msw: { handlers: acrossHandlers(statsAcrossEmpty) } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.textContent).toContain('No run finished'), { timeout: 5000 });
  },
};

/** A range with no run, narrow. */
export const NoneNarrow: Story = { ...None, decorators: at(360) };
