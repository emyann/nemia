/**
 * A harness's account sign-in on its sign-in row of Setup (a fix of kind `signs-in`): the person presses Sign in with Claude, opens the
 * address the server shows, approves with their own Claude account, and pastes back the short one-time code claude.ai shows. No token is
 * typed or shown, and the board keeps no code: the field is empty to begin with, sent once and cleared.
 *
 * It says it signs in a Claude subscription (Pro or Max), never an API key; that an older token should be revoked on the Claude account
 * once this works; and that a server which cannot sign in so keeps a token instead, the typed fix of the same piece. It stacks when
 * narrow: the address wraps anywhere, the presses wrap, and the field takes the width it has. The state is read every 2 seconds while one
 * waits; the readiness read is read again once it connects, so the piece says it is signed in.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HarnessSignIn as HarnessSignInState } from 'objects';
import { Button, TextField } from '@/components/ui/ds';
import { Pending, TEXT_LINK } from '@/components/look';
import { Instant } from '../time/Instant';
import {
  cancelHarnessSignIn,
  harnessSignInQuery,
  readinessQuery,
  sendHarnessSignInCode,
  startHarnessSignIn,
} from '../../lib/api/readiness.ts';

/** Where a sign-in stands on the board, as its view draws it. */
export type HarnessSignInShown =
  | { readonly at: 'offer' }
  | { readonly at: 'waiting'; readonly url: string; readonly until: string | undefined }
  | { readonly at: 'ended'; readonly why: string }
  | { readonly at: 'connected'; readonly account: string };

/**
 * Where a sign-in stands, from the server's word: `none` and a word not yet read offer one.
 * @param held The server's state of the sign-in, undefined until it is read.
 */
export const harnessSignInShownOf = (held: HarnessSignInState | undefined) => {
  if (held === undefined || held.state === 'none') return { at: 'offer' } satisfies HarnessSignInShown;
  if (held.state === 'waiting' && held.url !== undefined)
    return { at: 'waiting', url: held.url, until: held.until } satisfies HarnessSignInShown;
  if (held.state === 'connected') {
    const who = [held.account?.plan, held.account?.email === undefined ? undefined : `as ${held.account.email}`].filter(
      (part) => part !== undefined,
    );
    return { at: 'connected', account: who.join(' ') } satisfies HarnessSignInShown;
  }
  return { at: 'ended', why: held.why ?? `The sign-in ${held.state}.` } satisfies HarnessSignInShown;
};

/** The host of an address, as its link names it. */
const hostOf = (address: string) => {
  try {
    return new URL(address).host;
  } catch {
    return 'the sign-in page';
  }
};

/** What the paste field holds and does: the text typed, its change, and the press that sends it. */
export type HarnessSignInPasting = {
  readonly pasted: string;
  readonly onPasted: (text: string) => void;
  readonly onSend: () => void;
};

/** The words an offer ends with: where a token is made for a server that cannot sign in so, which the piece's own typed fix gives. */
const FALLBACK = 'Where this server cannot sign in so, make a token instead: the command is on this piece while it is missing.';

/** A press of the sign-in's panel: the kit's small outlined button, drawing its wait while a request is out. */
function Press({ label, pending, onPress }: { label: string; pending: boolean; onPress: () => void }) {
  return (
    <Button variant="outlined" size="xsmall" icon={pending ? Pending : undefined} isDisabled={pending} onPress={onPress}>
      {label}
    </Button>
  );
}

