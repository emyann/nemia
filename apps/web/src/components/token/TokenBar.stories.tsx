import { http, HttpResponse } from 'msw';
import { QueryClientProvider } from '@tanstack/react-query';
import type { TokenList } from 'objects';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';
import { TokenBar } from './TokenBar';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** The standing tokens the sheet reads: the owner's token, one that expired, and one that never expires. */
const LIST: TokenList = {
  tokens: [
    {
      name: 'owner-operator',
      user: 'owner',
      mintedBy: 'owner',
      userRoles: [{ kind: 'ClusterRole', name: 'admin' }],
      createdAt: '2026-11-02T09:14:00.000Z',
      expiresAt: '2027-02-02T09:14:00.000Z',
      expired: false,
    },
    {
      name: 'ci',
      user: 'ci',
      mintedBy: 'owner',
      userRoles: [{ kind: 'ClusterRole', name: 'view', namespace: 'nemia' }],
      createdAt: '2026-10-01T08:00:00.000Z',
      expiresAt: '2026-11-01T08:00:00.000Z',
      expired: true,
    },
  ],
};

/** A sheet's width, about. */
const Sheet = ({ name }: { name: string }) => (
  <QueryClientProvider client={seeded([[['tokens'], LIST]])}>
    <div style={{ width: 400 }}>
      <TokenBar name={name} />
    </div>
  </QueryClientProvider>
);

/** The side sheet of a token, one story a state: shown, expired, asked, refused, not kept and read. */
const meta: Meta<typeof TokenBar> = {
  title: 'Store/TokenBar',
  component: TokenBar,
  args: { name: 'owner-operator' },
  render: (args) => <Sheet name={args.name} />,
};
export default meta;

type Story = StoryObj<typeof TokenBar>;

/** The token's details and the kit's outlined Retire. */
export const Shown: Story = {
  play: async ({ canvasElement }) => {
    const sheet = within(canvasElement);
    await expect(canvasElement.querySelector('[data-token-sheet="owner-operator"]')).not.toBeNull();
    await expect(sheet.getByText('admin')).toBeVisible();
    await expect(canvasElement.querySelector('[data-token-retire]')?.getAttribute('data-slot')).toBe('button');
    await expect(canvasElement.querySelector('[data-token-expired]')).toBeNull();
  },
};

/** A token past its expiry says so. */
export const Expired: Story = {
  args: { name: 'ci' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-token-expired]')).not.toBeNull();
  },
};

/** Retire pressed: the ask, the look's press that retires, and Cancel. */
export const Asking: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-token-retire]')!);
    await expect(canvasElement.querySelector('[data-token-confirm="owner-operator"]')).not.toBeNull();
    await expect(within(canvasElement).getByRole('button', { name: 'Cancel' })).toBeVisible();
  },
};

/** The api refuses the retire of a token that signs in another user: its words are said and the ask stays. */
export const Refused: Story = {
  tags: ['network'],
  parameters: {
    msw: [
      http.delete('/api/tokens/:name', () =>
        HttpResponse.json(refusal(403, 'a credential that signs in owner is retired by owner alone', 'OwnerCredential'), { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const sheet = within(canvasElement);
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-token-retire]')!);
    await userEvent.click(canvasElement.querySelector<HTMLElement>('[data-token-confirm-press]')!);
    await sheet.findByText(/retired by owner alone/);
    await waitFor(() => expect(canvasElement.querySelector('[data-token-confirm]')).not.toBeNull());
  },
};

/** An address names a token the list does not keep. */
export const Gone: Story = {
  args: { name: 'retired-elsewhere' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-token-gone]')).not.toBeNull();
  },
};

/** The list still read. */
export const Reading: Story = {
  render: (args) => (
    <Unread>
      <div style={{ width: 400 }}>
        <TokenBar name={args.name} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading the token…'),
};
