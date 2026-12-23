import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { runViewOf } from '@/lib/api/judged';
import { RunClock, RunCost, RunMemory } from './RunFigures';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { heldAt } from '../../../.storybook/fixtures/inUse';

/** The instant the stories' answer was read at. */
const AS_OF = new Date('2026-11-15T18:00:00.000Z');

/** 1sw7 as the list carries it, no breakdown of its clock read. */
const listed = () => ({ ...runViewOf(TARGET_RUNS['1sw7']), wallMs: 0, finishedAt: null, clock: null });

/**
 * A run's clock, cost and memory, as the runs tables and the run part say them: each a button over its breakdown, or plain
 * words without one.
 */
const meta: Meta = { title: 'Look/RunFigures' };
export default meta;

const ROW = { display: 'flex', alignItems: 'center', gap: 32, padding: 24 } as const;

/** The clock, with no breakdown to open, and the cost with no tokens: plain words that take no focus. */
export const Plain: StoryObj<typeof RunClock> = {
  args: { run: listed(), asOf: AS_OF, finished: false },
  render: (args) => (
    <div style={ROW}>
      <RunClock {...args} />
      <RunCost run={{ ...listed(), tokens: null }} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryAllByRole('button')).toHaveLength(0);
    await expect(within(canvasElement).getByText('$4.12')).toBeVisible();
  },
};

/** The clock smaller, as a card at md draws it. */
export const Small: StoryObj<typeof RunClock> = {
  args: { run: listed(), asOf: AS_OF, finished: false, className: 'text-body-small' },
  render: (args) => (
    <div style={ROW}>
      <RunClock {...args} />
    </div>
  ),
};

/**
 * The memory the session at work holds, plain ink, its breakdown on focus: what it asked, its limit and its CPU. Closed again before the
 * picture for now: the tooltip closes by itself where the page's font arrives after it opened, so the picture caught it open or closed.
 * Its open picture comes back with the tooltip's fix (`HeldTooltip`).
 */
export const Memory: StoryObj<typeof RunMemory> = {
  args: { run: { steps: [heldAt('within')] } },
  render: (args) => (
    <div style={{ ...ROW, minHeight: 200, alignItems: 'flex-start' }}>
      <RunMemory {...args} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getByRole('button', { name: 'Memory 3.1Gi' })).toHaveFocus();
    const opened = await within(document.body).findByRole('tooltip');
    await expect([...opened.querySelectorAll('[data-breakdown-row]')].map((row) => row.textContent)).toEqual([
      'In use3.1Gi',
      'Asked4Gi',
      'Limit7.6Gi',
      'CPU1.4 cores',
    ]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('tooltip')).toBeNull());
  },
};

/** A session from 90% of its limit: failure's ink, and the limit named. */
export const MemoryNearItsLimit: StoryObj<typeof RunMemory> = {
  args: { run: { steps: [heldAt('near')] } },
  render: (args) => (
    <div style={ROW}>
      <RunMemory {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('7.3Gi of 7.6Gi')).toBeVisible();
    await expect(canvasElement.querySelector('[data-memory]')).toHaveAttribute('data-memory', 'near');
  },
};
