import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoryProgramsQuery } from '@/lib/api/factories';
import { ProgramsCard } from './ProgramsCard';
import { saysReading, Unread } from '../../../.storybook/unread';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { programs } from '../../../.storybook/fixtures/settings';

/** A factory's programs, a card of its settings: one line each, its state in one word. */
const meta: Meta<typeof ProgramsCard> = {
  title: 'Factory/ProgramsCard',
  component: ProgramsCard,
  args: { name: FACTORY },
  render: (args) => (
    <QueryClientProvider client={seeded([[factoryProgramsQuery(FACTORY).queryKey, programs(true)]])}>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Running, Waiting and Down: each a word and nothing else. */
export const States: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-program-phase]').length).toBe(3);
    for (const word of ['Running', 'Waiting', 'Down']) await expect(page.getByText(word)).toBeVisible();
  },
};

/** A template that declares none. */
export const None: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[factoryProgramsQuery(FACTORY).queryKey, []]])}>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('No programs')).toBeVisible();
  },
};

/** Its programs still read. */
export const Reading: Story = {
  render: (args) => (
    <Unread>
      <div style={{ width: 480 }}>
        <ProgramsCard {...args} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading programs…'),
};
