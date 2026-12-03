import type { CSSProperties } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import { factoryInboxQuery } from '@/lib/api/inbox';
import { levelQuery } from '@/lib/api/nemia';
import { waitingProposalsQuery } from '@/lib/api/proposals';
import { type OpenRuns, openRunsQuery } from '@/lib/api/runs';
import { sidebarCookie } from '@/lib/frameFold';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { frameRunsQuery } from '../nav/nav';
import { FrameSidebarProvider, HerSheetProvider } from './HerSheet';
import { Sidebar } from './Sidebar';
import { nemiaLevel } from '../../../.storybook/fixtures/agents';
import { quietChat } from '../../../.storybook/fixtures/frame';
import { factoryView, openRuns, seeded } from '../../../.storybook/fixtures/proposals';
import { listed, summary, waitingRun } from '../../../test/run.fixture';

/** What a story of the sidebar draws: the page at `path`, the factories filed, the runs open, and whether the person keeps it open. */
type Args = { path: string; factories: readonly string[]; open: OpenRuns; keptOpen: boolean };

/** The four factories of the owner's drawing. */
const DRAWN = ['nemia', 'tsverify', 'pipao', 'design-system'];

/** A run of `factory` that waits on the person at its gate. */
const waits = (id: string, factory: string | null) =>
  waitingRun(summary([['plan', 'awaiting approval']], { id, factory, moving: false, waitingOnYou: ['plan'] }));

/** A run of `factory` a session of which is at work. */
const works = (id: string, factory: string | null) => listed(summary([['build', 'running (working)']], { id, factory }));

/** The drawing's runs: three wait in nemia and one in pipao, a session is at work in nemia and in tsverify. */
const OPEN: OpenRuns = {
  ...openRuns(4),
  counts: { waiting: 4, inFlight: 2, finished: 0 },
  waiting: [waits('a-1', 'nemia'), waits('a-2', 'nemia'), waits('a-3', 'nemia'), waits('b-1', 'pipao')],
  inFlight: [works('c-1', 'nemia'), works('d-1', 'tsverify')],
};

/** The sidebar at `path` under the frame's own state, its reads seeded under the keys it asks them by, her chat at rest. */
const drawn = ({ path, factories, open, keptOpen }: Args) => {
  const factory = /^\/factories\/([^/]+)/.exec(path)?.[1];
  document.cookie = sidebarCookie(keptOpen);
  return (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), ...factories.map((name) => factoryView(name))]],
        [openRunsQuery().queryKey, open],
        [
          frameRunsQuery(path).queryKey,
          factory === undefined ? open : openRuns(open.waiting.filter((run) => run.factory === factory).length),
        ],
        [openRunsQuery(DEFAULT_NAMESPACE).queryKey, openRuns(open.waiting.filter((run) => run.factory === null).length)],
        [levelQuery.queryKey, nemiaLevel('semi-auto')],
        ...(factory === undefined
          ? []
          : ([
              [
                factoryInboxQuery(factory).queryKey,
                { entries: [], counts: { notStarted: 68, blocked: 0, waiting: 0, working: 0, done: 0, failed: 0, cancelled: 0 } },
              ],
              [waitingProposalsQuery(factory).queryKey, []],
            ] as const)),
      ])}
    >
      <NemiaChatProvider>
        <HerSheetProvider>
          <FrameSidebarProvider>
            <div style={{ display: 'flex', height: 860, '--frame-foot': '0px' } as CSSProperties}>
              <Sidebar path={path} />
            </div>
          </FrameSidebarProvider>
        </HerSheetProvider>
      </NemiaChatProvider>
    </QueryClientProvider>
  );
};

