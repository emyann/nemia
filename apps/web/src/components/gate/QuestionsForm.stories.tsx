import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Answer } from '@/lib/asks';
import { OFFERS } from '@/lib/words';
import { KEEP, TOLD } from 'ui/stories/questions';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { QuestionsForm } from './QuestionsForm';

/** A step that signed off blocked, as the run's answers offer it. */
type Offer = Extract<Answer, { case: 'answer' }>;

const BLOCKED: Offer = { step: 'implement', case: 'answer', needs: 'What to keep.', questions: [KEEP, TOLD] };

/** What the api was asked to try again with, each ask's body in order. */
const asked: unknown[] = [];

/** The questions of a blocked step, answered under it. The api holds each ask unanswered, so a play reads what was sent. */
const meta: Meta<{ offer: Offer; width: number }> = {
  tags: ['network'],
  title: 'Run/QuestionsForm',
  args: { offer: BLOCKED, width: 720 },
  parameters: {
    msw: [
      http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])),
      http.post('/api/namespaces/:namespace/runs/:name/steps/:step/retry', async ({ request }) => {
        asked.push(await request.json());
        return delay('infinite');
      }),
    ],
  },
  render: ({ offer, width }) => (
    <ul style={{ width, maxWidth: '100%' }}>
      <QuestionsForm runId="kit-parts-1sw7" offer={offer} />
    </ul>
  ),
};
export default meta;

type Story = StoryObj<{ offer: Offer; width: number }>;

/** Nothing chosen yet: the button waits for each question. */
export const Blocked: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll('input:checked').length, 'only how to try again is chosen').toBe(1);
    await expect(canvas.getByRole('button', { name: OFFERS.answer.button })).toBeDisabled();
  },
};

/** The same in a phone's column: nothing scrolls sideways. */
export const Narrow: Story = {
  args: { width: 312 },
  play: async ({ canvasElement }) => {
    const list = canvasElement.querySelector('ul')!;
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
  },
};

/** Its picks taken by one press, which the answer sends. */
export const Recommended: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Use recommended' }));
    await userEvent.click(page.getByRole('button', { name: OFFERS.answer.button }));
    await waitFor(() =>
      expect(asked.at(-1)).toMatchObject({
        mode: 'continue',
        decided: { how: 'own' },
        answers: [
          { question: KEEP.title, chose: ['Its closeouts'] },
          { question: TOLD.title, chose: ['The run page', 'The feed'] },
        ],
      }),
    );
  },
};
