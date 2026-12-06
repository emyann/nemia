import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { nemiaQuery } from '@/lib/api/nemia';
import { NemiaFactoryBinding } from './NemiaFactoryBinding';
import { nemiaStatus } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** Nemia in one factory, a section of its settings: the bindings that name her there. */
const meta: Meta<typeof NemiaFactoryBinding> = {
  title: 'Factory/NemiaFactoryBinding',
  component: NemiaFactoryBinding,
  args: { name: 'mill' },
};
export default meta;

type Story = StoryObj<typeof NemiaFactoryBinding>;

/** A factory with a binding that names her: the binding, its role and what the role lets her do. */
export const Bound: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[nemiaQuery.queryKey, nemiaStatus('admin')]])}>
      <div style={{ width: 720 }}>
        <NemiaFactoryBinding {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('Admin')).toBeVisible();
  },
};

/** A factory no binding names her in: she leaves it alone, and the section says so. */
export const Unbound: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[nemiaQuery.queryKey, nemiaStatus(null)]])}>
      <div style={{ width: 720 }}>
        <NemiaFactoryBinding {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/leaves this factory alone/)).toBeVisible();
  },
};