/**
 * The one sidebar, docked, a story a state of what it says: on a factory's Runs, on Home, with the account menu open, on a factory's
 * settings, folded to its rail, with many factories, and with the default factory holding a run. Axe's `label-content-name-mismatch` is
 * off: a factory's line is named for what a person hears (`The factory nemia, 3 waiting on you: open its runs`) beside its visible name
 * and count. Its lines are 36 and 32 pixels tall, a departure from the design system recorded in `DESIGN.md`.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Frame/Sidebar',
  args: { path: `/factories/${DRAWN[0]}/runs`, factories: DRAWN, open: OPEN, keptOpen: true },
  parameters: {
    msw: quietChat,
    a11y: { config: { rules: [{ id: 'label-content-name-mismatch', enabled: false }] } },
  },
  render: drawn,
};
export default meta;

type Story = StoryObj<Args>;

/** On nemia's Runs: nemia open under its name with its places on a hairline, Runs lit, its three waiting and its cards not started. */
export const FactoryRuns: Story = {
  parameters: { at: '/factories/nemia/runs' },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement);
    await waitFor(() => expect(bar.getByRole('link', { name: /^The factory tsverify/ })).toBeVisible());
    await expect(bar.getByRole('link', { name: /^The factory pipao, 1 waiting on you/ })).toBeVisible();
    await expect(canvasElement.querySelector('[data-sidebar-place="runs"]')).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelector('[data-sidebar-place="runs"] [data-slot="badge"]')).toHaveTextContent('3');
    await expect(canvasElement.querySelector('[data-sidebar-place="inbox"]')).toHaveTextContent('68');
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(6);
    await expect(bar.getByRole('link', { name: 'Settings of the factory nemia' })).toBeVisible();
    await expect(bar.getByRole('link', { name: /^Waiting, 4 wait on you/ })).toBeVisible();
    await waitFor(() => expect(canvasElement.querySelector('[data-sidebar-level]')).toHaveTextContent('Semi-auto · up'));
  },
};

/** On Home: Home lit, no factory open, every factory one line, a count where something waits and the at-work sign where a session works. */
export const Home: Story = {
  args: { path: '/' },
  parameters: { at: '/' },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement);
    await waitFor(() => expect(bar.getByRole('link', { name: /^The factory design-system/ })).toBeVisible());
    await expect(canvasElement.querySelector('[data-sidebar-line="home"]')).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(0);
    await expect(canvasElement.querySelectorAll('[data-at-work]')).toHaveLength(2);
  },
};

/** The account block pressed: its menu of Settings, Capabilities, Setup, Tokens and Roles opens above it, each with its glyph. */
export const AccountMenu: Story = {
  args: { path: '/settings' },
  parameters: { at: '/settings' },
  play: async ({ canvasElement }) => {
    const account = await within(canvasElement).findByRole('button', { name: 'Account' });
    await expect(account).toHaveAttribute('data-sidebar-account', 'lit');
    await userEvent.click(account);
    await waitFor(() => expect(screen.getAllByRole('menuitem')).toHaveLength(5));
    await expect(screen.getByRole('menuitem', { name: 'Tokens' })).toHaveAttribute('href', '/tokens');
  },
};

/** A factory's Settings, the control at the end of its line, lit while the page is its settings: no place of the list is. */
export const FactorySettings: Story = {
  args: { path: '/factories/nemia/settings' },
  parameters: { at: '/factories/nemia/settings' },
  play: async ({ canvasElement }) => {
    const settings = await within(canvasElement).findByRole('link', { name: 'Settings of the factory nemia' });
    await expect(settings).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelector('[data-sidebar-place][aria-current]')).toBeNull();
  },
};

/** Folded by the person: a narrow rail of marks, each named in a tooltip and to a screen reader, the open factory's mark turned over. */
export const Folded: Story = {
  args: { keptOpen: false },
  parameters: { at: '/factories/nemia/runs' },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('link', { name: /^The factory pipao/ });
    await expect(canvasElement.querySelector('aside[data-sidebar]')).toHaveAttribute('data-sidebar-form', 'folded');
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(0);
  },
};

/** Twelve factories in a window too short for them: the list scrolls, and the lines above and below it stay. */
export const ManyFactories: Story = {
  args: { factories: [...DRAWN, 'quay', 'mill', 'forge', 'harbour', 'lathe', 'kiln', 'anvil', 'press'] },
  parameters: { at: '/factories/nemia/runs' },
  render: (args) => <div style={{ height: 640 }}>{drawn(args)}</div>,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('link', { name: /^The factory press/ });
    const list = canvasElement.querySelector<HTMLElement>('[data-sidebar-factories]')!;
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  },
};

/** No factory is filed and the default one holds a run: it is listed, and its page is its Runs. */
export const DefaultFactoryHolding: Story = {
  args: {
    path: '/',
    factories: [],
    open: { ...openRuns(1), counts: { waiting: 1, inFlight: 0, finished: 0 }, waiting: [waits('z-1', null)], inFlight: [] },
  },
  parameters: { at: '/' },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement);
    await waitFor(() => expect(bar.getByRole('link', { name: /^The factory default, 1 waiting on you/ })).toBeVisible());
  },
};
