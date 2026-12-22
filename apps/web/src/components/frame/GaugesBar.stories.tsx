import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';
import { wallQuery } from '@/lib/api/wall';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { BARE } from '../../../.storybook/fixtures/wall';
import { GaugesBar } from './GaugesBar';
import { saysReading, Unread } from '../../../.storybook/unread';

/**
 * This machine's gauges: here while what is at work, the wall and the version are read,
 * each the shape of its sentence, and with the wall read.
 */
const meta: Meta<typeof GaugesBar> = {
  title: 'Frame/GaugesBar',
  component: GaugesBar,
  args: { feed: 'open' },
  render: (args) => (
    <Unread>
      <div style={{ width: 420 }}>
        <GaugesBar {...args} />
      </div>
    </Unread>
  ),
};
export default meta;

/** What is at work still read. */
export const ReadingTheRuns: StoryObj<typeof meta> = {
  play: saysReading('Reading the runs…'),
};

/** The version still read. */
export const ReadingTheVersion: StoryObj<typeof meta> = {
  play: saysReading('Reading the version…'),
};

/** The wall still read. */
export const ReadingTheWall: StoryObj<typeof meta> = {
  play: saysReading('Reading the wall…'),
};

/** The wall read: its word, what it means, and the way to its row on Setup. */
export const Bare: StoryObj<typeof meta> = {
  render: (args) => (
    <QueryClientProvider client={seeded([[wallQuery.queryKey, BARE]])}>
      <div style={{ width: 420 }}>
        <GaugesBar {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-wall-sentence]')).toHaveTextContent(/^Bare\./);
    await expect(within(canvasElement).getByRole('link', { name: 'See Setup' })).toHaveAttribute('href', '/setup#wall');
  },
};
