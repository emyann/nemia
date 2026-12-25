import { Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { agentsQuery, factoryAgentsQuery } from '@/lib/api/agents';
import { skillsQuery } from '@/lib/api/skills';
import { libraryAddsQuery, type FactoryAdd } from '@/lib/api/storeLibrary';
import { AgentsPage, FactoryAgentsPage } from './AgentsPage';
import { millAdds, millAgents, runner, scribe, skillPlaces } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { scales } from '../../../.storybook/scales';

/** The Agents page, its reads seeded: your agents, your store's folders and the skills by place; its filter as the address keeps it. */
const meta: Meta<typeof AgentsPage> = {
  title: 'Pages/Agents',
  component: AgentsPage,
  args: { query: '', onQuery: fn() },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [agentsQuery.queryKey, [scribe]],
        [skillsQuery.queryKey, skillPlaces],
      ])}
    >
      <Suspense>
        <AgentsPage {...args} />
      </Suspense>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof AgentsPage>;

/** One agent of yours, New agent and New skill each a link to its page. */
export const OneAgent: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('link', { name: 'New agent' })).toHaveAttribute('href', '/agents/new');
    await expect(page.getByRole('link', { name: 'New skill' })).toHaveAttribute('href', '/agents/skills/new');
  },
};

/**
 * The card's name link, stretched over the card, holds the keyboard focus and the card draws the kit's ring, alone; a factory's tag
 * inside it rings itself and the card draws none.
 */
export const CardFocused: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [agentsQuery.queryKey, [{ ...scribe, factories: ['mill'] }]],
        [skillsQuery.queryKey, skillPlaces],
      ])}
    >
      <Suspense>
        <AgentsPage {...args} />
      </Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const card = await within(canvasElement).findByRole('region', { name: 'Agent scribe' });
    const name = card.querySelector<HTMLElement>('[data-card-link]')!;
    for (let i = 0; i < 40 && document.activeElement !== name; i += 1) await userEvent.tab();
    await expect(getComputedStyle(card).outlineStyle).toBe('solid');
    await expect(getComputedStyle(name).outlineStyle).toBe('none');
    await userEvent.tab();
    await expect(card.contains(document.activeElement)).toBe(true);
    await expect(getComputedStyle(card).outlineStyle).toBe('none');
  },
};

/** Two agents of unlike effort side by side: each effort's level stands before its word, so the two compare at a glance. */
export const EffortsCompared: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [
          agentsQuery.queryKey,
          [
            { ...scribe, keys: { ...scribe.keys, effort: 'low' } },
            { ...runner, keys: { ...runner.keys, effort: 'xhigh' } },
          ],
        ],
        [skillsQuery.queryKey, skillPlaces],
        ...scales,
      ])}
    >
      <Suspense>
        <AgentsPage {...args} />
      </Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Agent scribe' });
    const levels = [...canvasElement.querySelectorAll('[data-ranked]')].map((one) => [
      one.textContent,
      one.querySelector('[data-level]')?.getAttribute('aria-label'),
    ]);
    await expect(levels).toEqual([
      ['low', '1 of 5'],
      ['xhigh', '4 of 5'],
    ]);
  },
};

/**
 * Filtered as a person types: the filter is sent to the address, and only what it keeps is drawn, a list it keeps nothing of not at
 * all.
 */
export const Filtered: Story = {
  args: { query: 'grill' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('searchbox', { name: 'Filter' })).toHaveValue('grill');
    await expect(canvasElement.querySelector('[data-skill-row="grill-me"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-skill-row="write-a-note"]')).toBeNull();
    await expect(page.queryByRole('region', { name: 'Yours' })).toBeNull();
    await userEvent.clear(page.getByRole('searchbox', { name: 'Filter' }));
    await userEvent.type(page.getByRole('searchbox', { name: 'Filter' }), 'NOTE');
    await expect(args.onQuery).toHaveBeenLastCalledWith('NOTE');
    await expect(page.getByRole('region', { name: 'Yours' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-skill-row="write-a-note"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-skill-row="grill-me"]')).toBeNull();
  },
};

/** A filter that keeps nothing: the page says so, under the filter, and draws neither list. */
export const NothingMatches: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('button', { name: 'Clear the filter' })).toBeVisible());
    await expect(page.queryByRole('region', { name: 'Yours' })).toBeNull();
    await expect(page.queryByRole('region', { name: 'Skills' })).toBeNull();
  },
};

