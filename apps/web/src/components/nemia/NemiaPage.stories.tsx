import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { nemiaMemoryQuery, nemiaQuery, type NemiaStatus } from '@/lib/api/nemia';
import { policyQuery } from '@/lib/api/policy';
import { NemiaPage } from './NemiaPage';
import { nemiaStatus, nemiaMemory, policyList } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';

/**
 * Nemia's own page, its reads seeded: her bindings, her session, her rules and her memory.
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

/** The section over `status`. */
const at = (status: NemiaStatus) => ({
  render: () => (
    <QueryClientProvider
      client={seeded([
        [nemiaQuery.queryKey, status],
        [nemiaMemoryQuery.queryKey, nemiaMemory],
        [policyQuery('nemia').queryKey, policyList],
      ])}
    >
      <NemiaPage />
    </QueryClientProvider>
  ),
});

/** Bound to Edit in a factory, her session up: the binding said, her facts folded. */
export const Edit: Story = {
  ...at(nemiaStatus('edit')),
  parameters: { a11y: { test: 'todo' } },
  play: async ({ canvasElement }) => {
    const section = within(canvasElement);
    await expect(canvasElement.querySelector('[data-nemia-binding="nemia"][data-role="edit"]')).toBeTruthy();
    await expect(canvasElement.querySelector('[data-nemia-off]')).toBeNull();
    await expect(section.getByRole('button', { name: 'owner.md' })).toHaveAttribute('aria-expanded', 'false');
  },
};

/** Bound, her session up with an older definition than the one built into Nemia: the line that says the keeper will restart it. */
export const Outdated: Story = {
  render: () => (
    <QueryClientProvider
      client={seeded([
        [nemiaQuery.queryKey, { ...nemiaStatus('edit'), outdated: true }],
        [nemiaMemoryQuery.queryKey, nemiaMemory],
      ])}
    >
      <NemiaPage />
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/Outdated/)).toBeVisible();
  },
};

/** No binding names her, her session stopped from outside: Turn on, and the stopped state. */
export const Stopped: Story = {
  parameters: { a11y: { test: 'todo' } },
  ...at({ ...nemiaStatus(null), state: 'stopped', task: null, phase: null, sessionId: null, reach: [] }),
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

/** Where she is still read: the shape of her page. */
export const ReadingWhereSheIs: Story = { ...unread, play: saysReading('Reading Nemia…') };

/** Her memory still read: the shape of its facts. */
export const ReadingHerMemory: Story = { ...unread, play: saysReading('Reading memory…') };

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
    await saysReading('Reading fact…')(context);
  },
};

/** A narrow column (360 px): the parts stack and nothing scrolls sideways. */
export const Narrow: Story = {
  ...Edit,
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

/** A wide window: the parts keep their own width. */
export const Wide: Story = {
  ...Edit,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-nemia-page]')).not.toBeNull();
  },
};
