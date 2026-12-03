import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { levelQuery, type NemiaLevel } from '@/lib/api/nemia';
import { NemiaFactoryLevel } from './NemiaFactoryLevel';
import { nemiaLevel } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';

/**
 * Nemia's level in one factory, a section of its settings page, her read seeded: a factory at Manual with a raise to offer, one raised,
 * one at Auto by default, the default factory's read-only row, and the read still out.
 */
const meta: Meta<typeof NemiaFactoryLevel> = { title: 'Factory/NemiaFactoryLevel', component: NemiaFactoryLevel, args: { name: 'quay' } };
export default meta;

type Story = StoryObj<typeof NemiaFactoryLevel>;

/** The section for `name` over her level read as `level`, a column as wide as the settings page. */
const of = (name: string, level: NemiaLevel = nemiaLevel('semi-auto')) => ({
  render: () => (
    <QueryClientProvider client={seeded([[levelQuery.queryKey, level]])}>
      <div style={{ width: 720 }}>
        <NemiaFactoryLevel name={name} />
      </div>
    </QueryClientProvider>
  ),
});

/** At Manual by default: a raise to each level over it for a stretch, and the default's pick. */
export const AtManual: Story = {
  ...of('quay'),
  play: async ({ canvasElement }) => {
    const section = within(canvasElement);
    await expect(section.getByRole('button', { name: 'Raise to Semi-auto' })).toBeVisible();
    await userEvent.click(section.getByRole('button', { name: /level by default/ }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Auto' })).toBeVisible());
    await userEvent.keyboard('{Escape}');
  },
};

/** Raised for a stretch: only its end is offered. */
export const Raised: Story = {
  ...of('mill'),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'End the raise' })).toBeVisible();
    await expect(within(canvasElement).queryByRole('button', { name: /^Raise to/ })).toBeNull();
  },
};

/** At Auto by default: nothing to raise to. */
export const AutoByDefault: Story = {
  ...of('quay', {
    ...nemiaLevel('semi-auto'),
    factories: [{ factory: 'quay', level: 'auto', default: 'auto', own: 'auto', raise: null }],
  }),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: /^Raise to/ })).toBeNull();
  },
};

/** The default factory: its level is the store's, read-only, with the way to her page. */
export const TheDefaultFactory: Story = {
  ...of('default'),
  play: async ({ canvasElement }) => {
    const section = within(canvasElement);
    await expect(section.getAllByRole('link', { name: 'her page' })[0]).toHaveAttribute('href', '/nemia');
    await expect(section.queryByRole('button', { name: /level by default/ })).toBeNull();
  },
};

/** The level still read. */
export const Reading: Story = {
  render: () => (
    <Unread>
      <div style={{ width: 720 }}>
        <NemiaFactoryLevel name="quay" />
      </div>
    </Unread>
  ),
  play: saysReading('Reading her level…'),
};
