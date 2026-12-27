import type { CSSProperties } from 'react';
import { AsksHer } from '../../../.storybook/asksHer';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import {
  CHECKED_ROW,
  FIRST_ROW,
  statsStepsEmpty,
  statsStepsHandlers,
  statsStepsSessionsOnly,
  statsStepsWeek,
} from '../../../.storybook/fixtures/statsSteps';
import { StatsSteps } from './StatsSteps';

/** The room of a board at 1440 pixels with the rail open. */
const WIDE: CSSProperties = { width: 1136 };

/** The room of a narrow column. */
const NARROW: CSSProperties = { width: 360 };

/**
 * The Steps tab of a factory's Stats page, its read answered by MSW over a typed fixture: a week at the board's width and in a narrow
 * column, a range that counted nothing, and a read still out. The selected row is the address's `row`.
 */
const meta: Meta<typeof StatsSteps> = {
  title: 'Pages/StatsSteps',
  component: StatsSteps,
  args: { factory: 'nemia', range: 7, span: { from: '2026-12-05', to: '2026-12-11' }, row: undefined },
  tags: ['network'],
  parameters: { msw: { handlers: statsStepsHandlers(statsStepsWeek) } },
  decorators: [
    (Story) => (
      <AsksHer>
        <Story />
      </AsksHer>
    ),
    (Story, { parameters }) => (
      <div className="@container/page" style={parameters.room as CSSProperties}>
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof StatsSteps>;

/** The loaded tab in `canvas`. */
const loaded = (canvas: HTMLElement) =>
  waitFor(() => expect(canvas.querySelector('[data-stats-steps-tab]:not([data-stats-steps-tab="reading"])')).not.toBeNull(), {
    timeout: 5000,
  });

/** The card of the long-lived sessions in `canvas`. */
const sessionsOf = (canvas: HTMLElement) => canvas.querySelector('[data-stats-sessions]') as HTMLElement;

/** A week at 1440 pixels: the table with the panel beside it, the first step selected, the two charts under the table and the long-lived
 * sessions' card after them, without the one whose memory in use was not measured. */
export const Week: Story = {
  parameters: { room: WIDE },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelectorAll('[data-stats-step-row]')).toHaveLength(6);
    await expect(canvasElement.querySelector(`[data-stats-step-row="${FIRST_ROW}"]`)?.getAttribute('aria-selected')).toBe('true');
    await expect(
      within(canvasElement.querySelector('[data-stats-panel]') as HTMLElement).getByRole('heading', { name: 'intake' }),
    ).toBeVisible();
    await expect(within(canvasElement).getByRole('button', { name: 'Ask Nemia' })).toBeEnabled();
    await expect(canvasElement.querySelectorAll('[data-rule-bar]')).toHaveLength(13);
    await expect(within(sessionsOf(canvasElement)).getByText('922Mi · peak 1.6Gi')).toBeVisible();
  },
};

/** The same week in a narrow column (360 px) on the implement step: the panel stacks under the table, which scrolls inside its own box. */
export const Narrow: Story = {
  args: { row: CHECKED_ROW },
  parameters: { room: NARROW },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const panel = canvasElement.querySelector('[data-stats-panel]') as HTMLElement;
    await expect(canvasElement.querySelector(`[data-stats-step-row="${CHECKED_ROW}"]`)?.getAttribute('aria-selected')).toBe('true');
    await expect(within(panel).getByRole('heading', { name: 'implement' })).toBeVisible();
    await expect(within(panel).getByText('local check · build')).toBeVisible();
    await expect(within(panel).getByText('41 times, 26 runs')).toBeVisible();
    const box = canvasElement.querySelector('[data-table-box]') as HTMLElement;
    await expect(panel.getBoundingClientRect().top).toBeGreaterThan(box.getBoundingClientRect().bottom);
    await expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
    const root = canvasElement.querySelector('[data-stats-steps-tab]') as HTMLElement;
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const long = within(sessionsOf(canvasElement)).getByTitle('watch-the-continuous-integration');
    await expect(long.scrollWidth).toBeGreaterThan(long.clientWidth);
  },
};

/** A range that counted nothing: one line, and no panel. */
export const NothingCounted: Story = {
  parameters: { room: WIDE, msw: { handlers: statsStepsHandlers(statsStepsEmpty) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(within(canvasElement).getByText('No step ran this week.')).toBeVisible();
    await expect(canvasElement.querySelector('[data-stats-panel]')).toBeNull();
  },
};

/** A range in which no step ran: the long-lived sessions' card under the line that says so. */
export const SessionsAlone: Story = {
  parameters: { room: WIDE, msw: { handlers: statsStepsHandlers(statsStepsSessionsOnly) } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(within(canvasElement).getByText('No step ran this week.')).toBeVisible();
    await expect(within(sessionsOf(canvasElement)).getByText('nemia')).toBeVisible();
  },
};

/** The read still out: the shapes of the table, the two cards and the panel. */
export const Reading: Story = {
  parameters: { room: WIDE, msw: { handlers: statsStepsHandlers('out') } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-stats-steps-tab="reading"]')).not.toBeNull();
  },
};
