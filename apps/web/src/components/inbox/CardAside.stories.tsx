import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { cardQuery, chainCardQuery } from '@/lib/api/inbox';
import { runObjectQuery } from '@/lib/api/run';
import { card, neighbour, run } from '../../../.storybook/fixtures/cards';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading } from '../../../.storybook/unread';
import { settled } from '../../../.storybook/play';
import { CardAside } from './CardAside';

/** The runs and chain beside a card's file: each run it started, the runs that sent it back, the cards it runs after and those after it. */
const done = card({
  state: 'succeeded',
  phase: 'done',
  startedAs: ['fix-it-r1'],
  after: ['write-the-brief-q1a1'],
  followedBy: ['ship-it-z9y8', 'gone-card-x1x1'],
  sentBackBy: ['route-it-s1s1'],
});

const meta: Meta<typeof CardAside> = {
  title: 'Pages/Card aside',
  component: CardAside,
  args: { card: done },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [cardQuery(args.card.name).queryKey, args.card],
        [runObjectQuery('fix-it-r1').queryKey, run('fix-it-r1', 'succeeded', 5.02)],
        neighbour('write-the-brief-q1a1', 'Write the brief', { state: 'succeeded', phase: 'done' }),
        neighbour('ship-it-z9y8', 'Ship it'),
        [chainCardQuery('gone-card-x1x1').queryKey, null],
      ])}
    >
      <div style={{ width: 320 }}>
        <CardAside {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Every section: the run with its tag, start time and cost, who sent it back, and the cards before and after, one of them not read. */
export const Everything: Story = {
  play: async ({ canvasElement }) => {
    const aside = within(canvasElement);
    await expect(aside.getByRole('link', { name: 'fix-it-r1' })).toBeVisible();
    await expect(aside.getByRole('link', { name: 'route-it-s1s1' })).toBeVisible();
    await expect(aside.getByRole('link', { name: 'Write the brief' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-card-chain="gone-card-x1x1"]')).toHaveTextContent('not read');
    await settled(canvasElement);
  },
};

/** A card with only a neighbour after it: the sections with nothing to say are left out. */
export const OnlyThen: Story = {
  args: { card: card({ followedBy: ['ship-it-z9y8'] }) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('heading', { name: 'Runs' })).toBeNull();
    await expect(within(canvasElement).getByRole('heading', { name: 'Then' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** Its runs and the cards around it still read: each name is there, and the place of its tag is held. */
export const Reading: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[cardQuery(args.card.name).queryKey, args.card]])}>
      <div style={{ width: 320 }}>
        <CardAside {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async (context) => {
    await saysReading('Reading run…')(context);
    await saysReading('Reading card…')(context);
  },
};
