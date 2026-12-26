import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery, type Factory } from '@/lib/api/factories';
import { type OpenRuns, openRunsQuery } from '@/lib/api/runs';
import { storeQuery } from '@/lib/api/store';
import { yourStore } from '../../../.storybook/fixtures/agents';
import { factoryView, openRuns, seeded } from '../../../.storybook/fixtures/proposals';
import { oneWaits } from '../../../.storybook/fixtures/runs';
import { DRAWN_RUNS, sent, stopped, waits, works } from '../../../.storybook/fixtures/sidebar';
import { HomePage } from './HomePage';

/** What a story of Home draws: the factories the api lists, the runs not finished, and the default factory's own light answer. */
type Args = { factories: Factory[]; open: OpenRuns | null; held: OpenRuns; width: number };

/** A factory made from the builtin template, working on a repository of its own name. */
const made = (name: string, extra: Partial<Factory> = {}) =>
  ({
    ...factoryView(name),
    worksOn: [`/work/${name}`],
    template: { source: 'builtin:sdlc', version: '3.11.0', settings: {}, applied: '3.11.0', conditions: [] },
    ...extra,
  }) satisfies Factory;

/** The four factories of the owner's drawing. */
const DRAWN = ['nemia', 'tsverify', 'harbour', 'design-system'].map((name) => made(name));

/**
 * Home over the reads the sidebar makes, the runs not finished asked of the api where `open` is null, else every one seeded under the
 * keys it asks them by, so a story draws them and asks the network nothing.
 */
const drawn = ({ factories, open, held, width }: Args) => {
  const client = seeded([
    [factoriesQuery.queryKey, factories],
    ...(open ? [[openRunsQuery().queryKey, open] as const] : []),
    [openRunsQuery(DEFAULT_NAMESPACE).queryKey, held],
    [storeQuery.queryKey, yourStore],
  ]);
  if (open === null) client.setQueryDefaults(openRunsQuery().queryKey, { enabled: true });
  return (
    <QueryClientProvider client={client}>
      <div style={{ width }} className="text-on-surface">
        <HomePage />
      </div>
    </QueryClientProvider>
  );
};

/**
 * Home, one story a state: busy, with runs waiting in two factories and sessions at work in two; nothing waiting; no factory, which
 * says how to make one; the default factory alone while it holds a run; a factory whose file does not read; and a phone's column.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Pages/Home',
  args: { factories: DRAWN, open: DRAWN_RUNS, held: openRuns(0), width: 1000 },
  render: drawn,
};
export default meta;

type Story = StoryObj<Args>;

/** The row of the factory `name`. */
const rowOf = (canvasElement: HTMLElement, name: string) => {
  const row = canvasElement.querySelector(`li[data-home-factory="${name}"]`);
  if (!(row instanceof HTMLElement)) throw new Error(`no row for ${name}`);
  return within(row);
};

/** The path a link leads to, without its hash. */
const leadsTo = (link: HTMLElement) => (link.getAttribute('href') ?? '').split('#')[0];

/**
 * Four runs wait in a yellow frame, each titled as a link to its run; the four factories in the api's order, each with its name and Runs
 * leading to its Runs and Inbox to its Inbox, the at-work sign on the two where a session works.
 */
export const Busy: Story = {
  play: async ({ canvasElement }) => {
    const waiting = canvasElement.querySelectorAll('li[data-home-waiting]');
    await expect(waiting).toHaveLength(4);
    for (const row of waiting) {
      const id = row.getAttribute('data-home-waiting');
      await expect(leadsTo(within(row as HTMLElement).getByRole('link'))).toBe(`/runs/${id}`);
    }
    const named = [...canvasElement.querySelectorAll('li[data-home-factory]')].flatMap(
      (row) => row.getAttribute('data-home-factory') ?? [],
    );
    await expect(named).toEqual(['nemia', 'tsverify', 'harbour', 'design-system']);
    for (const name of named) {
      const row = rowOf(canvasElement, name);
      await expect(leadsTo(row.getByRole('link', { name: new RegExp(`^${name}$`) }))).toBe(`/factories/${name}/runs`);
      await expect(leadsTo(row.getByRole('link', { name: 'Runs' }))).toBe(`/factories/${name}/runs`);
      await expect(leadsTo(row.getByRole('link', { name: 'Inbox' }))).toBe(`/factories/${name}/inbox`);
    }
    await expect(canvasElement.querySelectorAll('li[data-home-factory] [data-at-work]')).toHaveLength(2);
    await expect(rowOf(canvasElement, 'nemia').getByText('1 in flight')).toBeVisible();
    await expect(rowOf(canvasElement, 'harbour').getByText('at rest')).toBeVisible();
    await expect(rowOf(canvasElement, 'nemia').getByText('builtin:sdlc 3.11.0', { exact: false })).toBeVisible();
  },
};

/** The first run's answer is sent and not picked up: its row says sent with the look's wait, with no yellow edge; the others still ask. */
export const Sent: Story = {
  args: { open: { ...DRAWN_RUNS, waiting: [sent('a-1', 'nemia'), ...DRAWN_RUNS.waiting.slice(1)] } },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('li[data-home-waiting="a-1"]');
    await expect(row?.querySelector('[data-sent] [data-pending]')).not.toBeNull();
    await expect(row).toHaveTextContent('sent');
    await expect(row).not.toHaveAttribute('data-wait-edge');
    await expect(canvasElement.querySelectorAll('li[data-home-waiting][data-wait-edge]')).toHaveLength(3);
  },
};

