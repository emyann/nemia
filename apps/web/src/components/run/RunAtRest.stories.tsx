import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { RunAtRest } from './RunAtRest';
import { runLinesQuery, runObjectQuery, runTimelineQuery, stepToldQuery } from '@/lib/api/run';
import { stepsStamp, stepStamp } from '@/lib/lifecyclePath';
import type { RunDetail } from '@/lib/runView';
import { clientFor, ENDS_ON_ITS_CLOSEOUT, MERGED, WAITS_ON_YOU } from '../../../.storybook/fixtures/runPage';
import { holding } from '../../../.storybook/held';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { linesOf, NO_TIME, TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { saysReading } from '../../../.storybook/unread';

/** The panel beside a run's steps, drawing only what the record fills: what it made, what it sent, what each cap has spent. */
const meta: Meta<{ run: RunDetail; width: number }> = {
  title: 'Run/RunAtRest',
  tags: ['network'],
  parameters: {
    msw: [http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' }))],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={clientFor(run)}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunAtRest run={run} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Waits until the decision is read: it holds no files, so Changed goes. */
const decided = (canvasElement: HTMLElement) => waitFor(() => expect(canvasElement.querySelector('[data-at-rest="changed"]')).toBeNull());

/** A merged build: what it made, and each capped step's spend against its cap on a bar. */
export const MadeAndSpent: Story = {
  args: { run: MERGED, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="made"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-at-rest="spent"] [data-limit-bar]')).not.toBeNull();
    await decided(canvasElement);
  },
};

/** The merged build, its capped step having spent more than its cap. */
const OVERSPENT: RunDetail = {
  ...MERGED,
  steps: MERGED.steps.map((step) =>
    step.budget === null
      ? step
      : {
          ...step,
          spent: { usd: 23, measured: 1, unmeasured: 0, said: '$23.00' },
          budget: { usd: 20, said: '$20', of: '$23.00 of $20', over: true },
        },
  ),
};

/** A step past its cap: its bar runs over its tick, and its words are in the same failure hue. */
export const OverItsCap: Story = {
  args: { run: OVERSPENT, width: 360 },
  play: async ({ canvasElement }) => {
    const spent = canvasElement.querySelector<HTMLElement>('[data-at-rest="spent"]')!;
    const fill = spent.querySelector('[data-limit-bar="over"] [data-fill]')!;
    await expect(getComputedStyle(within(spent).getByText('$23.00 of $20')).color).toBe(getComputedStyle(fill).backgroundColor);
    await decided(canvasElement);
  },
};

/** An intake: only what it made, nothing sent and nothing changed. */
export const OnlyMade: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-at-rest="sent"]')).toBeNull();
    await decided(canvasElement);
  },
};

/** The decision held in `ChangedReading`. */
const decision = holding();

/** Its decision still read: Changed keeps its heading over the shape of its files. */
export const ChangedReading: Story = {
  args: { run: WAITS_ON_YOU, width: 360 },
  beforeEach: decision.beforeEach,
  parameters: {
    msw: [
      http.get('/api/runs/:runId/decision', async () => {
        await decision.wait();
        return HttpResponse.json({ nothing: 'its branch is already on its base' });
      }),
    ],
  },
  play: async (context) => {
    await saysReading('Reading files…')(context);
    await expect(within(context.canvasElement).getByRole('region', { name: 'Changed' })).toBeVisible();
    await decision.reached();
  },
};

/** Read the intent pressed, its step still read: the press says it is reading, takes no second press, and opens nothing yet. */
export const ReadingWhatWasMade: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  play: async ({ canvasElement }) => {
    const read = within(canvasElement).getByRole('button', { name: /Read the intent/ });
    await userEvent.click(read);
    await expect(read.querySelector('[data-pending]')).not.toBeNull();
    await userEvent.click(read);
    await expect(within(document.body).queryByRole('dialog')).toBeNull();
    await decided(canvasElement);
  },
};

/** The run of `ReadAfterTrouble` and its one step, as the api serves them. */
const MADE = ENDS_ON_ITS_CLOSEOUT.id;
const MADE_STEPS = TARGET_RUNS['1sw7'].status.steps.slice(0, 1).map((step) => ({ ...step, name: 'intake' }));

/** The step's second read held in `ReadAfterTrouble`, and whether its reads are refused. */
const readAgain = holding();
let refused = true;

/** The run read and its step not: a press alone asks for the step, tried again at once. */
const stepUnread = () => {
  const client = clientFor(ENDS_ON_ITS_CLOSEOUT);
  const run = TARGET_RUNS['1sw7'];
  client.removeQueries({ queryKey: ['runs', MADE, 'steps'] });
  client.setQueryData(runObjectQuery(MADE).queryKey, { ...run, status: { ...run.status, steps: MADE_STEPS } });
  client.setQueryData(runLinesQuery(MADE).queryKey, linesOf(MADE));
  client.setQueryData(runTimelineQuery(MADE, stepsStamp(MADE_STEPS)).queryKey, NO_TIME);
  for (const step of MADE_STEPS) client.setQueryData(stepToldQuery(MADE, step.name, stepStamp(step)).queryKey, null);
  client.setQueryDefaults(['runs', MADE, 'steps'], { enabled: true, retryDelay: 0 });
  return client;
};

/** Read the intent, its step's read refused: said under the press, which is ready again, and a second press reads again. */
export const ReadAfterTrouble: Story = {
  args: { run: ENDS_ON_ITS_CLOSEOUT, width: 360 },
  beforeEach: () => {
    refused = true;
    return readAgain.letGo;
  },
  parameters: {
    msw: [
      http.get('/api/runs/:runId/decision', () => HttpResponse.json({ nothing: 'its branch is already on its base' })),
      http.get('/api/runs/:runId/steps/:step', async () => {
        if (!refused) await readAgain.wait();
        return HttpResponse.json(refusal(500, 'the step could not be read'), { status: 500 });
      }),
    ],
  },
  render: ({ run, width }) => (
    <QueryClientProvider client={stepUnread()}>
      <div style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunAtRest run={run} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const read = within(canvasElement).getByRole('button', { name: /Read the intent/ });
    await userEvent.click(read);
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).toHaveTextContent('the intent'));
    await expect(read.querySelector('[data-pending]')).toBeNull();
    refused = false;
    await userEvent.click(read);
    await readAgain.reached();
    await expect(read.querySelector('[data-pending]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-read-trouble]')).toBeNull();
    await decided(canvasElement);
  },
};
