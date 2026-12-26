import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { runObjectQuery } from '@/lib/api/run';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll, PARENT } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { WaitFixes } from '../gate/StepFixes';
import { RunWait } from './RunWait';

/** The run that waits. */
const RUN = TARGET_RUNS['1sw7'];

/** Its wait on a run that failed. */
const WAIT = {
  runs: [{ run: 'make-the-floor-clear-9k2d', missing: false, cancelledAt: null, failed: true }],
  word: 'waiting on make-the-floor-clear-9k2d (failed)',
  message: null,
  blockers: [PARENT],
  waitingOnYou: true,
};

/** A run's wait on another that never succeeds without a person: why, and the fixes of it to press. */
const meta: Meta<{ width: number }> = {
  title: 'Run/RunWait',
  tags: ['network'],
  args: { width: 1000 },
  parameters: { msw: [mayAll(), http.get('/api/runs/:name', () => HttpResponse.json(RUN))] },
  render: ({ width }) => (
    <QueryClientProvider client={seeded([[runObjectQuery(RUN.metadata.name).queryKey, RUN]])}>
      <div style={{ width }}>
        <RunWait label="Waiting on runs" wait={WAIT}>
          <WaitFixes runId={RUN.metadata.name} of="waiting" wait={WAIT} />
        </RunWait>
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<{ width: number }>;

/** The run it waits on failed. */
export const FailedParent: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Try the failed run again' })).toBeEnabled());
    await expect(within(canvasElement).getByRole('link', { name: 'make-the-floor-clear-9k2d' })).toBeVisible();
  },
};

/** The same in a phone's column. */
export const FailedParentNarrow: Story = { args: { width: 360 }, play: FailedParent.play! };
