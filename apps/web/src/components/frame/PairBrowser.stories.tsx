import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { PairingAsked, PairingClaimed } from 'objects';
import { PairBrowser } from './PairBrowser';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** The room the part is drawn in, in pixels: a token page's column. */
type Args = { width: number };

/** The pairing the api answers the ask with. */
const ASKED: PairingAsked = { id: 'p-1', code: 'K7QM-3XRP', secret: 's-1', expiresAt: '2026-11-17T15:10:00.000Z' };

/** A claim the person has not approved yet. */
const WAITING: PairingClaimed = { phase: 'waiting' };

/** The kit's outlined button that pairs this browser, a story a state: offered, and pressed, its code waiting on the approval. */
const meta: Meta<Args> = {
  title: 'Frame/PairBrowser',
  args: { width: 448 },
  render: ({ width }) => (
    <div style={{ width }}>
      <PairBrowser />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** Offered: Pair browser, with its icon. */
export const Offered: Story = {
  tags: ['network'],
  parameters: { msw: [http.post('/api/pairings', async () => delay('infinite'))] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Pair browser' })).toBeEnabled();
  },
};

/** Pressed while the api is asked: Asking…, the press off until it answers. */
export const Asking: Story = {
  tags: ['network'],
  parameters: { msw: [http.post('/api/pairings', async () => delay('infinite'))] },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pair browser' }));
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Asking…' })).toHaveAttribute('aria-disabled', 'true'));
  },
};

/** Asked: the code the person approves, large, waiting on the approval. */
export const Waiting: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/pairings', () => HttpResponse.json(ASKED, { status: 201 })),
      http.post('/api/pairings/:id/claim', () => HttpResponse.json(WAITING)),
    ],
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pair browser' }));
    await waitFor(() => expect(within(canvasElement).getByText('K7QM-3XRP')).toBeVisible());
    await waitFor(() => expect(within(canvasElement).getByText('Waiting for approval…')).toBeVisible());
    await expect(canvasElement.querySelector('[data-pair-said] [data-pending]')).not.toBeNull();
  },
};

/** The press that pairs this browser, once the api has answered the ask. */
const pressed = async (canvasElement: HTMLElement) => {
  await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pair browser' }));
};

/** The claim failed after the ask: the browser cannot sign in, the api's words, and the press to pair again. */
export const ClaimFailed: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/pairings', () => HttpResponse.json(ASKED, { status: 201 })),
      http.post('/api/pairings/:id/claim', () => HttpResponse.json(refusal(500, 'The claim could not be read.'), { status: 500 })),
    ],
  },
  play: async ({ canvasElement }) => {
    await pressed(canvasElement);
    const view = within(canvasElement);
    await waitFor(() => expect(view.getByRole('alert')).toHaveTextContent('Could not sign in; pair again'));
    await expect(view.queryByText('Waiting for approval…')).toBeNull();
    await expect(view.getByRole('button', { name: 'Pair browser' })).toBeEnabled();
  },
};

/** The claim answered a token, but the api refused to keep it: never "Approved" beside the error, and the press to pair again. */
export const NotKept: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/pairings', () => HttpResponse.json(ASKED, { status: 201 })),
      http.post('/api/pairings/:id/claim', () => HttpResponse.json({ phase: 'claimed', token: 't-1', name: 'board-test' })),
      http.post('/api/session', () => HttpResponse.json(refusal(500, 'The session could not be kept.'), { status: 500 })),
    ],
  },
  play: async ({ canvasElement }) => {
    await pressed(canvasElement);
    const view = within(canvasElement);
    await waitFor(() => expect(view.getByRole('alert')).toHaveTextContent('Could not sign in; pair again'));
    await expect(view.queryByText(/Approved/)).toBeNull();
    await expect(view.getByRole('button', { name: 'Pair browser' })).toBeEnabled();
  },
};
