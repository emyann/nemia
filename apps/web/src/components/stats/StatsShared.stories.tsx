import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { onceDrawn, tipOf } from '../../../.storybook/play';
import { statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { cardsOf, NumberCard } from './StatsShared';

const { days } = statsOverviewWeek;
const TIME = cardsOf(statsOverviewWeek, 7).find((card) => card.id === 'time')!;

/** A number card of a page of stats whose figure breaks down: Time per run, over the rows a run's Time opens in the runs list. */
const meta: Meta<typeof NumberCard> = {
  title: 'Pages/StatsNumberCard',
  component: NumberCard,
  args: {
    label: TIME.label,
    figure: TIME.figure,
    line: TIME.line,
    breakdown: TIME.breakdown,
    before: days.slice(0, 7).map(TIME.day),
    now: days.slice(7).map(TIME.day),
  },
};
export default meta;

type Story = StoryObj<typeof NumberCard>;

/** The card in a box `width` wide, with room under it for what its figure opens. */
const inBox = (width: number) =>
  ({
    decorators: [
      (Story) => (
        <div style={{ width, minHeight: 400 }}>
          <Story />
        </div>
      ),
    ],
  }) satisfies Story;

const NAMED = { name: 'Time per run 5h 06m' };

/** That `tip` says where the mean run's time went: the figure, six rows of which the first two add up to it, the wall time last. */
const saysTheTime = async (tip: Element) => {
  await expect(tip).toHaveTextContent('5h 06m');
  await expect([...tip.querySelectorAll('[data-breakdown-row]')].map((row) => row.textContent)).toEqual([
    'Sessions at work4h 05m',
    'Checks running1h 01m',
    'Waiting on you12m',
    'Queued for a slot5m',
    'Waiting on other runs40m',
    'Everything else3m',
  ]);
  await expect(tip.querySelector('[data-breakdown-foot]')).toHaveTextContent('Wall time 6h 06m, a mean over 91 runs.');
};

/** Wide, the breakdown opened by the keyboard. */
export const TimeOpen: Story = {
  ...inBox(640),
  play: async ({ canvasElement, userEvent }) => saysTheTime(await tipOf(userEvent, within(canvasElement).getByRole('button', NAMED))),
};

/**
 * In a 360 px column, the breakdown opened by a resting pointer: it stands whole inside the window. A press on the label first puts React
 * Aria in the pointer's mode, as a person's pointer does.
 */
export const TimeOpenNarrow: Story = {
  ...inBox(360),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByText('Time per run'));
    await userEvent.hover(within(canvasElement).getByRole('button', NAMED));
    const tip = await onceDrawn(canvasElement, () => document.querySelector('[role="tooltip"]'));
    await saysTheTime(tip);
    await expect(tip.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
  },
};

/** The same card with no clock read: its figure opens nothing and takes no focus. */
export const NothingToOpen: Story = {
  ...inBox(360),
  args: { breakdown: null },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryAllByRole('button')).toHaveLength(0);
    await expect(within(canvasElement).getByText('5h 06m')).toBeVisible();
  },
};
