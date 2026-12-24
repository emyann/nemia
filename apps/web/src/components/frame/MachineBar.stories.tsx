import type { CSSProperties } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { pauseQuery, type Paused } from '@/lib/api/pause';
import { quotaQuery, type Quota } from '@/lib/api/quota';
import { versionQuery, type Version } from '@/lib/api/version';
import { wallQuery } from '@/lib/api/wall';
import type { Wall } from 'objects';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { frameRunsQuery } from '../nav/nav';
import { MachineBar } from './MachineBar';
import { PAUSED, quietChat, RUNNING } from '../../../.storybook/fixtures/frame';
import { openRuns, seeded } from '../../../.storybook/fixtures/proposals';
import { BARE } from '../../../.storybook/fixtures/wall';

/**
 * What a story of the bar reads: the pause, how many runs wait on the person, the api's version, the machine's wall and the quota where
 * they are read; and how wide the bar is, 960 where it does not say.
 */
type Args = { read: Paused; waiting: number; version?: Version; wall?: Wall; quota?: Quota; width?: number };

/** The page the bar stands under. */
const PATH = '/runs';

/** A week heard ten hours and twenty-two minutes before the story is drawn, which the api says is old: sessions ran since. */
const oldQuota = () => {
  const ageMs = 622 * 60_000;
  const at = new Date(Date.now() - ageMs).toISOString();
  const window = { key: 'seven_day', label: 'week', usedPercentage: 22, resetsAt: null, reset: false, marked: false };
  return {
    state: 'fresh',
    askedAt: at,
    ageMs,
    againAt: null,
    subscription: null,
    windows: [window],
    last: null,
    stale: true,
    keepMs: 600_000,
    markAt: 80,
    said: null,
    heard: { at, ageMs },
  } satisfies Quota;
};

/** The two windows of a plan signed in to, neither marked. */
const TWO_WINDOWS: Quota['windows'] = [
  { key: 'five_hour', label: '5-hour', usedPercentage: 38, resetsAt: null, reset: false, marked: false },
  { key: 'seven_day', label: 'week', usedPercentage: 86, resetsAt: null, reset: false, marked: false },
];

/** The machine bar at the foot of a window `width` wide, its reads seeded, her chat at rest. */
const drawn = ({ read, waiting, version, wall, quota, width = 960 }: Args) => (
  <QueryClientProvider
    client={seeded([
      [pauseQuery.queryKey, read],
      [frameRunsQuery(PATH).queryKey, openRuns(waiting)],
      ...(version === undefined ? [] : [[versionQuery.queryKey, version] as const]),
      ...(wall === undefined ? [] : [[wallQuery.queryKey, wall] as const]),
      ...(quota === undefined ? [] : [[quotaQuery.queryKey, quota] as const]),
    ])}
  >
    <NemiaChatProvider>
      <div style={{ width, '--frame-foot': '2rem' } as CSSProperties}>
        <MachineBar path={PATH} feed="open" />
      </div>
    </NemiaChatProvider>
  </QueryClientProvider>
);

/**
 * The machine bar, a story a state: every factory running, every factory paused, sessions running with no wall, the
 * version of an installed release, of its own tag and of another, and a quota read long ago. Its line is the kit's
 * `Pressable`, pressed whole to open the gauges; the pause beside it is the kit's text `Button`
 * (`PauseButton`'s own stories open its popover).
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

/** Sessions run with no wall: the mark stands between the line and the pause, and the line keeps its quota. */
export const Bare: Story = {
  args: { wall: BARE },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('link', { name: 'Bare: sessions run with no wall' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-quota-line]')).toBeVisible();
  },
};

/** The quota is old: its age stands beside the figure, in the line's own ink, and in the line's name. */
export const OldQuota: Story = {
  args: { quota: oldQuota() },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-quota-old]')).toHaveTextContent('· old 10h 22m');
    await expect(within(canvasElement).getByRole('button', { name: /, quota week 22%, old 10h 22m$/ })).toBeVisible();
  },
};

/** The same at 360 with a sign-in's two windows: both figures and the word `old` are read whole; the age gives way, whole in the name. */
export const OldQuotaTwoWindowsNarrow: Story = {
  args: { quota: { ...oldQuota(), windows: TWO_WINDOWS }, width: 360 },
  play: async ({ canvasElement }) => {
    const old = canvasElement.querySelector('[data-quota-old]')!;
    const text = [...old.childNodes].find((node) => node.textContent?.includes('old'))!;
    const word = document.createRange();
    word.setStart(text, text.textContent!.indexOf('old'));
    word.setEnd(text, text.textContent!.indexOf('old') + 'old'.length);
    const read = word.getBoundingClientRect();
    const box = old.getBoundingClientRect();
    await expect(read.right).toBeLessThanOrEqual(box.right);
    await expect(read.bottom).toBeLessThanOrEqual(box.bottom + 1);
    await expect(box.right).toBeLessThanOrEqual(old.closest('[data-gauges-button]')!.getBoundingClientRect().right);
    await expect(within(canvasElement).getByRole('button', { name: /, quota 5-hour 38% · week 86%, old 10h 22m$/ })).toBeVisible();
  },
};

/** The same at 360: the figure and its age are read whole, and the words before them give way. */
export const OldQuotaNarrow: Story = {
  args: { quota: oldQuota(), width: 360 },
  play: async ({ canvasElement }) => {
    const old = canvasElement.querySelector('[data-quota-old]')!;
    await expect(old).toHaveTextContent('· old 10h 22m');
    const words = document.createRange();
    words.selectNodeContents(old);
    await expect(words.getBoundingClientRect().width).toBeLessThanOrEqual(old.getBoundingClientRect().width);
    await expect(words.getBoundingClientRect().bottom).toBeLessThanOrEqual(old.getBoundingClientRect().bottom + 1);
    const line = canvasElement.querySelector('[data-gauges-button]')!.getBoundingClientRect();
    await expect(old.getBoundingClientRect().right).toBeLessThanOrEqual(line.right);
  },
};

/**
 * The tightest bar: 360 wide, in a narrow window that leaves room for the story's margins, every factory paused and sessions running
 * with no wall. The quota gives its place to the mark and stays in the line's name; the line's words, the mark and the pause each keep
 * room to be read, inside the bar.
 */
export const BareNarrow: Story = {
  args: { read: PAUSED, wall: BARE, width: 360 },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(408, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    const bar = canvasElement.querySelector('[data-machine-bar]')!;
    await waitFor(() => expect(within(canvasElement).getByText('Paused')).toBeVisible());
    await expect(within(canvasElement).getByRole('button', { name: /, quota / })).toBeVisible();
    await expect(bar.querySelector('[data-quota-line]')).not.toBeVisible();
    await expect(bar.querySelector('[data-gauges-button] .truncate')!.getBoundingClientRect().width).toBeGreaterThan(48);
    const mark = bar.querySelector('[data-wall-mark]')!.getBoundingClientRect();
    await expect(mark.left).toBeGreaterThanOrEqual(bar.querySelector('[data-gauges-button]')!.getBoundingClientRect().right);
    await expect(mark.right).toBeLessThanOrEqual(bar.querySelector('[data-pause]')!.getBoundingClientRect().left);
    await expect(bar.querySelector('[data-pause]')!.getBoundingClientRect().right).toBeLessThanOrEqual(bar.getBoundingClientRect().right);
  },
};
