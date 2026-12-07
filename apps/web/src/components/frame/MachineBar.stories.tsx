import type { CSSProperties } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { pauseQuery, type Paused } from '@/lib/api/pause';
import { versionQuery, type Version } from '@/lib/api/version';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { frameRunsQuery } from '../nav/nav';
import { MachineBar } from './MachineBar';
import { PAUSED, quietChat, RUNNING } from '../../../.storybook/fixtures/frame';
import { openRuns, seeded } from '../../../.storybook/fixtures/proposals';

/** What a story of the bar reads: the pause, how many runs wait on the person, and the api's version where it is read. */
type Args = { read: Paused; waiting: number; version?: Version };

/** The page the bar stands under. */
const PATH = '/runs';

/** The machine bar at the foot of a window 960 wide, its reads seeded, her chat at rest. */
const drawn = ({ read, waiting, version }: Args) => (
  <QueryClientProvider
    client={seeded([
      [pauseQuery.queryKey, read],
      [frameRunsQuery(PATH).queryKey, openRuns(waiting)],
      ...(version === undefined ? [] : [[versionQuery.queryKey, version] as const]),
    ])}
  >
    <NemiaChatProvider>
      <div style={{ width: 960, '--frame-foot': '2rem' } as CSSProperties}>
        <MachineBar path={PATH} feed="open" />
      </div>
    </NemiaChatProvider>
  </QueryClientProvider>
);

/**
 * The machine bar, a story a state: every factory running, every factory paused, and the version of an installed release, of its own
 * tag and of another. Its line is the kit's `Pressable`, pressed whole to
 * open the gauges; the pause beside it is the kit's text `Button` (`PauseButton`'s own stories open its popover).
 *
 * Axe's `label-content-name-mismatch` alone is off, for the line: its name says the machine as a sentence (`This machine: daemon
 * ticking, …, quota …`), the words the e2e and a screen reader read, and its visible text says the same words in short, joined by
 * dots, which the rule reads as text left out of the name. Every other rule holds the bar.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Frame/MachineBar',
  args: { read: RUNNING, waiting: 0 },
  parameters: { msw: quietChat, a11y: { config: { rules: [{ id: 'label-content-name-mismatch', enabled: false }] } } },
  render: drawn,
};
export default meta;

type Story = StoryObj<Args>;

/** Every factory running: the line says the machine in short and takes the focus as one press. */
export const Running: Story = {
  play: async ({ canvasElement }) => {
    const line = within(canvasElement).getByRole('button', { name: /^This machine: daemon/ });
    await expect(line).toHaveAttribute('aria-expanded', 'false');
    await userEvent.tab();
    await expect(line).toHaveFocus();
  },
};

/** Every factory paused: the pause beside the line says Paused. */
export const AllPaused: Story = {
  args: { read: PAUSED, waiting: 2 },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Paused')).toBeVisible());
  },
};

/** An installed release of its own tag: the version alone, its whole sentence in the hover. */
export const InstalledRelease: Story = {
  args: { version: { version: '1.66.0', release: { kind: 'install', root: '/opt/nemia/v1.66.0', tag: 'v1.66.0' } } },
  play: async ({ canvasElement }) => {
    const line = canvasElement.querySelector('[data-version-line]');
    await waitFor(() => expect(line?.textContent).toBe('v1.66.0'));
    await expect(line?.closest('[title]')?.getAttribute('title')).not.toBeNull();
  },
};

/** An installed release whose tag says another version: the tag beside the version. */
export const InstalledAnotherTag: Story = {
  args: { version: { version: '1.66.0', release: { kind: 'install', root: '/opt/nemia/v1.65.0', tag: 'v1.65.0' } } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-version-line]')?.textContent).toBe('v1.66.0 · v1.65.0'));
  },
};
