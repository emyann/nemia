import { http, HttpResponse } from 'msw';
import { QueryClientProvider } from '@tanstack/react-query';
import type { TokenMint, TokenMinted } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { factoryPlacesQuery } from '@/lib/api/factories';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { NewToken } from './NewToken';

/** The token the api answers once, as the story's mint is made. */
const MADE: TokenMinted = {
  name: 'ops-laptop',
  holder: 'agent',
  agent: 'ops-laptop',
  roles: [{ kind: 'ClusterRole', name: 'view' }],
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: '2027-01-03T10:00:00.000Z',
  expired: false,
  token: 'the-token-shown-once',
};

/** The form that creates a token, one story a state: empty, filled, made and shown once, and refused. */
const meta: Meta<typeof NewToken> = {
  title: 'Store/NewToken',
  component: NewToken,
  args: { about: "for a caller outside Nemia's runs" },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [
          factoryPlacesQuery.queryKey,
          [
            { name: 'nemia', default: true },
            { name: 'acme', default: false },
          ],
        ],
      ])}
    >
      <div style={{ width: 720 }}>
        <NewToken {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof NewToken>;

/** Nothing picked: Create token is held until there is a name and a role. */
export const Empty: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await expect(form.getByRole('button', { name: 'Create token' })).toBeDisabled();
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await expect(form.getByRole('button', { name: 'Create token' }), 'a name is not enough').toBeDisabled();
    await userEvent.click(form.getByRole('checkbox', { name: /view/ }));
    await expect(form.getByRole('button', { name: 'Create token' })).toBeEnabled();
  },
};

/** A name, the view role and every factory picked, the 30 days left as they are. */
export const Filled: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await userEvent.click(form.getByRole('radio', { name: /Every factory/ }));
    await userEvent.click(form.getByRole('checkbox', { name: /view/ }));
    await expect(form.getByRole('radio', { name: /In 30 days/ })).toBeChecked();
  },
};

/**
 * Create pressed: the api is sent the name, every factory's absence, the role and an expiry 30 days on, and the
 * token is shown once with its Copy.
 */
export const Created: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.post('/api/tokens', async ({ request }) => {
        const sent = (await request.json()) as TokenMint;
        const days = (Date.parse(sent.expiresAt ?? '') - Date.now()) / 86_400_000;
        if (sent.name !== 'ops-laptop' || sent.factory !== undefined || days < 29 || days > 31)
          return HttpResponse.json({ error: 'the request is not what the form should send' }, { status: 422 });
        return HttpResponse.json(MADE, { status: 201 });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await userEvent.click(form.getByRole('radio', { name: /Every factory/ }));
    await userEvent.click(form.getByRole('checkbox', { name: /view/ }));
    await userEvent.click(form.getByRole('button', { name: 'Create token' }));
    await form.findByText('Your token, shown once:');
    await expect(canvasElement.querySelector('[data-copy-id]')?.getAttribute('data-copy-id')).toBe(MADE.token);
    await expect(form.getByRole('button', { name: /Copy the token/ })).toBeVisible();
    await userEvent.click(form.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-new-token-created]')).toBeNull());
  },
};

/** Create pressed for a name already kept: the api's words, and no token shown. */
export const Refused: Story = {
  tags: ['network'],
  parameters: {
    msw: [http.post('/api/tokens', () => HttpResponse.json({ error: 'a token named ops-laptop is already kept' }, { status: 409 }))],
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await userEvent.type(form.getByRole('textbox', { name: 'Name' }), 'ops-laptop');
    await userEvent.click(form.getByRole('checkbox', { name: /view/ }));
    await userEvent.click(form.getByRole('button', { name: 'Create token' }));
    await form.findByText(/already kept/);
    await expect(canvasElement.querySelector('[data-new-token-created]')).toBeNull();
  },
};
