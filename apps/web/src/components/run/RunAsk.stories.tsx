import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import { Button } from '@/components/ui/ds';
import { RunAsk } from './RunAsk';
import { runObjectQuery } from '@/lib/api/run';
import type { RunDetail } from '@/lib/runView';
import { clientFor, FAILED, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';
import { mayAll, severalOf } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { CODES, stepOf, tryOf } from '../../../.storybook/fixtures/steps';

/** The stories' client for `run`, the run object read as the page has it, which a fix is pressed against. */
const readBy = (run: RunDetail) => {
  const client = clientFor(run);
  client.setQueryData(runObjectQuery(run.id).queryKey, TARGET_RUNS.lgll);
  return client;
};

/** What a run asks of a person, in one frame: the gate's words and its one filled action. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunAsk',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' })), mayAll()],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={readBy(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunAsk run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A run at its gate: one frame, with Approve its one filled action. */
export const AtItsGate: Story = {
  args: { run: WAITS_ON_YOU, width: 640 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-run-ask]').length).toBe(1);
    await expect(canvasElement.querySelector('[data-run-ask-form] [data-gate-place="page"]')).not.toBeNull();
  },
};

/** A run torn down after its check failed, its files kept: the api names no step waiting on you, and still serves the check's fixes. */
const TORN_DOWN = {
  ...FAILED,
  waitingOnYou: [],
  pruned: { at: '2026-11-11T09:00:00.000Z', worktrees: [{ path: '/wf/worktrees/r-1/design', bytes: 48_000_000 }], artifacts: null },
  steps: FAILED.steps.map((step) => {
    const refused = tryOf(1, CODES.refused, true, null);
    const check = refused.check && { ...refused.check, blocker: severalOf({ run: FAILED.id, step: step.name }) };
    return { ...step, ...stepOf(CODES.refused, [{ ...refused, check }]), check, name: step.name };
  }),
} satisfies RunDetail;

/** A torn-down run still offers the fixes of its failed check. */
export const TornDown: Story = {
  args: { run: TORN_DOWN, width: 640 },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-run-ask]').length).toBe(1);
    await expect(canvasElement.querySelector('[data-run-ask-form]')).not.toBeNull();
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Check again' })).toBeEnabled());
    await expect(canvas.getAllByText('The pull request of this branch was closed.'), 'what stopped it is said once').toHaveLength(1);
    await expect(canvasElement.querySelector('[data-fix-commands]')).toHaveTextContent(' implement ');
  },
};

/** The run at its gate, sent back with a note: the try you asked for is not filed yet, so its step waits on nobody. */
const ASKED_FOR = {
  ...WAITS_ON_YOU,
  waitingOnYou: [],
  steps: WAITS_ON_YOU.steps.map(({ name }) => ({
    ...FAILED.steps[0],
    name,
    asked: { ...FAILED.steps[0].asked, try: 2 },
    pendingAsk: { act: 'retry', at: '2026-11-11T09:00:00.000Z' },
    note: 'Try once more.',
  })),
} as RunDetail;

/** The run at its gate, approved, the run not having picked the approval up yet. */
const APPROVED = {
  ...WAITS_ON_YOU,
  steps: WAITS_ON_YOU.steps.map((step) =>
    WAITS_ON_YOU.waitingOnYou.includes(step.name)
      ? { ...step, pendingAsk: { act: 'approve' as const, at: '2026-11-11T09:00:00.000Z' } }
      : step,
  ),
} satisfies RunDetail;

const ONE_AFTER_ANOTHER = [WAITS_ON_YOU, ASKED_FOR, WAITS_ON_YOU].map((run) => ({ run, client: clientFor(run) }));

/** The run's ask as it is read again, one state after another, at each press. */
function ReadAgain({ width }: { width: number }) {
  const [at, setAt] = useState(0);
  const { run, client } = ONE_AFTER_ANOTHER[at];
  return (
    <QueryClientProvider client={client}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }} className="space-y-4">
        <Button variant="outlined" size="xsmall" isDisabled={at === ONE_AFTER_ANOTHER.length - 1} onPress={() => setAt(at + 1)}>
          Read again
        </Button>
        <RunAsk run={run} />
      </div>
    </QueryClientProvider>
  );
}

/** A try you asked for no longer waits on you: the frame says so and announces nothing (`test/e2e/motion.test.ts`). */
export const AskedForAgain: Story = {
  args: { run: WAITS_ON_YOU, width: 640 },
  render: ({ width }) => <ReadAgain width={width} />,
};

/** The gate's place once its approval is sent: the step, its one word, and Approve greyed with the look's wait, which takes no press. */
export const Sent: Story = {
  args: { run: APPROVED, width: 640 },
  play: async ({ canvas, canvasElement }) => {
    const button = canvas.getByRole('button', { name: /^Approve .*, sent$/ });
    await expect(button).toBeDisabled();
    await expect(button.querySelector('[data-pending]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-gate-place]'), 'no gate left to press').toBeNull();
    await expect(canvas.getAllByRole('button')).toHaveLength(1);
  },
};

/** The same in a narrow column: its button under its words. */
export const SentNarrow: Story = {
  args: { run: APPROVED, width: 328 },
  play: async ({ canvas, canvasElement }) => {
    const button = canvas.getByRole('button', { name: /^Approve .*, sent$/ });
    await expect(button).toBeDisabled();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
