import { Suspense, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { BENCH_FACTORY, FORGE_FACTORY, MILL_FACTORY, packagesSeeded } from '../../../.storybook/fixtures/addOns';
import { column, noSideways } from '../../../.storybook/appliedTab';
import { AddOnPage } from './AddOnPage';

/**
 * An add-on's page while a change filed to a factory is still being applied: its row waits, with the wait's glyph, in place of its press
 * and its version, and the other factories keep theirs. Nothing moves but the glyph.
 */
const meta: Meta<ComponentProps<typeof AddOnPage> & { width: number }> = {
  title: 'Pages/AddOnApplying',
  component: AddOnPage,
  args: { name: 'inspect', width: 1100 },
  render: ({ width, ...args }) => <Suspense>{column(width, <AddOnPage {...args} />)}</Suspense>,
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded(undefined, [{ ...MILL_FACTORY, apply: 'applying' }, FORGE_FACTORY, BENCH_FACTORY])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The add-on filed to one factory: its row says so and offers nothing, and the others offer what they did. */
export const Applying: Story = {
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector(`[data-add-on-factory="${MILL_FACTORY.name}"]`);
    await expect(row?.querySelector('[data-applying]')).toHaveTextContent('Applying…');
    await expect(row?.querySelector('[data-pending]')).not.toBeNull();
    await expect(row?.querySelector('button')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-add-on-factory] button')).toHaveLength(2);
  },
};

/** The same, in a narrow column. */
export const ApplyingNarrow: Story = {
  ...Applying,
  args: { name: 'inspect', width: 360 },
  play: async (context) => {
    await Applying.play?.(context);
    await noSideways();
  },
};
