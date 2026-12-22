import { Suspense, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { page as browser } from 'vitest/browser';
import { catalogsQuery } from '@/lib/api/catalogs';
import { factoryNamesQuery } from '@/lib/api/factories';
import { agentSourcesQuery, libraryQuery, type LibraryGroups, type LibraryItem } from '@/lib/api/storeLibrary';
import { addPlan, OTHER_PACKAGES, PACKAGES } from '../../../.storybook/fixtures/catalogs';
import { upgradeHandler } from '../../../.storybook/fixtures/applied';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { BlocksPage } from './BlocksPage';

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

/** The tab over the library's groups and the two catalogs of packages the person added, the harness's agents none. */
const pageOver = (groups: LibraryGroups) => (args: ComponentProps<typeof BlocksPage>) => (
  <QueryClientProvider
    client={seeded([
      [libraryQuery().queryKey, groups],
      [catalogsQuery.queryKey, [PACKAGES, OTHER_PACKAGES]],
      [agentSourcesQuery().queryKey, []],
      [factoryNamesQuery.queryKey, ['forge', 'mill']],
    ])}
  >
    <Suspense>
      <div className="@container/page">
        <BlocksPage {...args} />
      </div>
    </Suspense>
  </QueryClientProvider>
);

/** The Library's Blocks tab, its reads seeded; one story a state of its cards and its filters. */
const meta: Meta<typeof BlocksPage> = {
  title: 'Pages/BlocksPage',
  tags: ['network'],
  component: BlocksPage,
  parameters: { msw: { handlers: [upgradeHandler(addPlan())] } },
  args: { query: '', onQuery: fn(), view: {}, onView: fn(), addSkill: false, onAddSkill: fn() },
  beforeEach: () => {
    localStorage.removeItem('nemia.blocks.layout');
  },
  render: pageOver({ user: YOURS, builtin: BUILT_IN }),
};
export default meta;

type Story = StoryObj<typeof BlocksPage>;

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

/** The cards of the page, by what marks them. */
const cards = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('[data-library-item], [data-block]')].map(
    (card) => card.getAttribute('data-block') ?? card.getAttribute('data-library-item'),
  );

/** Unfiltered: the library's blocks, what Nemia comes with and each catalog's, each card with its source; Add on a catalog's alone. */
export const Every: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('searchbox', { name: 'Filter' })).toHaveValue('');
    await expect(cards(canvasElement)).toContain('Workflow.stats-review');
    await expect(cards(canvasElement)).toContain('workflow/writer@nemia-packages');
    await expect(page.getByRole('link', { name: 'stats-review' })).toHaveAttribute('href', '/workflows/builtin/stats-review');
    await expect(canvasElement.querySelector('[data-library-item] [data-cut-button], [data-library-item] button')).toBeNull();
    await expect(canvasElement.querySelector('[data-block="workflow/writer@nemia-packages"] button')).not.toBeNull();
    await expect(canvasElement.querySelector('#McpServer\\.github')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-block="workflow/writer@nemia-packages"]')).toHaveTextContent('Used by 1');
  },
};

/** At 360 px: the cards stack in one column, and nothing scrolls sideways. */
export const EveryNarrow: Story = {
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('searchbox', { name: 'Filter' });
    await fits();
  },
};

/** Two workflows named writer, from two catalogs, are two cards, each named writer with its own source tag. */
export const TwoWriters: Story = {
  args: { query: 'writer' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(cards(canvasElement)).toEqual(['workflow/writer@alice-packages', 'workflow/writer@nemia-packages']));
    const [theirs, mine] = [...canvasElement.querySelectorAll('[data-block]')];
    await expect(mine).toHaveTextContent('nemia-packages');
    await expect(mine).toHaveTextContent('trusted');
    await expect(theirs).toHaveTextContent('alice-packages');
    await expect(theirs).toHaveTextContent('unreviewed');
  },
};

/** The kind chosen: only workflows, and the chip says which. */
export const ByKind: Story = {
  args: { view: { kind: 'workflow' } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(cards(canvasElement).length).toBeGreaterThan(0));
    for (const card of canvasElement.querySelectorAll('[data-library-item], [data-block]'))
      await expect(card).toHaveTextContent('Workflow');
    await expect(within(canvasElement).getByRole('radio', { name: 'Workflows' })).toBeChecked();
  },
};

