import { Suspense, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { factoriesQuery, factoryTriggersQuery } from '@/lib/api/factories';
import { storeQuery } from '@/lib/api/store';
import { workflowsInQuery, workflowsQuery, type WorkflowListing } from '@/lib/api/workflows';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { offering } from '../../../.storybook/fixtures/factories';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { BUILD, NIGHTLY, QUICK, TRIGGERS } from '../../../.storybook/fixtures/workflows';
import { WorkflowsPage } from './WorkflowsPage';

/** Three workflows of the person's, each drawn by its shape. */
const YOURS: WorkflowListing[] = [BUILD, QUICK, NIGHTLY].map((one) => ({ ...one, from: 'user', dir: `/store/workflows/${one.name}` }));

/** Three workflows with a small mark each, for the stories of cards that stand three or two to a row. */
const SMALL: WorkflowListing[] = [QUICK, NIGHTLY, { ...QUICK, name: 'triage' }].map((one) => ({
  ...one,
  from: 'user',
  dir: `/store/workflows/${one.name}`,
}));

/** The page's column at `width` pixels, as the frame's main is: its parts lay out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/**
 * Whether the cards of each row of the grid line up: every card of a row has its mark band and its foot at the same height, and the
 * page never scrolls sideways.
 * @param root The element the page is drawn in.
 */
const aligned = async (root: HTMLElement, whole = true) => {
  const cards = [...root.querySelectorAll<HTMLElement>('[data-workflow-card]')];
  const rows = new Map<number, HTMLElement[]>();
  for (const card of cards) {
    const top = Math.round(card.getBoundingClientRect().top);
    rows.set(top, [...(rows.get(top) ?? []), card]);
  }
  for (const row of rows.values())
    for (const part of ['[data-card-name]', '[data-card-description]', '[data-card-mark]', '[data-card-foot]'])
      await expect(
        new Set(row.map((card) => Math.round(card.querySelector(part)!.getBoundingClientRect().top - card.getBoundingClientRect().top)))
          .size,
        part,
      ).toBe(1);
  if (whole) await expect(root.querySelectorAll('[data-card-mark] [data-scrolls]').length, "every card's mark is drawn whole").toBe(0);
  for (const row of rows.values()) {
    const first = row.map((card) => {
      const node = card.querySelector<HTMLElement>('[data-card-mark] [data-kind]')!.getBoundingClientRect();
      return Math.round(node.top + node.height / 2 - card.getBoundingClientRect().top);
    });
    await expect(new Set(first).size, "the marks' first rows stand at one height").toBe(1);
  }
  await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  );
  return rows.size;
};

