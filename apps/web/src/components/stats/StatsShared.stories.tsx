import type { Meta, StoryObj } from '@storybook/react-vite';
import { statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { cardsOf, NumberCard, QuotaMeter, StatsRangeControl } from './StatsShared';

/**
 * What the two Stats pages share: the four number cards, the range buttons and a limit's meter, as a factory's page and the page across
 * factories draw them. Nothing moves.
 */
const meta: Meta<{ range: 7 | 14 | 30; label: string }> = {
  title: 'Pages/StatsShared',
  args: { range: 7, label: 'weekly' },
  decorators: [
    (Story) => (
      <div className="@container/page flex flex-col gap-4" style={{ width: 720 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<{ range: 7 | 14 | 30; label: string }>;

/** The four cards over a week, two to a row. */
export const Cards: Story = {
  render: ({ range }) => (
    <div className="grid grid-cols-2 gap-3">
      {cardsOf(statsOverviewWeek, range).map((card) => (
        <NumberCard
          key={card.id}
          label={card.label}
          figure={card.figure}
          line={card.line}
          before={statsOverviewWeek.days.slice(0, 7).map(card.day)}
          now={statsOverviewWeek.days.slice(7).map(card.day)}
        />
      ))}
    </div>
  ),
};

/** A limit's meter and the range buttons. */
export const LimitAndRange: Story = {
  render: ({ range, label }) => (
    <>
      <StatsRangeControl range={range} searchOf={(search) => search} className="w-auto self-start" />
      {statsOverviewWeek.quota.map((row) => (
        <QuotaMeter key={row.window} row={row} label={label} />
      ))}
    </>
  ),
};
