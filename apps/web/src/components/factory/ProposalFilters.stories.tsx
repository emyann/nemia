import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { filterCounts, proposalFactsOf } from '@/lib/proposals';
import { ProposalFilters } from './ProposalFilters';
import { FACTORY, LISTED } from '../../../.storybook/fixtures/proposals';

const FACTS = LISTED.map(proposalFactsOf);

/** The filter rail of the factory's Proposals list: five groups, each choice a link with its count, the current one marked. */
const meta: Meta<typeof ProposalFilters> = {
  title: 'Factory/ProposalFilters',
  component: ProposalFilters,
  args: { factory: FACTORY, choice: {}, counts: filterCounts(FACTS, {}) },
  render: (args) => (
    <div style={{ width: 220 }}>
      <ProposalFilters {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof ProposalFilters>;

/** Nothing chosen: every choice links to the address that holds it alone. */
export const NothingChosen: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-filter-group]')).toHaveLength(5);
    await expect(canvasElement.querySelector('[data-filter-choice="applied"]')?.getAttribute('href')).toContain('status=applied');
    await expect(canvasElement.querySelector('[data-filter-current]')).toBeNull();
  },
};

/** Status chosen: the choice is current and links to the address without it; the other groups count what the choice leaves. */
export const StatusChosen: Story = {
  args: { choice: { status: 'applied' }, counts: filterCounts(FACTS, { status: 'applied' }) },
  play: async ({ canvasElement }) => {
    const current = canvasElement.querySelector('[data-filter-current]');
    await expect(current?.getAttribute('data-filter-choice')).toBe('applied');
    await expect(current?.getAttribute('href')).not.toContain('status=');
  },
};
