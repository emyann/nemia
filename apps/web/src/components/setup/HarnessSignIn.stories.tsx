import { useState, type CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { HarnessSignInView, type HarnessSignInShown } from './HarnessSignIn';

/**
 * A harness's account sign-in on its row of Setup, in each place it stands: offered, waiting with the address and the field for the
 * code, a credential refused, signed in, and ended. Each is drawn at the width of Setup's column and at a phone's, where everything
 * stacks and the address wraps. A play function presses, pastes and sends.
 */
const meta: Meta = { title: 'Store/HarnessSignIn' };
export default meta;

const WIDE: CSSProperties = { width: 760 };
const PHONE: CSSProperties = { width: 360 };

const UNTIL = '2026-10-22T12:05:00.000Z';
const URL = 'https://claude.ai/oauth/authorize?code=true&client_id=9d1c250a-e61b-44d9-88ed-5944d1962f5e&response_type=code&state=story';
const REFUSED =
  'what was pasted for `claude` is a long-lived token or key, not the one-time code. Revoke it on your Claude account, then paste the short code claude.ai shows after you approve.';

const WAITING: HarnessSignInShown = { at: 'waiting', url: URL, until: UNTIL };
const SIGNED_IN: HarnessSignInShown = { at: 'connected', account: 'max as person@example.com' };
const EXPIRED: HarnessSignInShown = { at: 'ended', why: 'no sign-in was approved by 12:05 PM' };

/** The view at `shown`, in a box of `width`, pressing nothing. */
const view = (width: CSSProperties, shown: HarnessSignInShown, refused: string | null = null) => (
  <div style={width}>
    <HarnessSignInView
      shown={shown}
      refused={refused}
      pending={false}
      pasting={{ pasted: '', onPasted: () => {}, onSend: () => {} }}
      onSignIn={() => {}}
      onCancel={() => {}}
    />
  </div>
);

/** Not signed in: the press, and what it signs in. */
export const Offered: StoryObj = { render: () => view(WIDE, { at: 'offer' }) };

/** The same at a phone's width. */
export const OfferedNarrow: StoryObj = { render: () => view(PHONE, { at: 'offer' }) };

/** A sign-in waiting: the address, the empty field, Send and Cancel. */
export const Waiting: StoryObj = { render: () => view(WIDE, WAITING) };

/** The same at a phone's width: the address wraps, the presses stack. */
export const WaitingNarrow: StoryObj = { render: () => view(PHONE, WAITING) };

/** A pasted long-lived token, refused in the api's words, which say to revoke it; the field is empty again. */
export const CredentialRefused: StoryObj = { render: () => view(WIDE, WAITING, REFUSED) };

/** The same refusal at a phone's width. */
export const CredentialRefusedNarrow: StoryObj = { render: () => view(PHONE, WAITING, REFUSED) };

/** Signed in: the plan and the account, and the reminder to revoke the old token. */
export const SignedIn: StoryObj = { render: () => view(WIDE, SIGNED_IN) };

/** The same at a phone's width. */
export const SignedInNarrow: StoryObj = { render: () => view(PHONE, SIGNED_IN) };

/** A sign-in no one approved in time: why, and the press to start another. */
export const Expired: StoryObj = { render: () => view(WIDE, EXPIRED) };

/** The same at a phone's width. */
export const ExpiredNarrow: StoryObj = { render: () => view(PHONE, EXPIRED) };

/** What the play function's Send was handed. */
const sent = fn();

/** A person presses Sign in, pastes the code and sends it: the field is a password field, sent once and empty after. */
export const PressPasteSend: StoryObj = {
  render: function Walk() {
    const [shown, setShown] = useState<HarnessSignInShown>({ at: 'offer' });
    const [pasted, setPasted] = useState('');
    return (
      <div style={WIDE}>
        <HarnessSignInView
          shown={shown}
          refused={null}
          pending={false}
          pasting={{
            pasted,
            onPasted: setPasted,
            onSend: () => {
              sent(pasted);
              setPasted('');
              setShown({ at: 'connected', account: 'max' });
            },
          }}
          onSignIn={() => setShown(WAITING)}
          onCancel={() => setShown({ at: 'offer' })}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Sign in with Claude' }));
    const field = canvas.getByLabelText('the code claude.ai shows');
    await expect(field).toHaveAttribute('type', 'password');
    await expect(field).toHaveValue('');
    await userEvent.type(field, 'CODE#STATE');
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }));
    await expect(sent).toHaveBeenCalledWith('CODE#STATE');
    await expect(canvas.getByText(/Signed in to your Claude subscription/)).toBeVisible();
  },
};
