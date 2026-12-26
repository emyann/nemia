import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { Answer } from '@/lib/asks';
import { OFFERS } from '@/lib/words';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { SendBackRow } from './SendBackRow';

/** A send-back, as a run's page offers one. */
type Offer = Extract<Answer, { case: 'send-back' }>;

/** A step past the loop `review` closes, failed on a condition whose writer says what was tried. */
const FAILED: Offer = {
  step: 'publish',
  case: 'send-back',
  blocking: [],
  kind: 'retry',
  loop: 'review',
  said: 'tests: failed at 0a1b2c3d4e5f: unit, pages (https://ci.example.com/builds/4821). The work was sent back twice: once for a conflict, once for a failed build.',
};

/** What the api was asked, each ask's action and body in order. */
const asked: { action: string; body: unknown }[] = [];

/** The api's answer to an ask: held, so a play reads what was sent. */
const held = (action: string) =>
  http.post(`/api/namespaces/:namespace/runs/:name/${action}`, async ({ request }) => {
    asked.push({ action: action.split('/').at(-1) ?? '', body: await request.json() });
    return delay('infinite');
  });

/**
 * A step that failed past a loop, offered its work sent back or its check run again, at a narrow and a wide width. Nothing moves but the
 * press: the row is swapped for what was asked once the api has it.
 */
const meta: Meta<{ offer: Offer; width: number }> = {
  tags: ['network'],
  title: 'Run/SendBack',
  args: { offer: FAILED, width: 960 },
  parameters: {
    msw: [http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])), held('refresh'), held('steps/:step/retry')],
  },
  render: ({ offer, width }) => (
    <ul style={{ width, maxWidth: '100%' }}>
      <SendBackRow runId="kit-parts-1sw7" offer={offer} />
    </ul>
  ),
};
export default meta;

type Story = StoryObj<{ offer: Offer; width: number }>;

const words = OFFERS['send-back'];

/** Wide: the buttons side by side. What is written goes back with the work, to the loop. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByRole('link')).toHaveAttribute('href', 'https://ci.example.com/builds/4821');
    await userEvent.type(page.getByRole('textbox', { name: words.field() }), 'Pin the clock in the pages test.');
    await userEvent.click(page.getByRole('button', { name: words.button }));
    await waitFor(() =>
      expect(asked.at(-1)).toEqual({
        action: 'refresh',
        body: { base: true, step: 'review', message: 'Pin the clock in the pages test.' },
      }),
    );
    await waitFor(() => expect(page.getByRole('button', { name: 'Asking…' })).toHaveAttribute('aria-disabled', 'true'));
  },
};

/** Narrow: the words wrap and the buttons stack. With nothing written, the failure's own words go back. */
export const Narrow: Story = {
  args: { width: 320 },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const [back, again] = [page.getByRole('button', { name: words.button }), page.getByRole('button', { name: words.again })];
    await expect(again.getBoundingClientRect().top).toBeGreaterThanOrEqual(back.getBoundingClientRect().bottom);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await userEvent.click(back);
    await waitFor(() => expect(asked.at(-1)).toEqual({ action: 'refresh', body: { base: true, step: 'review', message: FAILED.said } }));
  },
};

/** Its check run again, which sends nothing written. */
export const CheckAgain: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('button', { name: words.again }));
    await waitFor(() => expect(asked.at(-1)).toEqual({ action: 'retry', body: { mode: 'recheck' } }));
  },
};
