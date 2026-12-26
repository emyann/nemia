import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, waitFor, within } from 'storybook/test';
import { openRunsQuery } from '@/lib/api/runs';
import { WaitingBar } from './WaitingBar';
import { DRAWN_RUNS, stopped } from '../../../.storybook/fixtures/sidebar';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { tabTo } from '../../../.storybook/play';
import { saysReading, Unread } from '../../../.storybook/unread';

/** The bar of what waits on you in every factory: here while the runs are read, the shape of its rows. */
const meta: Meta<typeof WaitingBar> = {
  title: 'Run/WaitingBar',
  component: WaitingBar,
  args: {},
  render: () => (
    <Unread>
      <div style={{ width: 420 }}>
        <WaitingBar />
      </div>
    </Unread>
  ),
};
export default meta;

/** The runs still read. */
export const Reading: StoryObj<typeof meta> = {
  play: saysReading('Reading the runs…'),
};

/** Three runs wait on you: tabbing to the first row rings it as the kit does, an outline and no box-shadow. */
export const Waiting: StoryObj<typeof meta> = {
  render: () => (
    <QueryClientProvider client={seeded([[openRunsQuery().queryKey, DRAWN_RUNS]])}>
      <div style={{ width: 420 }}>
        <WaitingBar />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await within(canvasElement).findAllByRole('link');
    await tabTo(userEvent, 'waitingRun');
    const row = document.activeElement as HTMLElement;
    await expect(getComputedStyle(row).outlineStyle).toBe('solid');
    await expect(getComputedStyle(row).boxShadow).toBe('none');
  },
};

/** The first run's answers sent and not picked up yet, the others still waiting. */
const [FIRST, ...OTHERS] = DRAWN_RUNS.waiting;
const ONE_SENT = {
  ...DRAWN_RUNS,
  waiting: [
    'steps' in FIRST
      ? {
          ...FIRST,
          steps: FIRST.steps.map((step) =>
            FIRST.waitingOnYou.includes(step.name)
              ? { ...step, pendingAsk: { act: 'approve' as const, at: '2026-12-25T10:00:00.000Z' } }
              : step,
          ),
        }
      : FIRST,
    ...OTHERS,
  ],
};

/** A run whose answer is sent says so, with the look's wait and no yellow, beside those that still wait. */
export const Sent: StoryObj<typeof meta> = {
  render: () => (
    <QueryClientProvider client={seeded([[openRunsQuery().queryKey, ONE_SENT]])}>
      <div style={{ width: 328 }}>
        <WaitingBar />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findAllByRole('link');
    const sent = canvasElement.querySelectorAll('[data-sent]');
    await expect(sent).toHaveLength(1);
    await expect(sent[0].closest('[data-wait-edge]'), 'no yellow edge').toBeNull();
    await expect(canvasElement.querySelectorAll('[data-waits-for]')).toHaveLength(ONE_SENT.waiting.length - 1);
  },
};

/** What stops the run of `Blocked`, longer than its two lines. */
const STOPPED = ['Two jobs failed on the commit that was pushed.', '', 'test: a total of no lines is 0', 'types: total.ts, 14:3'].join(
  '\n',
);

/** A run stopped by a check says why under its link, with the fix's name: the link opens at that step, and the fold is no part of it. */
export const Blocked: StoryObj<typeof meta> = {
  render: () => (
    <QueryClientProvider
      client={seeded([
        [openRunsQuery().queryKey, { ...DRAWN_RUNS, waiting: [stopped('s-1', 'nemia', STOPPED, 'Check again'), ...DRAWN_RUNS.waiting] }],
      ])}
    >
      <div style={{ width: 328 }}>
        <WaitingBar />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const link = (await within(canvasElement).findAllByRole('link')).find((one) => one.dataset.waitingRun === 's-1')!;
    await expect(link).toHaveAttribute('href', '/runs/s-1#step-review');
    const press = await within(canvasElement).findByRole('button', { name: 'Read more' });
    await expect(link.contains(press)).toBe(false);
    await userEvent.click(press);
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Show less' })).toBeVisible());
    await expect(canvasElement.querySelector('[data-fix]')).toHaveTextContent('Fix: Check again');
  },
};
