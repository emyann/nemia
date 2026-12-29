import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { factoriesQuery } from '@/lib/api/factories';
import { FACTORY, factoryView, seeded } from '../../../.storybook/fixtures/proposals';
import { RunsStart } from './RunsStart';

/** The head's Start a run, in a head of each width: the words where it is wide, the play icon alone where it is narrow. */
const meta: Meta<{ width: string }> = {
  title: 'Factory/RunsStart',
  render: ({ width }) => (
    <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(FACTORY)]]])}>
      <div className="@container/head" style={{ width }}>
        <RunsStart name={FACTORY} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const press = within(canvasElement).getByRole('button', { name: 'Start a run' });
    await expect(press).toHaveAttribute('aria-expanded', 'false');
  },
};
export default meta;

type Story = StoryObj<{ width: string }>;

/** A 40rem head: the words. */
export const Wide: Story = { args: { width: '40rem' } };

/** A 20rem head: the icon alone, still named Start a run. */
export const Narrow: Story = { args: { width: '20rem' } };
