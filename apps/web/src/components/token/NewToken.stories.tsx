import { http, HttpResponse } from 'msw';
import { QueryClientProvider } from '@tanstack/react-query';
import type { SelfSubjectReview, TokenMint, TokenMinted } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { NewTokenBar } from './NewToken';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** The token the api answers once, as the story's mint is made. */
const MADE: TokenMinted = {
  name: 'ops-laptop',
  user: 'operator',
  mintedBy: 'owner',
  userRoles: [{ kind: 'ClusterRole', name: 'view' }],
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: '2027-01-03T10:00:00.000Z',
  expired: false,
  token: 'the-token-shown-once',
};

/** The sheet of the form that creates a token, one story a state: empty, filled, made and shown once, and refused. */
const meta: Meta<typeof NewTokenBar> = {
  title: 'Store/NewToken',
  component: NewTokenBar,
  args: {},
  render: () => (
    <QueryClientProvider client={seeded([])}>
      <div style={{ width: 400 }}>
        <NewTokenBar />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof NewTokenBar>;

/** The review the api answers for a signed-in user other than the owner. */
const SIGNED_IN: SelfSubjectReview = {
  apiVersion: 'nemia/v1',
  kind: 'SelfSubjectReview',
  status: { userInfo: { username: 'operator', groups: ['system:authenticated'] } },
};

/** Nothing typed: Create token is held until there is a name, and the user is `owner` to start with. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('button', { name: 'Create token' })).toBeDisabled();
  },
};

/** A name and a user typed, the 30 days left as they are. */
export const Filled: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await userEvent.clear(form.getByRole('textbox', { name: 'User' }));
    await userEvent.type(form.getByRole('textbox', { name: 'User' }), 'operator');
    await expect(form.getByRole('radio', { name: /In 30 days/ })).toBeChecked();
    await expect(form.getByRole('button', { name: 'Create token' })).toBeEnabled();
  },
};

/**
 * Create pressed: the api is sent the name, the user and an expiry 30 days on, and the
 * token is shown once with its Copy.
 */
export const Created: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/tokens', async ({ request }) => {
        const sent = (await request.json()) as TokenMint;
        const days = (Date.parse(sent.expiresAt ?? '') - Date.now()) / 86_400_000;
        if (sent.name !== 'ops-laptop' || sent.user !== 'operator' || days < 29 || days > 31)
          return HttpResponse.json(refusal(422, 'the request is not what the form should send'), { status: 422 });
        return HttpResponse.json(MADE, { status: 201 });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await userEvent.clear(form.getByRole('textbox', { name: 'User' }));
    await userEvent.type(form.getByRole('textbox', { name: 'User' }), 'operator');
    await userEvent.click(form.getByRole('button', { name: 'Create token' }));
    await form.findByText('Shown once. Copy it now.');
    await expect(canvasElement.querySelector('[data-copy-text]')?.getAttribute('data-copy-text')).toBe(MADE.token);
    await expect(form.getByRole('button', { name: /Copy the token/ })).toBeVisible();
  },
};

/** Done pressed on the token shown once: the token is gone from the page, and the form is ready for another. */
export const Dismissed: Story = {
  ...Created,
  play: async (context) => {
    const form = within(context.canvasElement);
    await Created.play?.(context);
    await userEvent.click(form.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(context.canvasElement.querySelector('[data-new-token-created]')).toBeNull());
  },
};

/** What a story's api was asked to make, by its name. */
const asked = fn<(name: string) => void>();

/** Enter pressed for a name already kept: the api is asked once, its words are said, and no token is shown. */
export const Refused: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/tokens', async ({ request }) => {
        asked(((await request.json()) as TokenMint).name);
        return HttpResponse.json(refusal(409, 'a token named ops-laptop is already kept'), { status: 409 });
      }),
    ],
  },
  beforeEach: () => {
    asked.mockClear();
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop{Enter}');
    await form.findByText(/already kept/);
    await expect(asked.mock.calls).toEqual([['ops-laptop']]);
    await expect(canvasElement.querySelector('[data-new-token-created]')).toBeNull();
  },
};

/** Signed in as another user than the owner: the User field starts as that user, never `owner`. */
export const SignedIn: Story = {
  render: () => (
    <QueryClientProvider client={seeded([[['whoami'], SIGNED_IN]])}>
      <div style={{ width: 400 }}>
        <NewTokenBar />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'User' })).toHaveValue('operator');
  },
};