/** Home as it is opened, its runs still to read: they are drawn as they come, and no count rolls up from nothing (`motion.test.ts`). */
export const FirstRead: Story = {
  args: { open: null },
  parameters: { msw: oneWaits },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-home-waiting]')).not.toBeNull());
  },
};

/** Nothing waits on the person: the section says so in a quiet head, and the factories are listed as before. */
export const NothingWaits: Story = {
  args: { open: { ...DRAWN_RUNS, counts: { ...DRAWN_RUNS.counts, waiting: 0 }, waiting: [] } },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByText('Nothing waits on you.')).toBeVisible();
    await expect(canvasElement.querySelectorAll('li[data-home-waiting]')).toHaveLength(0);
    await expect(canvasElement.querySelectorAll('li[data-home-factory]')).toHaveLength(4);
  },
};

/** A run of a factory is open on its parts: its line says so beside those in flight, and a factory with neither is at rest. */
export const Joining: Story = {
  args: {
    open: {
      ...DRAWN_RUNS,
      counts: { ...DRAWN_RUNS.counts, onParts: 2 },
      onParts: [works('j-1', 'nemia'), works('j-2', 'design-system')],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(rowOf(canvasElement, 'nemia').getByText('1 in flight · 1 joining')).toBeVisible();
    await expect(rowOf(canvasElement, 'design-system').getByText('1 joining')).toBeVisible();
    await expect(rowOf(canvasElement, 'harbour').getByText('at rest')).toBeVisible();
    await expect(canvasElement.querySelectorAll('li[data-home-waiting]')).toHaveLength(4);
  },
};

/** No factory and no run: Home says how to make one from the command line, with the api's line, and offers nothing else. */
export const EmptyStore: Story = {
  args: { factories: [factoryView(DEFAULT_NAMESPACE, true)], open: openRuns(0) },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByText('No factories')).toBeVisible();
    await expect(canvasElement.querySelector('code')?.textContent).toBe(yourStore.fileFactory);
    await expect(canvasElement.querySelectorAll('li[data-home-factory]')).toHaveLength(0);
    await expect(canvasElement.querySelector('[data-nemia-turn-on]')).toBeNull();
  },
};

/** No factory is named and the default factory holds a run: it is listed alone, with the run that waits in it. */
export const DefaultFactoryHolding: Story = {
  args: {
    factories: [factoryView(DEFAULT_NAMESPACE, true)],
    open: { ...openRuns(1), waiting: [waits('z-1', null)] },
    held: openRuns(1),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('li[data-home-factory]')).toHaveLength(1);
    await expect(rowOf(canvasElement, 'default').getByRole('link', { name: 'Runs' })).toBeVisible();
    await expect(canvasElement.querySelectorAll('li[data-home-waiting="z-1"]')).toHaveLength(1);
  },
};

/** A factory whose file does not read says so under its name, the whole reason on hover. */
export const FileDoesNotRead: Story = {
  args: {
    factories: [...DRAWN.slice(0, 2), made('broken', { error: '/registry/factories/broken.json: volumes is not a list' })],
  },
  play: async ({ canvasElement }) => {
    const words = rowOf(canvasElement, 'broken').getByText('Its file does not read');
    await expect(words).toBeVisible();
    await expect(words.getAttribute('title')).toBe('/registry/factories/broken.json: volumes is not a list');
  },
};

/** A phone's column: the rows wrap, and nothing is cut. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    for (const row of canvasElement.querySelectorAll('li[data-home-factory]')) {
      const box = row.getBoundingClientRect();
      for (const link of row.querySelectorAll('a')) {
        const at = link.getBoundingClientRect();
        await expect(at.left).toBeGreaterThanOrEqual(box.left - 1);
        await expect(at.right).toBeLessThanOrEqual(box.right + 1);
      }
    }
  },
};

/** What stops the run of `Blocked`, longer than its two lines in a phone's column. */
const STOPPED = 'Two jobs failed on the commit that was pushed.\n\ntest: a total of no lines is 0\ntypes: total.ts, 14:3';

/** A run stopped by a check says why on a line of its own, with the fix's name, and its title opens the run at that step. */
export const Blocked: Story = {
  args: { open: { ...DRAWN_RUNS, waiting: [stopped('s-1', 'nemia', STOPPED, 'Check again'), ...DRAWN_RUNS.waiting.slice(1)] } },
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('li[data-home-waiting="s-1"]')!;
    await expect(within(row).getByRole('link')).toHaveAttribute('href', '/runs/s-1#step-review');
    await expect(row.querySelector('[data-fix]')).toHaveTextContent('Fix: Check again');
    await expect(within(row).getByRole('button', { name: 'Read more' })).toBeVisible();
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  },
};

/** The same in a phone's column: the fix under the reason. */
export const BlockedNarrow: Story = { ...Blocked, args: { ...Blocked.args, width: 328 } };
