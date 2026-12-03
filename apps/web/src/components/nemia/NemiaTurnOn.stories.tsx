import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { storeQuery } from '@/lib/api/store';
import { NemiaTurnOn } from './NemiaTurnOn';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** The block at the head of Nemia's page while she and every factory are at Manual. */
const meta: Meta<typeof NemiaTurnOn> = { title: 'Pages/NemiaTurnOn', component: NemiaTurnOn, args: {} };
export default meta;

type Story = StoryObj<typeof NemiaTurnOn>;

/** Turn Nemia on, with the line that does the same from the command line. */
export const Off: Story = {
  render: () => (
    <QueryClientProvider client={seeded([[storeQuery.queryKey, yourStore]])}>
      <div style={{ width: 720 }}>
        <NemiaTurnOn />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Turn Nemia on' })).toBeVisible();
    await expect(within(canvasElement).getByText('nemia level semi-auto')).toBeVisible();
  },
};