/** A waiting sign-in: the address to open, the field for the code claude.ai shows, Send and Cancel. */
function Waiting({
  shown,
  pending,
  pasting,
  onCancel,
}: {
  shown: Extract<HarnessSignInShown, { at: 'waiting' }>;
  pending: boolean;
  pasting: HarnessSignInPasting;
  onCancel: () => void;
}) {
  return (
    <>
      <p className="text-body-medium break-words text-on-surface">
        <a data-sign-in-link href={shown.url} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} underline break-all`}>
          Open {hostOf(shown.url)} to sign in
        </a>
        . After you approve, claude.ai shows a code. Paste it here.
        {shown.until !== undefined && (
          <>
            {' '}
            Waiting until <Instant at={shown.until} />.
          </>
        )}
      </p>
      <div data-sign-in-paste className="flex flex-wrap items-start gap-3">
        <TextField
          label="the code claude.ai shows"
          name="code"
          type="password"
          value={pasting.pasted}
          onChange={pasting.onPasted}
          autoComplete="off"
          spellCheck="false"
          inputClassName="font-mono"
          className="min-w-48 flex-1"
        />
        <Button
          variant="filled"
          size="xsmall"
          icon={pending ? Pending : undefined}
          isDisabled={pending || pasting.pasted.trim() === ''}
          onPress={pasting.onSend}
          className="mt-2"
        >
          Send
        </Button>
        <div className="mt-2">
          <Press label="Cancel" pending={pending} onPress={onCancel} />
        </div>
      </div>
    </>
  );
}

/**
 * What a sign-in shows in each place it stands, and the api's own words where it refused: a press to sign in, the address to open with
 * the field for the code and Send and Cancel, why the last one ended, or who is signed in. Exported for its stories.
 */
export function HarnessSignInView({
  shown,
  refused,
  pending,
  pasting,
  onSignIn,
  onCancel,
}: {
  shown: HarnessSignInShown;
  refused: string | null;
  pending: boolean;
  pasting: HarnessSignInPasting;
  onSignIn: () => void;
  onCancel: () => void;
}) {
  return (
    <div data-harness-sign-in={shown.at} className="flex min-w-0 flex-col gap-2">
      {shown.at === 'waiting' ? (
        <Waiting shown={shown} pending={pending} pasting={pasting} onCancel={onCancel} />
      ) : shown.at === 'connected' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-body-medium break-words text-on-surface">
            Signed in to your Claude subscription{shown.account === '' ? '' : `: ${shown.account}`}. Revoke the old token on your Claude
            account if you had one.
          </p>
          <Press label="Sign in again" pending={pending} onPress={onSignIn} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Press label={shown.at === 'ended' ? 'Sign in again' : 'Sign in with Claude'} pending={pending} onPress={onSignIn} />
            <span className="text-body-small break-words text-on-surface-variant">
              {shown.at === 'ended'
                ? shown.why
                : 'Signs this server in to your Claude subscription (Pro or Max), not an API key. You approve in your browser and paste back a short code.'}
            </span>
          </div>
          <p className="text-body-small break-words text-on-surface-variant">
            Replacing a token? Revoke the old one on your Claude account once this works. {FALLBACK}
          </p>
        </div>
      )}
      {refused !== null && (
        <p data-sign-in-refused role="alert" className="text-body-small break-words text-failure">
          {refused}
        </p>
      )}
    </div>
  );
}

/** The sign-in of `harness`, read and moved by the presses of its view; the pasted code is held here until it is sent. */
export function HarnessSignIn({ harness }: { harness: string }) {
  const queryClient = useQueryClient();
  const state = harnessSignInQuery(harness);
  const held = useQuery(state).data;
  const [pasted, setPasted] = useState('');
  const reread = () => {
    void queryClient.invalidateQueries({ queryKey: state.queryKey, exact: true });
    void queryClient.invalidateQueries({ queryKey: readinessQuery.queryKey, exact: true });
  };
  const signIn = useMutation({ mutationFn: () => startHarnessSignIn(harness), onSettled: reread });
  const send = useMutation({
    mutationFn: (code: string) => sendHarnessSignInCode(harness, code),
    onSettled: () => {
      setPasted('');
      reread();
    },
  });
  const cancel = useMutation({ mutationFn: () => cancelHarnessSignIn(harness), onSettled: reread });
  const failed = signIn.error ?? send.error ?? cancel.error;
  return (
    <HarnessSignInView
      shown={harnessSignInShownOf(held)}
      refused={failed === null ? null : failed instanceof Error ? failed.message : String(failed)}
      pending={signIn.isPending || send.isPending || cancel.isPending}
      pasting={{ pasted, onPasted: setPasted, onSend: () => send.mutate(pasted.trim()) }}
      onSignIn={() => {
        send.reset();
        cancel.reset();
        signIn.mutate();
      }}
      onCancel={() => {
        signIn.reset();
        send.reset();
        cancel.mutate();
      }}
    />
  );
}
