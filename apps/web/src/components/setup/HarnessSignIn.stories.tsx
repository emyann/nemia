import { useState } from 'react';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { onlyWaits } from '../../../.storybook/waits';
import { HarnessSignInView, type HarnessSignInShown } from './HarnessSignIn';

/**
 * A harness's account sign-in on its row of Setup, in each place it stands: offered, waiting with the address and the field for the
 * code, a credential refused, signed in, and ended. Each is drawn at the width of Setup's column and at a phone's, where everything
 * stacks and the address wraps. A play function presses, pastes and sends.
 */
const meta = {
  title: 'Store/HarnessSignIn',
  component: HarnessSignInView,
  args: {
    harness: 'example',
    shown: { at: 'offer' },
    refused: null,
    out: null,
    pasting: { pasted: '', onPasted: fn(), onSend: fn() },
    onSignIn: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof HarnessSignInView>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A box of `width` pixels round the story. */
const boxed = (width: number) =>
  ((Story) => (
    <div style={{ width }}>
      <Story />
    </div>
  )) satisfies Decorator;

const WIDE = [boxed(760)];
const PHONE = [boxed(360)];

const UNTIL = '2026-10-22T12:05:00.000Z';
const ADDRESS =
  'https://login.example.com/oauth/authorize?code=true&client_id=9d1c250a-e61b-44d9-88ed-5944d1962f5e&response_type=code&state=story';
const REFUSED =
  'what was pasted for `example` is a long-lived token or key, not the one-time code. Revoke it on your account, then paste the short code the page shows after you approve.';

const WAITING = { at: 'waiting', url: ADDRESS, until: UNTIL } satisfies HarnessSignInShown;
const SIGNED_IN = { at: 'connected', account: 'standard as person@example.com' } satisfies HarnessSignInShown;
const EXPIRED = { at: 'ended', why: 'no sign-in was approved by 12:05 PM' } satisfies HarnessSignInShown;

/** Nothing signed in yet: the press, and what it signs in. */
export const Offered: Story = { decorators: WIDE };

/** The same at a phone's width. */
export const OfferedNarrow: Story = { decorators: PHONE };

/** A sign-in waiting: the address, the empty field, Send and Cancel. */
export const Waiting: Story = { args: { shown: WAITING }, decorators: WIDE };

/** The same at a phone's width: the address wraps, the presses stack. */
export const WaitingNarrow: Story = { args: { shown: WAITING }, decorators: PHONE };

/** The code being sent: Send alone draws the wait, and Cancel is off with none. */
export const Sending: Story = {
  args: { shown: WAITING, out: 'send', pasting: { pasted: 'CODE#STATE', onPasted: fn(), onSend: fn() } },
  decorators: PHONE,
  play: async ({ canvasElement }) => {
    await onlyWaits(canvasElement, 'Send', ['Cancel']);
  },
};

/** A pasted long-lived token, refused in the api's words, which say to revoke it; the field is empty again. */
export const CredentialRefused: Story = { args: { shown: WAITING, refused: REFUSED }, decorators: WIDE };

/** The same refusal at a phone's width. */
export const CredentialRefusedNarrow: Story = { args: { shown: WAITING, refused: REFUSED }, decorators: PHONE };

/** Signed in: the plan and the account, and the reminder to revoke the old token. */
export const SignedIn: Story = { args: { shown: SIGNED_IN }, decorators: WIDE };

/** The same at a phone's width. */
export const SignedInNarrow: Story = { args: { shown: SIGNED_IN }, decorators: PHONE };

/** A sign-in no one approved in time: why, and the press to start another. */
export const Expired: Story = { args: { shown: EXPIRED }, decorators: WIDE };

/** The same at a phone's width. */
export const ExpiredNarrow: Story = { args: { shown: EXPIRED }, decorators: PHONE };

/** What the play function's Send was handed. */
const sent = fn();

/** A person presses Sign in, pastes the code and sends it: the field is a password field, sent once and empty after. */
export const PressPasteSend: Story = {
  decorators: WIDE,
  render: function Walk(args) {
    const [shown, setShown] = useState<HarnessSignInShown>({ at: 'offer' });
    const [pasted, setPasted] = useState('');
    return (
      <HarnessSignInView
        {...args}
        shown={shown}
        pasting={{
          pasted,
          onPasted: setPasted,
          onSend: () => {
            sent(pasted);
            setPasted('');
            setShown({ at: 'connected', account: 'standard' });
          },
        }}
        onSignIn={() => setShown(WAITING)}
        onCancel={() => setShown({ at: 'offer' })}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Sign in' }));
    const field = canvas.getByLabelText('Code');
    await expect(field).toHaveAttribute('type', 'password');
    await expect(field).toHaveValue('');
    await userEvent.type(field, 'CODE#STATE');
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
    await expect(sent).toHaveBeenCalledWith('CODE#STATE');
    await expect(canvas.getByText(/Signed in: standard/)).toBeVisible();
  },
};
