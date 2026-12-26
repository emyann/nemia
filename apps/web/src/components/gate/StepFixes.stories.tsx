import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { runObjectQuery } from '@/lib/api/run';
import type { Answer } from '@/lib/asks';
import { FIXES } from '@/lib/words';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll, SEVERAL } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { settled } from '../../../.storybook/play';
import { AnswerRow } from './Decide';

/** The run the step is of. */
const RUN = TARGET_RUNS['1sw7'];

/** A step a check stopped, offered another try. */
const STOPPED: Answer = {
  step: RUN.status.steps[0].name,
  case: 'try-again',
  kind: 'retry',
  recheck: true,
  unfinished: false,
  blocking: [{ check: 'turn', try: 1, blocker: SEVERAL }],
};

/** How many writes were asked. */
const asked = { count: 0 };

/** A stopped step's row: the fixes of what stopped it, and under them, folded, the page's own ways to answer it. */
const meta: Meta<{ width: number }> = {
  title: 'Run/StepFixes',
  tags: ['network'],
  args: { width: 1000 },
  parameters: {
    msw: [
      mayAll(),
      http.get('/api/runs/:name', () => HttpResponse.json(RUN)),
      http.post('/api/namespaces/:namespace/runs/:name/*', () => {
        asked.count += 1;
        return HttpResponse.json({});
      }),
    ],
  },
  beforeEach: () => {
    asked.count = 0;
  },
  render: ({ width }) => (
    <QueryClientProvider client={seeded([[runObjectQuery(RUN.metadata.name).queryKey, RUN]])}>
      <ul style={{ width }}>
        <AnswerRow runId={RUN.metadata.name} offer={STOPPED} line="" />
      </ul>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<{ width: number }>;

/** At rest: the fixes in sight, the other ways closed. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await waitFor(() => expect(row.getByRole('button', { name: 'Check again' })).toBeEnabled());
    await expect(row.queryByRole('button', { name: 'Try again' })).toBeNull();
  },
};

/** The same in a phone's column. */
export const Narrow: Story = { args: { width: 360 }, play: Wide.play! };

/** The other ways open: a message to the next try and a new session, and no second button that checks again. */
export const OtherWays: Story = {
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await userEvent.click(await row.findByText(FIXES.otherWay));
    await waitFor(() => expect(canvasElement.querySelector('[data-offer="try-again"]')).toBeVisible());
    await expect(row.queryByRole('radio', { name: /recheck/i })).toBeNull();
    await settled(canvasElement);
  },
};

/** The step moved on since the page was read: a press reads the run again, finds no such fix, and sends nothing. */
export const MovedOn: Story = {
  play: async ({ canvasElement }) => {
    const button = await within(canvasElement).findByRole('button', { name: 'Check again' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    await expect(asked.count).toBe(0);
    await settled(canvasElement);
  },
};
