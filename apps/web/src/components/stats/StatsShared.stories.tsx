import type { Meta, StoryObj } from '@storybook/react-vite';
import { statsOverviewWeek } from '../../../.storybook/fixtures/stats';
import { cardsOf, NumberCard, QuotaMeter, StatsRangeControl } from './StatsShared';

/**
 * What the two Stats pages share: the four number cards, the range buttons and a limit's meter, as a factory's page and the page across
 * factories draw them. Nothing moves.
 */
const meta: Meta = {
  title: 'Pages/StatsShared',
  decorators: [
    (Story) => (
      <div className="@container/page flex flex-col gap-4" style={{ width: 720 }}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj;

/** The four cards over a week, two to a row. */
export const Cards: Story = {
  render: () => (
    <div className="grid grid-cols-2 gap-3">
      {cardsOf(statsOverviewWeek, 7).map((card) => (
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
  render: () => (
    <>
      <StatsRangeControl range={14} searchOf={(search) => search} className="w-auto self-start" />
      <QuotaMeter row={{ harness: 'claude', window: 'seven_day', latest: 24, peak: 99 }} label="weekly" />
    </>
  ),
};
