import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { AddOnPage } from './AddOnPage';

/** An add-on's page in the Library, its reads seeded: `inspect`, for `mill`, and `ledger`, for any factory. */
const meta: Meta<typeof AddOnPage> = {
  title: 'Pages/AddOnPage',
  component: AddOnPage,
  args: { name: 'inspect' },
  render: (args) => (
    <Suspense>
      <div style={{ width: 1100 }}>
        <AddOnPage {...args} />
      </div>
    </Suspense>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded()}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddOnPage>;

/** `inspect`: the step it inserts and where, what it adds to the pouring, what it brings, its setting, and the factory that has it. */
export const Inspect: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-on-place="inspect"]')).toHaveTextContent('Before pack, in cast');
    await expect(canvasElement.querySelector('[data-add-on-extends="cast/pour"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-add-on-setting="strict"]')).not.toBeNull();
  },
};

/** `ledger`: nothing inserted, a workflow and an agent brought, for any factory, and no factory has it. */
export const Ledger: Story = {
  args: { name: 'ledger' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-on-place]')).toBeNull();
    await expect(canvasElement.querySelector('[data-add-on-brings="workflows"]')).toHaveTextContent('ledger');
  },
};
