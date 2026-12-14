import { Suspense, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { page as browser } from 'vitest/browser';
import { agentSourcesQuery, libraryQuery, type LibraryGroups, type LibraryItem } from '@/lib/api/storeLibrary';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { LibraryPage } from './LibraryPage';

/** One item of the library, the user library's and used by no factory. */
const item = (kind: LibraryItem['kind'], name: string, description: string | null) =>
  ({
    kind,
    name,
    description,
    origin: 'user',
    factories: [],
    builtinChanged: false,
    shadowed: false,
  }) satisfies LibraryItem;

/** One item Nemia comes with, with the factories that use it (none for none). */
const builtin = (kind: LibraryItem['kind'], name: string, description: string | null, factories: string[] = []) =>
  ({ ...item(kind, name, description), origin: 'builtin', factories }) satisfies LibraryItem;

/** What the person's library holds: a skill, an agent, and a server, which says nothing of itself. */
const YOURS: LibraryItem[] = [
  item('Skill', 'write-a-note', 'Writes the notes of a change.'),
  item('Agent', 'scribe', 'Use this when a change needs its notes written.'),
  item('McpServer', 'tracker', null),
];

/** What Nemia comes with: a skill, an agent, a server and a workflow, the workflow used by one factory. */
const BUILT_IN: LibraryItem[] = [
  builtin('Skill', 'grilling', 'Interviews a person until the plan is clear.'),
  builtin('Agent', 'argus', 'Reads the stats and says what to change.'),
  builtin('McpServer', 'github', null),
  builtin('Workflow', 'stats-review', 'A weekly review of what the factory spent and where it stalled.', ['nemia']),
];

/** The Library's page over the groups it reads, the harness's agents none. */
const pageOver = (groups: LibraryGroups) => (args: ComponentProps<typeof LibraryPage>) => (
  <QueryClientProvider
    client={seeded([
      [libraryQuery().queryKey, groups],
      [agentSourcesQuery().queryKey, []],
    ])}
  >
    <Suspense>
      <LibraryPage {...args} />
    </Suspense>
  </QueryClientProvider>
);

/** The store's Library, its reads seeded; one story a state of its groups and its filter. */
const meta: Meta<typeof LibraryPage> = {
  title: 'Pages/Library',
  component: LibraryPage,
  args: { query: '', onQuery: fn() },
  render: pageOver({ user: YOURS, builtin: BUILT_IN }),
};
export default meta;

type Story = StoryObj<typeof LibraryPage>;

/** A window 360 px wide. */
const phone = async () => {
  const { innerWidth, innerHeight } = window;
  await browser.viewport(360, 800);
  return async () => {
    await browser.viewport(innerWidth, innerHeight);
  };
};

/** That the page does not scroll sideways. */
const fits = () => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);

/** Unfiltered: your library, then Built in, each kind under its heading in each, each item with what it says it is for. */
export const Every: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('searchbox', { name: 'Filter the library' })).toHaveValue('');
    const groups = [...canvasElement.querySelectorAll('[data-library-group]')].map((one) => one.getAttribute('data-library-group'));
    await expect(groups).toEqual(['user', 'builtin']);
    for (const name of ['Skills, your library', 'Agents, your library', 'MCP servers, your library'])
      await expect(page.getByRole('region', { name })).toBeVisible();
    for (const name of ['Skills, built in', 'Agents, built in', 'MCP servers, built in', 'Workflows, built in'])
      await expect(page.getByRole('region', { name })).toBeVisible();
    await expect(page.getByText('Writes the notes of a change.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'stats-review' })).toHaveAttribute('href', '/workflows/builtin/stats-review');
    await expect(page.getByRole('link', { name: 'argus' })).toHaveAttribute('href', '/agents/builtin/argus');
    await expect(canvasElement.querySelector('#McpServer\\.github')).not.toBeNull();
  },
};

/** At 360 px: the groups stack, each row's name, tags and words one under another or wrapped, and nothing scrolls sideways. */
export const EveryNarrow: Story = {
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Workflows, built in' });
    await fits();
  },
};

/** Nothing in your library yet: that group is one line, and Built in follows with what Nemia comes with, readable with no factory. */
export const EmptyYours: Story = {
  render: pageOver({ user: [], builtin: BUILT_IN }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('Nothing in your library yet.')).toBeVisible());
    await expect(page.getByRole('region', { name: 'Workflows, built in' })).toBeVisible();
  },
};

/** The same at 360 px. */
export const EmptyYoursNarrow: Story = {
  beforeEach: phone,
  render: pageOver({ user: [], builtin: BUILT_IN }),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText('Nothing in your library yet.');
    await fits();
  },
};

/** A builtin your own copy replaces says so, beside the copy in your library. */
export const Shadowed: Story = {
  render: pageOver({
    user: [item('Agent', 'argus', 'My own Argus.')],
    builtin: [{ ...builtin('Agent', 'argus', 'Reads the stats and says what to change.'), shadowed: true }],
  }),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('Your copy is used')).toBeVisible());
  },
};

/** Filtered, by a word two descriptions hold: the two items it keeps, under their kinds alone; each keystroke sent to the address. */
export const Filtered: Story = {
  args: { query: 'notes' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('region', { name: 'Skills, your library' })).toBeVisible());
    await expect(page.getByRole('region', { name: 'Agents, your library' })).toBeVisible();
    await expect(page.queryByRole('region', { name: 'MCP servers, your library' })).toBeNull();
    await expect(page.queryByRole('region', { name: 'Workflows, built in' })).toBeNull();
    const field = page.getByRole('searchbox', { name: 'Filter the library' });
    await userEvent.clear(field);
    await userEvent.type(field, 'GIT');
    await expect(args.onQuery).toHaveBeenLastCalledWith('GIT');
    await expect(canvasElement.querySelector('[data-library-item="McpServer.github"]')).not.toBeNull();
    await expect(page.queryByRole('region', { name: 'Skills, your library' })).toBeNull();
  },
};

/** A filter that keeps nothing: the page says so, under the filter, and draws no kind. */
export const NothingMatches: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('button', { name: 'Clear the filter' })).toBeVisible());
    await expect(canvasElement.querySelector('[data-library-group]')).toBeNull();
  },
};

/** Cleared from nothing matches: Clear the filter brings every kind back and clears the address's. */
export const Cleared: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('zzz')).toBeVisible());
    await userEvent.click(page.getByRole('button', { name: 'Clear the filter' }));
    await expect(args.onQuery).toHaveBeenLastCalledWith('');
    await expect(page.getByRole('region', { name: 'Workflows, built in' })).toBeVisible();
  },
};
