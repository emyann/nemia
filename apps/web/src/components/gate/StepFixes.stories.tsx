import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { runViewOf } from '@/lib/api/judged';
import { runObjectQuery } from '@/lib/api/run';
import { blockingOf } from '@/lib/blocking';
import type { Blocker, Run } from 'objects';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { DENIED, HINT, mayAll, OPEN, ROUNDS, SEVERAL } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { settled } from '../../../.storybook/play';
import { StepFixes } from './StepFixes';

/** The run the step is of. */
const RUN = TARGET_RUNS['1sw7'];

/** How many writes were asked. */
const asked = { count: 0 };

/** Counts a write asked of the api. */
const sent = http.post('/api/namespaces/:namespace/runs/:name/*', () => {
  asked.count += 1;
  return HttpResponse.json({});
});

/** What a story draws: what stops the step, in a column of this width. */
type Args = { width: number; blocker: Blocker };

/** A stopped step's row: the api's fixes of what stopped it, and no other press. */
const meta: Meta<Args> = {
  title: 'Run/StepFixes',
  tags: ['network'],
  args: { width: 1000, blocker: SEVERAL },
  parameters: {
    msw: [mayAll(), http.get('/api/runs/:name', () => HttpResponse.json(RUN)), sent],
  },
  beforeEach: () => {
    asked.count = 0;
  },
  render: ({ width, blocker }) => (
    <QueryClientProvider client={seeded([[runObjectQuery(RUN.metadata.name).queryKey, RUN]])}>
      <ul style={{ width }}>
        <StepFixes runId={RUN.metadata.name} step={RUN.status.steps[0].name} blocking={[{ check: null, try: 1, blocker }]} />
      </ul>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** At rest: each fix in sight, the first recommended. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await waitFor(() => expect(row.getByRole('button', { name: 'Check again' })).toBeEnabled());
  },
};

/** The same in a phone's column. */
export const Narrow: Story = { args: { width: 360 }, play: Wide.play! };

/** A session refused a call: another try to press, and the words that allow the call. */
export const RefusedCall: Story = {
  args: { blocker: DENIED },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await waitFor(() => expect(row.getByRole('button', { name: 'Try again in a new session' })).toBeEnabled());
    await expect(row.getByText(/start the run again/)).toBeVisible();
  },
};

/** The same in a phone's column. */
export const RefusedCallNarrow: Story = { args: { width: 360, blocker: DENIED }, play: RefusedCall.play! };

/** Past its budget: the amount is asked before the press. */
export const Budget: Story = {
  args: { blocker: OPEN },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByRole('textbox')).toBeVisible());
    await settled(canvasElement);
  },
};

/** The same in a phone's column. */
export const BudgetNarrow: Story = { args: { width: 360, blocker: OPEN }, play: Budget.play! };

/** A loop out of rounds: another round, or its work accepted with a reason. */
export const OutOfRounds: Story = {
  args: { blocker: ROUNDS },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await waitFor(() => expect(row.getByRole('button', { name: 'Go round once more' })).toBeEnabled());
    await expect(row.getByRole('textbox')).toBeVisible();
  },
};

/** The same in a phone's column. */
export const OutOfRoundsNarrow: Story = { args: { width: 360, blocker: ROUNDS }, play: OutOfRounds.play! };

/** The run, its first step stopped by `blocker`. */
const stoppedBy = (blocker: Blocker) => {
  const [first, ...rest] = RUN.status.steps;
  return { ...RUN, status: { ...RUN.status, steps: [{ ...first, blocker }, ...rest] } } satisfies Run as Run;
};

/** The fixes of the first step of the run as the page reads it now. */
function AsRead() {
  const { data } = useQuery(runObjectQuery(RUN.metadata.name));
  if (!data) return null;
  const [step] = runViewOf(data).steps;
  return <StepFixes runId={RUN.metadata.name} step={step.name} blocking={blockingOf(step)} />;
}

/** The step moved on since the page was read: a press reads the run again, sends nothing, and what stops it now takes the fix's place. */
export const MovedOn: Story = {
  parameters: { msw: { handlers: [http.get('/api/runs/:name', () => HttpResponse.json(stoppedBy(HINT))), mayAll(), sent] } },
  render: ({ width, blocker }) => (
    <QueryClientProvider client={seeded([[runObjectQuery(RUN.metadata.name).queryKey, stoppedBy(blocker)]])}>
      <ul style={{ width }}>
        <AsRead />
      </ul>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const button = await within(canvasElement).findByRole('button', { name: 'Check again' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(within(canvasElement).getByText(HINT.message)).toBeVisible());
    await expect(within(canvasElement).queryByText(SEVERAL.message)).toBeNull();
    await expect(asked.count).toBe(0);
    await settled(canvasElement);
  },
};
