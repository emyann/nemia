import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Answer } from '@/lib/asks';
import { OFFERS } from '@/lib/words';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { RaiseRow } from './Raise';

/** A raise, as the gate's Decide section offers one. */
type Offer = Extract<Answer, { case: 'raise' }>;

/** A step that signed off blocked past its budget. */
const OVER: Offer = {
  step: 'implement',
  case: 'raise',
  message: 'over budget $4.25 of $3',
  needs: 'Which of the two layouts?',
  questions: [],
  above: 4.25,
  said: '$4.25',
};

/** What the api was asked to try again with, each ask's body in order. */
const asked: unknown[] = [];

/**
 * A step that signed off blocked past its budget, answered with the raise of its cap. The api holds each ask unanswered, so a play reads
 * what was sent.
 */
const meta: Meta<{ offer: Offer }> = {
  tags: ['network'],
  title: 'Run/Raise',
  args: { offer: OVER },
  parameters: {
    msw: [
      http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])),
      http.post('/api/namespaces/:namespace/runs/:name/steps/:step/retry', async ({ request }) => {
        asked.push(await request.json());
        return delay('infinite');
      }),
    ],
  },
  render: ({ offer }) => (
    <ul style={{ maxWidth: 640 }}>
      <RaiseRow runId="kit-parts-1sw7" offer={offer} />
    </ul>
  ),
};
export default meta;

type Story = StoryObj<{ offer: Offer }>;

/** The box at $5.00; an answer, a cap typed with its cents and Enter ask with both, as typed. */
export const Over: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const field = page.getByRole('textbox', { name: 'The cap to raise implement to, in dollars' });
    await expect(field).toHaveValue('$5.00');
    await userEvent.type(page.getByRole('textbox', { name: OFFERS.answer.field('implement') }), 'The second');
    await userEvent.clear(field);
    await userEvent.type(field, '7.25{Enter}');
    await waitFor(() =>
      expect(asked.at(-1)).toMatchObject({ mode: 'continue', budget: 7.25, message: 'The second', decided: { how: 'own' } }),
    );
    await waitFor(() => expect(page.getByRole('button', { name: 'Asking…' })).toHaveAttribute('aria-disabled', 'true'));
  },
};
