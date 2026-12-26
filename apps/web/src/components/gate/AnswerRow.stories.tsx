import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import type { Answer } from '@/lib/asks';
import { runObjectQuery } from '@/lib/api/run';
import { OFFERS } from '@/lib/words';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { ASKED, mayAll } from '../../../.storybook/fixtures/remedies';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { AnswerRow } from './Decide';

/** The run the step is of. */
const RUN = TARGET_RUNS['1sw7'];

/** The step that asks, after its check refused and with nothing changed since: its check to run again, and its question. */
const OFFER: Answer = {
  step: RUN.status.steps[0].name,
  case: 'answer',
  needs: 'The check needs a database. Which one?',
  questions: [],
  blocking: [{ check: null, try: 1, blocker: ASKED }],
};

/** What a story draws: the answer to a step, in a column of this width. */
type Args = { width: number };

/** What one step waiting on a person is answered with. */
const meta: Meta<Args> = {
  title: 'Run/AnswerRow',
  tags: ['network'],
  args: { width: 1000 },
  parameters: { msw: [mayAll(), http.get('/api/runs/:name', () => HttpResponse.json(RUN))] },
  render: ({ width }) => (
    <QueryClientProvider client={seeded([[runObjectQuery(RUN.metadata.name).queryKey, RUN]])}>
      <ul className="space-y-3" style={{ width }}>
        <AnswerRow runId={RUN.metadata.name} offer={OFFER} />
      </ul>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** A question asked after a refused check: the check to press, then the answer. */
export const CheckOrAnswer: Story = {
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await waitFor(() => expect(row.getByRole('button', { name: ASKED.remedies[0].name })).toBeEnabled());
    await expect(row.getByRole('textbox', { name: OFFERS.answer.field(OFFER.step) })).toBeVisible();
  },
};

/** The same in a phone's column. */
export const CheckOrAnswerNarrow: Story = { args: { width: 360 }, play: CheckOrAnswer.play! };
