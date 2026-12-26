import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, within } from 'storybook/test';
import { openRunsQuery } from '@/lib/api/runs';
import { WaitingBar } from './WaitingBar';
import { DRAWN_RUNS } from '../../../.storybook/fixtures/sidebar';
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
