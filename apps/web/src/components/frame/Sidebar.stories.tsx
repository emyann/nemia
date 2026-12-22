import type { CSSProperties } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import { factoryInboxQuery } from '@/lib/api/inbox';
import { nemiaQuery } from '@/lib/api/nemia';
import { waitingProposalsQuery } from '@/lib/api/proposals';
import { type OpenRuns, openRunsQuery } from '@/lib/api/runs';
import { sidebarCookie } from '@/lib/frameFold';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { frameRunsQuery } from '../nav/nav';
import { FrameSidebarProvider, HerSheetProvider } from './HerSheet';
import { Sidebar } from './Sidebar';
import { nemiaStatus } from '../../../.storybook/fixtures/agents';
import { quietChat, restingChat } from '../../../.storybook/fixtures/frame';
import { factoryView, openRuns, seeded } from '../../../.storybook/fixtures/proposals';
import { DRAWN_RUNS, waits } from '../../../.storybook/fixtures/sidebar';

/** What a story of the sidebar draws: the page at `path`, the factories filed, the runs open, and whether the person keeps it open. */
type Args = { path: string; factories: readonly string[]; open: OpenRuns; keptOpen: boolean };

/** The four factories of the owner's drawing. */
const DRAWN = ['nemia', 'tsverify', 'harbour', 'design-system'];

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
        [nemiaQuery.queryKey, nemiaStatus('edit')],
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
 * settings, folded to its rail, with many factories, with none, on the New factory page, and with the default factory holding a run. Axe's
 * `label-content-name-mismatch` is off: a factory's line is named for what a person hears (`The factory nemia, 3 waiting on you: open its
 * runs`) beside its visible name and count. Its lines are 36 and 32 pixels tall, a departure from the design system recorded in
 * `DESIGN.md`.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Frame/Sidebar',
  args: { path: `/factories/${DRAWN[0]}/runs`, factories: DRAWN, open: DRAWN_RUNS, keptOpen: true },
  parameters: {
    msw: quietChat,
    a11y: { config: { rules: [{ id: 'label-content-name-mismatch', enabled: false }] } },
  },
  render: drawn,
};
export default meta;

type Story = StoryObj<Args>;

/** On the first factory's Runs: open under its name with its places on a hairline, Runs lit, its three waiting, its cards not started. */
export const FactoryRuns: Story = {
  parameters: { at: '/factories/nemia/runs' },
  play: async ({ canvasElement }) => {
    const bar = within(canvasElement);
    await waitFor(() => expect(bar.getByRole('link', { name: /^The factory tsverify/ })).toBeVisible());
    await expect(bar.getByRole('link', { name: /^The factory harbour, 1 waiting on you/ })).toBeVisible();
    await expect(canvasElement.querySelector('[data-sidebar-place="runs"]')).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelector('[data-sidebar-place="runs"] [data-slot="badge"]')).toHaveTextContent('3');
    await expect(canvasElement.querySelector('[data-sidebar-place="inbox"]')).toHaveTextContent('68');
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(9);
    await expect([...canvasElement.querySelectorAll('[data-sidebar-place]')].at(-1)).toHaveAttribute('data-sidebar-place', 'stats');
    await expect(bar.getByRole('link', { name: /MCP/ })).toHaveAttribute('href', '/factories/nemia/mcp');
    await expect(bar.getByRole('link', { name: 'Settings of the factory nemia' })).toBeVisible();
    await expect(bar.getByRole('link', { name: /^Waiting, 4/ })).toBeVisible();
    await waitFor(() => expect(canvasElement.querySelector('[data-sidebar-role]')).toHaveTextContent('Edit · up'));
    const her = bar.getByRole('link', { name: /^Nemia's page: / });
    await expect(her).toHaveAttribute('href', '/nemia');
    await expect(her).not.toHaveAttribute('aria-current');
  },
};

/** On her page: her role line is a link to it and lit; no store line and not the account block is. */
export const NemiaPage: Story = {
  args: { path: '/nemia' },
  parameters: { at: '/nemia' },
  play: async ({ canvasElement }) => {
    const her = await within(canvasElement).findByRole('link', { name: /^Nemia's page: / });
    await expect(her).toHaveAttribute('href', '/nemia');
    await expect(her).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelectorAll('[data-sidebar-line][aria-current]')).toHaveLength(0);
    await expect(within(canvasElement).getByRole('button', { name: 'Account' })).not.toHaveAttribute('data-sidebar-account', 'lit');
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

/** The account block pressed: its menu of Settings, Setup, Tokens, Roles and Audit log opens above it, each with its glyph. */
export const AccountMenu: Story = {
  args: { path: '/settings' },
  parameters: { at: '/settings' },
  play: async ({ canvasElement }) => {
    const account = await within(canvasElement).findByRole('button', { name: 'Account' });
    await expect(account).toHaveAttribute('data-sidebar-account', 'lit');
    await userEvent.click(account);
    await waitFor(() => expect(screen.getAllByRole('menuitem')).toHaveLength(5));
    await expect(screen.getByRole('menuitem', { name: 'Tokens' })).toHaveAttribute('href', '/tokens');
    await expect(screen.getByRole('menuitem', { name: 'Audit log' })).toHaveAttribute('href', '/audit');
  },
};

/** Her longest line, `Edit · resting`: it wraps under her name and is read whole. */
export const HerLineResting: Story = {
  parameters: { at: '/factories/nemia/runs', msw: restingChat },
  play: async ({ canvasElement }) => {
    const line = canvasElement.querySelector<HTMLElement>('[data-sidebar-role]')!;
    await waitFor(() => expect(line).toHaveTextContent('Edit · resting'));
    await expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth);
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

/**
 * Folded by the person: a narrow rail of marks, each named in a tooltip and to a screen reader, the open factory's mark turned over,
 * and the count of what waits on you on the mark of each factory where something does.
 */
export const Folded: Story = {
  args: { keptOpen: false },
  parameters: { at: '/factories/nemia/runs' },
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('link', { name: /^The factory harbour/ });
    await expect(canvasElement.querySelector('aside[data-sidebar]')).toHaveAttribute('data-sidebar-form', 'folded');
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(0);
    const countOn = (factory: string) =>
      canvasElement.querySelector(`[data-sidebar-factory="${factory}"] [data-factory-mark] [data-slot="badge"]`);
    await expect(countOn('nemia')).toHaveTextContent('3');
    await expect(countOn('harbour')).toHaveTextContent('1');
    await expect(countOn('tsverify')).toBeNull();
    await expect(within(canvasElement).getByRole('link', { name: 'New factory' })).toHaveAttribute('href', '/new-factory');
  },
};

/** Twelve factories in a window too short for them: the list scrolls, and the lines above and below it stay. */
export const ManyFactories: Story = {
  args: { factories: [...DRAWN, 'quay', 'mill', 'forge', 'wharf', 'lathe', 'kiln', 'anvil', 'press'] },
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

/** On the New factory page: the + beside Factories is a link to it, named New factory and lit, and no factory's line is open. */
export const NewFactory: Story = {
  args: { path: '/new-factory' },
  parameters: { at: '/new-factory' },
  play: async ({ canvasElement }) => {
    const plus = await within(canvasElement).findByRole('link', { name: 'New factory' });
    await expect(plus).toHaveAttribute('href', '/new-factory');
    await expect(plus).toHaveAttribute('aria-current', 'page');
    await expect(canvasElement.querySelectorAll('[data-sidebar-line][aria-current]')).toHaveLength(0);
    await expect(canvasElement.querySelectorAll('[data-sidebar-place]')).toHaveLength(0);
  },
};

/** No factory filed and nothing in the default one: the caption stands over an empty list, with the + beside it. */
export const NoFactory: Story = {
  args: { path: '/', factories: [], open: openRuns(0) },
  parameters: { at: '/' },
  play: async ({ canvasElement }) => {
    const plus = await within(canvasElement).findByRole('link', { name: 'New factory' });
    await expect(plus).toHaveAttribute('href', '/new-factory');
    await expect(plus).not.toHaveAttribute('aria-current');
  },
};