/** The source chosen: only the second catalog's blocks. */
export const BySource: Story = {
  args: { view: { source: '@alice-packages' } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(cards(canvasElement)).toEqual(['workflow/writer@alice-packages', 'agent/editor@alice-packages']));
  },
};

/** A chip pressed hands the view to the address, and the next press of All takes it back. */
export const Chosen: Story = {
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('radio', { name: 'Agents' }));
    await expect(args.onView).toHaveBeenLastCalledWith({ kind: 'agent' });
    await userEvent.click(page.getByRole('radio', { name: 'alice-packages' }));
    await expect(args.onView).toHaveBeenLastCalledWith({ source: '@alice-packages' });
  },
};

/** The list layout: a row for each block, and the choice is kept by this browser. */
export const List: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('radio', { name: 'List' }));
    await waitFor(() => expect(canvasElement.querySelector('[role="table"]')).not.toBeNull());
    await expect(localStorage.getItem('nemia.blocks.layout')).toBe('list');
    await expect(canvasElement.querySelectorAll('[role="row"]').length).toBeGreaterThan(5);
  },
};

/** The list in a phone's window: rows stack, nothing scrolls sideways. */
export const ListNarrow: Story = {
  ...List,
  beforeEach: async () => {
    localStorage.setItem('nemia.blocks.layout', 'list');
    return phone();
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[role="table"]')).not.toBeNull());
    await fits();
  },
};

/** Add on a catalog's block opens the sheet for it; a block of the library has no Add. */
export const AddOpensTheSheet: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Add editor from alice-packages' }));
    await expect(await within(document.body).findByRole('dialog', { name: 'Add editor' })).toBeInTheDocument();
  },
};

/** Filtered by a word, each keystroke sent to the address. */
export const Filtered: Story = {
  args: { query: 'notes' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(cards(canvasElement)).toEqual(['Agent.scribe', 'Skill.write-a-note']));
    const field = page.getByRole('searchbox', { name: 'Filter' });
    await userEvent.clear(field);
    await userEvent.type(field, 'GIT');
    await expect(args.onQuery).toHaveBeenLastCalledWith('GIT');
  },
};

/** A filter that keeps nothing: the page says so and offers to clear it. */
export const NothingMatches: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('button', { name: 'Clear the filter' })).toBeVisible());
    await expect(cards(canvasElement)).toEqual([]);
    await userEvent.click(page.getByRole('button', { name: 'Clear the filter' }));
    await expect(args.onQuery).toHaveBeenLastCalledWith('');
    await expect(args.onView).toHaveBeenLastCalledWith({});
  },
};

/** A builtin your own copy replaces says so, beside the copy in your library. */
export const Shadowed: Story = {
  render: pageOver({
    user: [item('Agent', 'argus', 'My own Argus.')],
    builtin: [{ ...builtin('Agent', 'argus', 'Reads the stats and says what to change.'), shadowed: true }],
  }),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Your copy is used')).toBeVisible());
  },
};

/** Add a skill opens the box that adds one to the library, by its caller: the address keeps it. */
export const AddASkill: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Add a skill' }));
    await expect(args.onAddSkill).toHaveBeenCalledWith(true);
  },
};

/** The box open, from an address that names a source: the source is typed and waits for the look. */
export const AddingASkill: Story = {
  tags: ['overlay'],
  args: { addSkill: true, link: 'https://www.skills.sh/acme/team-skills/tidy' },
  parameters: {
    msw: {
      handlers: [
        http.get('/api/skills', () =>
          HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'SkillList', metadata: { resourceVersion: '1' }, items: [] }),
        ),
      ],
    },
  },
  play: async ({ args }) => {
    const box = within(await within(document.body).findByRole('dialog', { name: 'Add a skill to your library' }));
    await expect(await box.findByRole('textbox', { name: /Source/ })).toHaveValue('https://www.skills.sh/acme/team-skills/tidy');
    await userEvent.click(box.getByRole('button', { name: 'Cancel' }));
    await expect(args.onAddSkill).toHaveBeenCalledWith(false);
  },
};
