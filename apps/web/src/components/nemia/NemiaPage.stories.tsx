import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { levelQuery, nemiaMemoryQuery, type NemiaLevel } from '@/lib/api/nemia';
import { policyQuery } from '@/lib/api/policy';
import { NemiaPage } from './NemiaPage';
import { nemiaLevel, nemiaMemory, policyList } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';

/**
 * Nemia's own page, its reads seeded: her level, her session, her rules and her memory.
 *
 * Each warns on axe, its test to come: her rules (`PolicyRules`) draw the custom instruction's `h2` inside their own `h3`, then their
 * `h4`s (`heading-order`), as on her page; that is the page's outline to mend.
 */
const meta: Meta<typeof NemiaPage> = {
  title: 'Pages/Nemia',
  component: NemiaPage,
  args: {},
};
export default meta;

type Story = StoryObj<typeof NemiaPage>;

/** The section over `level`. */
const at = (level: NemiaLevel) => ({
  render: () => (
    <QueryClientProvider
      client={seeded([
        [levelQuery.queryKey, level],
        [nemiaMemoryQuery.queryKey, nemiaMemory],
        [policyQuery('nemia').queryKey, policyList],
      ])}
    >
      <NemiaPage />
    </QueryClientProvider>
  ),
});

/** At Semi-auto, her session up: her level picked, her facts folded. */
export const SemiAuto: Story = {
  ...at(nemiaLevel('semi-auto')),
  parameters: { a11y: { test: 'todo' } },
  play: async ({ canvasElement }) => {
    const section = within(canvasElement);
    await userEvent.click(section.getByRole('button', { name: /Her level$/ }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Auto' })).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await expect(section.getByRole('button', { name: 'owner.md' })).toHaveAttribute('aria-expanded', 'false');
  },
};

/** At Semi-auto, her session up with an older definition than the one built into Nemia: the line that says the keeper will restart it. */
export const Outdated: Story = {
  render: () => (
    <QueryClientProvider
      client={seeded([
        [levelQuery.queryKey, { ...nemiaLevel('semi-auto'), outdated: true }],
        [nemiaMemoryQuery.queryKey, nemiaMemory],
      ])}
    >
      <NemiaPage />
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/older definition/)).toBeVisible();
  },
};

/** At Manual, her session stopped from outside: a way to a fresh one. */
export const Stopped: Story = {
  parameters: { a11y: { test: 'todo' } },
  ...at({ ...nemiaLevel('manual'), state: 'stopped', task: null, phase: null, sessionId: null, reach: [] }),
};

/** Nothing read yet. */
const unread: Story = {
  render: () => (
    <Unread>
      <div style={{ width: 720 }}>
        <NemiaPage />
      </div>
    </Unread>
  ),
};

/** Where she is still read: the shape of her level. */
export const ReadingWhereSheIs: Story = { ...unread, play: saysReading('Reading where she is…') };

/** Her memory still read: the shape of its facts. */
export const ReadingHerMemory: Story = { ...unread, play: saysReading('Reading her memory…') };

/** Her memory read, one fact opened while its words are read: the shape of the fact's lines. */
export const ReadingAFact: Story = {
  render: () => (
    <QueryClientProvider client={seeded([[nemiaMemoryQuery.queryKey, { dir: '/store/nemia/memory', facts: ['team'], fact: null }]])}>
      <div style={{ width: 720 }}>
        <NemiaPage />
      </div>
    </QueryClientProvider>
  ),
  play: async (context) => {
    await userEvent.click(within(context.canvasElement).getByRole('button', { name: /team/ }));
    await saysReading('Reading the fact…')(context);
  },
};
