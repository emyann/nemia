import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { proposalQuery } from '@/lib/api/proposals';
import { ProposalCard } from './ProposalCard';
import { FACTORY, homeChanged, homeNow, seeded } from '../../../.storybook/fixtures/proposals';

/** The proposal `name` that changes the factory's home, `width` wide in a page column. */
const drawn = (name: string, width: number | string) => {
  const p = homeChanged(name);
  return (
    <QueryClientProvider client={seeded([[proposalQuery(FACTORY, name).queryKey, p], ...homeNow])}>
      <div className="@container/page" data-column style={{ width }}>
        <ProposalCard factory={FACTORY} name={name} />
      </div>
    </QueryClientProvider>
  );
};

/** A proposal that changes the factory's home, as its page draws it. Nothing moves but what moves on any proposal's page. */
const meta: Meta<typeof ProposalCard> = {
  title: 'Factory/ProposalCardHome',
  component: ProposalCard,
  args: { factory: FACTORY, name: 'nemia-h0m3s' },
};
export default meta;

type Story = StoryObj<typeof ProposalCard>;

/** A skill made in the home, one removed, and a home's file nobody owns removed: its whole text is shown, with what goes with it. */
export const HomeChanged: Story = {
  render: (args) => drawn(args.name, '100%'),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('Bash(rm *)');
    await expect(canvasElement.textContent).not.toContain('# Here');
    await expect(canvasElement.querySelectorAll('[data-proposal-warnings]').length).toBeGreaterThan(0);
  },
};

/** The same in a narrow column: it stacks, and every line wraps. */
export const HomeChangedNarrow: Story = {
  render: (args) => drawn(args.name, 360),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.textContent).toContain('Bash(rm *)');
    const column = canvasElement.querySelector('[data-column]');
    await expect(column?.scrollWidth).toBe(column?.clientWidth);
    const said = [...canvasElement.querySelectorAll('[data-proposal-folds] [data-proposal-warnings]')];
    await expect(said).toHaveLength(2);
    for (const list of said) await expect(list).toBeVisible();
  },
};
