import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { factoryNamesQuery } from '@/lib/api/factories';
import { storeQuery } from '@/lib/api/store';
import { NemiaTurnOn } from './NemiaTurnOn';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';

/** The block at the head of Nemia's page while no binding names her. */
const meta: Meta<typeof NemiaTurnOn> = { title: 'Pages/NemiaTurnOn', component: NemiaTurnOn, args: {} };
export default meta;

type Story = StoryObj<typeof NemiaTurnOn>;

/**
 * Turn Nemia on: the factories to choose among, the role, and the line that does the same from the command line. With none chosen the
 * button is off.
 */
export const Off: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 720 }}>
        <Story />
      </div>
    ),
  ],
  render: () => (
    <QueryClientProvider
      client={seeded([
        [storeQuery.queryKey, yourStore],
        [factoryNamesQuery.queryKey, ['mill', 'quay']],
      ])}
    >
      <NemiaTurnOn />
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const turnOn = within(canvasElement).getByRole('button', { name: 'Turn on' });
    await expect(turnOn).toBeVisible();
    await expect(turnOn).toBeDisabled();
    await userEvent.click(within(canvasElement).getByRole('checkbox', { name: 'mill' }));
    await expect(turnOn).toBeEnabled();
    await expect(within(canvasElement).getByText(yourStore.turnOnNemia)).toBeVisible();
  },
};

/** A narrow column (360 px): the choices and the role wrap and nothing scrolls sideways. */
export const Narrow: Story = {
  ...Off,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A wide window: the block keeps its own width. */
export const Wide: Story = {
  ...Off,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-nemia-off]')).not.toBeNull();
  },
};