/** Cleared from nothing matches: Clear the filter brings both lists back and clears the address's. */
export const Cleared: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Clear the filter' }));
    await expect(args.onQuery).toHaveBeenLastCalledWith('');
    await expect(page.getByRole('region', { name: 'Yours' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Filter' })).toHaveValue('');
  },
};

/**
 * A factory's Agents page, its reads seeded: the factory mill's own agents, your library's two agents (`scribe`, and `runner`, which a step
 * of mill runs) and what mill has added. `own` is what the factory serves, so a story of a factory with none seeds an empty list.
 * @param own The factory's own agents.
 * @param adds The agent adds the factory has recorded.
 */
const millPage = (own: typeof millAgents, adds: readonly FactoryAdd[] = []) =>
  function MillPage(args: { query: string; onQuery: (query: string) => void }) {
    return (
      <QueryClientProvider
        client={seeded([
          [factoryAgentsQuery('mill').queryKey, own],
          [agentsQuery.queryKey, [scribe, runner]],
          [libraryAddsQuery('mill').queryKey, adds],
          [skillsQuery.queryKey, skillPlaces],
        ])}
      >
        <Suspense>
          <FactoryAgentsPage factory="mill" {...args} />
        </Suspense>
      </QueryClientProvider>
    );
  };

/** A factory's own agents, listed first under its name; then From your library, which says nothing is added yet. */
export const FactoryAgents: Story = {
  render: millPage(millAgents),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const mill = await page.findByRole('region', { name: 'mill' });
    await expect(within(mill).getByRole('link', { name: 'Builder' })).toHaveAttribute('href', '/factories/mill/agents/builder');
    await expect(within(mill).getByRole('link', { name: 'Warden' })).toHaveAttribute('href', '/factories/mill/agents/warden');
    await expect(canvasElement.querySelector('[data-agent="builder"] [data-node="build/implement"]')).not.toBeNull();
    await expect(page.getByRole('region', { name: 'From your library' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-agent-none]')).not.toBeNull();
    await expect(page.queryByRole('region', { name: 'Yours' })).toBeNull();
    const regions = [...canvasElement.querySelectorAll('section[aria-label]')].map((region) => region.getAttribute('aria-label'));
    await expect(regions.indexOf('mill')).toBeLessThan(regions.indexOf('From your library'));
  },
};

/** A narrow column (390 px): the cards stack in one column and nothing scrolls sideways. */
export const FactoryAgentsNarrow: Story = {
  render: millPage(millAgents, [millAdds.scribe, millAdds.runner, millAdds.gone]),
  decorators: [
    (Story) => (
      <div className="@container/page" style={{ width: 390 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'From your library' });
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** A factory's agents filtered: the filter keeps the own agent and the added one it matches, and drops the one of each it does not. */
export const FactoryAgentsFiltered: Story = {
  render: millPage(millAgents, [millAdds.scribe, millAdds.runner]),
  args: { query: 'built' },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const mill = await page.findByRole('region', { name: 'mill' });
    await expect(within(mill).getByRole('link', { name: 'Builder' })).toBeVisible();
    await expect(within(mill).queryByRole('link', { name: 'Warden' })).toBeNull();
    const section = page.getByRole('region', { name: 'From your library' });
    await expect(section.querySelector('[data-agent="runner"]')).not.toBeNull();
    await expect(section.querySelector('[data-agent="scribe"]')).toBeNull();
  },
};

/** A factory with no agent of its own says so under its name. */
export const FactoryWithNoAgents: Story = {
  render: millPage([]),
  play: async ({ canvasElement }) => {
    const mill = await within(canvasElement).findByRole('region', { name: 'mill' });
    await expect(within(mill).queryByRole('listitem')).toBeNull();
    await expect(mill).toHaveTextContent('No agents.');
  },
};