/** The Workflows page with no factory picked, its reads seeded: the person's two workflows; one story a state of its filter. */
const meta: Meta<typeof WorkflowsPage> = {
  title: 'Pages/Workflows',
  component: WorkflowsPage,
  args: { place: {}, query: '', onQuery: fn() },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [storeQuery.queryKey, yourStore],
        [workflowsQuery.queryKey, YOURS],
      ])}
    >
      <Suspense>{column(1100, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof WorkflowsPage>;

/** Unfiltered: a card for each, under an empty filter. */
export const Every: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(await page.findByRole('searchbox', { name: 'Filter workflows' })).toHaveValue('');
    await expect(page.getByRole('region', { name: 'Workflow build' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Workflow quick' })).toBeVisible();
    await expect(await aligned(canvasElement), "a card is never narrower than its widest mark, so build's takes a row").toBeGreaterThan(1);
    await expect(page.getByRole('button', { name: 'How to read the marks' })).toBeVisible();
  },
};

/** The page in a factory, wide: each card's footer says the trigger or the schedule that targets it, and only that one. */
export const InAFactory: Story = {
  args: { place: { factory: FACTORY } },
  render: (args) => {
    const place = { factory: FACTORY, repo: '/work/nemia' };
    return (
      <QueryClientProvider
        client={seeded([
          [factoriesQuery.queryKey, [offering()]],
          [storeQuery.queryKey, yourStore],
          [workflowsInQuery(place).queryKey, [BUILD, QUICK, NIGHTLY]],
          [factoryTriggersQuery(FACTORY).queryKey, TRIGGERS],
        ])}
      >
        <Suspense>{column(1100, <WorkflowsPage {...args} />)}</Suspense>
      </QueryClientProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByRole('region', { name: 'Workflow quick' });
    await expect(canvasElement.querySelectorAll('[data-card-start]').length, 'one trigger and one schedule').toBe(2);
    await expect(page.getByRole('region', { name: 'Workflow quick' }).querySelector('[data-card-start="cards"]')?.textContent).toContain(
      'sdlc/stage=sprint',
    );
    await expect(
      page.getByRole('region', { name: 'Workflow nightly' }).querySelector('[data-card-start="time"]')?.textContent,
    ).not.toContain('*');
    await aligned(canvasElement);
  },
};

/** A factory that attaches a workflow Nemia ships: its card carries the Built in tag, linked to the workflow's page in the Library. */
const BUILT_IN_CARD: WorkflowListing = { ...NIGHTLY, name: 'stats-review', from: 'builtin', dir: '/nemia/workflows/stats-review' };

/** The factory's page at `width` pixels with the builtin card beside one of the factory's own. */
const withBuiltin = (width: number) => (args: React.ComponentProps<typeof WorkflowsPage>) => {
  const place = { factory: FACTORY, repo: '/work/nemia' };
  return (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, [offering()]],
        [storeQuery.queryKey, yourStore],
        [workflowsInQuery(place).queryKey, [QUICK, BUILT_IN_CARD]],
        [factoryTriggersQuery(FACTORY).queryKey, []],
      ])}
    >
      <Suspense>{column(width, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  );
};

/** A builtin's card on a factory's page, wide: the Built in tag links to `/workflows/builtin/stats-review`. */
export const BuiltIn: Story = {
  args: { place: { factory: FACTORY } },
  render: withBuiltin(1100),
  play: async ({ canvasElement }) => {
    const card = await within(canvasElement).findByRole('region', { name: 'Workflow stats-review' });
    await expect(within(card).getByRole('link', { name: 'Built in: stats-review, in the Library' })).toHaveAttribute(
      'href',
      '/workflows/builtin/stats-review',
    );
    await expect(canvasElement.querySelectorAll('[data-builtin-tag]').length).toBe(1);
  },
};

/** The same at 360 pixels: the tag stays whole in the card's header and the page does not scroll sideways. */
export const BuiltInNarrow: Story = {
  args: { place: { factory: FACTORY } },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  render: withBuiltin(360),
  play: async ({ canvasElement }) => {
    const card = await within(canvasElement).findByRole('region', { name: 'Workflow stats-review' });
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

/** Three small workflows on a wide page: three to a row, every card's mark whole and standing at one height. */
export const ThreeToARow: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [storeQuery.queryKey, yourStore],
        [workflowsQuery.queryKey, SMALL],
      ])}
    >
      <Suspense>{column(1100, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Workflow quick' });
    await expect(await aligned(canvasElement), 'three to a row on a wide page').toBe(1);
  },
};

/** A window 2560 pixels wide, the page filling it as the frame leaves it: still three to a row, the cards as the grid gives them. */
export const VeryWide: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2560, 1200);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [storeQuery.queryKey, yourStore],
        [workflowsQuery.queryKey, SMALL],
      ])}
    >
      <Suspense>{column(2520, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Workflow quick' });
    await expect(await aligned(canvasElement), 'one row of three on a very wide window').toBe(1);
    await expect(canvasElement.querySelectorAll('[data-workflow-card]').length).toBe(3);
  },
};

/** The page in a column of two cards' room: two to a row, every card of a row of one height. */
export const TwoToARow: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [storeQuery.queryKey, yourStore],
        [workflowsQuery.queryKey, SMALL],
      ])}
    >
      <Suspense>{column(820, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Workflow quick' });
    await expect(await aligned(canvasElement), 'two rows of two and one').toBe(2);
  },
};

/** The page at a phone's width, 360 pixels: one card to a row, the mark inside its band, nothing clipped, the page not scrolling. */
export const Narrow: Story = {
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [storeQuery.queryKey, yourStore],
        [workflowsQuery.queryKey, YOURS],
      ])}
    >
      <Suspense>{column(360, <WorkflowsPage {...args} />)}</Suspense>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Workflow build' });
    await expect(await aligned(canvasElement, false), 'a row each').toBe(3);
    for (const card of canvasElement.querySelectorAll<HTMLElement>('[data-workflow-card]'))
      await expect(card.scrollWidth, 'a card never overflows its column').toBeLessThanOrEqual(card.clientWidth);
  },
};

/** Filtered, by a word of a description in another case: the card it keeps alone; and each keystroke is sent to the address. */
export const Filtered: Story = {
  args: { query: 'INTENT' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('region', { name: 'Workflow build' })).toBeVisible());
    await expect(page.queryByRole('region', { name: 'Workflow quick' })).toBeNull();
    const field = page.getByRole('searchbox', { name: 'Filter workflows' });
    await userEvent.clear(field);
    await userEvent.type(field, 'qu');
    await expect(args.onQuery).toHaveBeenLastCalledWith('qu');
    await expect(page.getByRole('region', { name: 'Workflow quick' })).toBeVisible();
    await expect(page.queryByRole('region', { name: 'Workflow build' })).toBeNull();
  },
};

/** A filter that keeps nothing: the page says so, under the filter, and draws no card. */
export const NothingMatches: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByRole('button', { name: 'Clear the filter' })).toBeVisible());
    await expect(page.queryByRole('region', { name: /^Workflow / })).toBeNull();
  },
};

/** Cleared from nothing matches: Clear the filter brings every card back and clears the address's. */
export const Cleared: Story = {
  args: { query: 'zzz' },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await userEvent.click(await page.findByRole('button', { name: 'Clear the filter' }));
    await expect(args.onQuery).toHaveBeenLastCalledWith('');
    await expect(page.getByRole('region', { name: 'Workflow build' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Workflow quick' })).toBeVisible();
  },
};
