/**
 * A harness's account sign-in on its sign-in row of Setup (a fix of kind `signs-in`): the person presses the sign-in, opens the address
 * the server shows, approves with their own account, and pastes back the short one-time code the page shows. No token is typed or shown,
 * and the board keeps no code: the field is empty to begin with, sent once and cleared.
 *
 * It says that an older token should be revoked once this works, and that a server which cannot sign in so keeps a token instead, the
 * typed fix of the same piece. It stacks when narrow: the address wraps anywhere, the presses wrap, and the field takes the width it
 * has. The state is read every 2 seconds while one waits; the readiness read is read again once it connects.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HarnessSignIn as HarnessSignInState } from 'objects';
import { Body, Button, TextField } from '@/components/ui/ds';
import { CutPress, Pending, TEXT_LINK } from '@/components/look';
import { Instant } from '../time/Instant';
import {
  cancelHarnessSignIn,
  harnessSignInQuery,
  readinessQuery,
  sendHarnessSignInCode,
  startHarnessSignIn,
} from '../../lib/api/readiness.ts';

/** Where a sign-in stands on the board, as its view draws it; each place reads only the fields it has. */
export type HarnessSignInShown = {
  readonly at: 'offer' | 'waiting' | 'ended' | 'connected';
  readonly url?: string;
  readonly until?: string;
  readonly why?: string;
  readonly account?: string;
};

/** What each word of the server's state is drawn as, given its whole state. */
const SHOWN: Record<HarnessSignInState['state'], (held: HarnessSignInState) => HarnessSignInShown> = {
  none: () => ({ at: 'offer' }),
  waiting: (held) => ({ at: 'waiting', url: held.url, until: held.until }),
  connected: (held) => ({
    at: 'connected',
    account: [held.account?.plan, held.account?.email && `as ${held.account.email}`].filter(Boolean).join(' '),
  }),
  expired: (held) => ({ at: 'ended', why: held.why ?? 'The sign-in expired.' }),
  failed: (held) => ({ at: 'ended', why: held.why ?? 'The sign-in failed.' }),
};

/**
 * Where a sign-in stands, from the server's word: a word not yet read offers one.
 * @param held The server's state of the sign-in, undefined until it is read.
 */
const shownOf = (held: HarnessSignInState | undefined) => (held ? SHOWN[held.state](held) : { at: 'offer' }) satisfies HarnessSignInShown;

/** The host of an address, as its link names it. */
const hostOf = (address: string) => {
  try {
    return new URL(address).host;
  } catch {
    return 'the sign-in page';
  }
};

/** What the paste field holds and does: the text typed, its change, and the press that sends it. */
type HarnessSignInPasting = {
  readonly pasted: string;
  readonly onPasted: (text: string) => void;
  readonly onSend: () => void;
};

/** What each place of a sign-in is handed to draw. */
type Place = {
  readonly harness: string;
  readonly shown: HarnessSignInShown;
  readonly pending: boolean;
  readonly pasting: HarnessSignInPasting;
  readonly onSignIn: () => void;
  readonly onCancel: () => void;
};

/** A press of the sign-in's panel: the kit's small outlined button, drawing its wait while a request is out. */
function Press({ label, pending, onPress }: { label: string; pending: boolean; onPress: () => void }) {
  return (
    <Button variant="outlined" size="xsmall" icon={pending ? Pending : undefined} isDisabled={pending} onPress={onPress}>
      {label}
    </Button>
  );
}

/** A line of the panel's words, in the body type. */
function Line({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return (
    <Body
      size={muted ? 'small' : 'medium'}
      component="p"
      className={`break-words ${muted ? 'text-on-surface-variant' : 'text-on-surface'}`}
    >
      {children}
    </Body>
  );
}

/** A waiting sign-in: the address to open, the field for the code the sign-in page shows, Send and Cancel. */
function Waiting({ shown, pending, pasting, onCancel }: Place) {
  return (
    <>
      <Line>
        <a data-sign-in-link href={shown.url} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} underline break-all`}>
          Open {hostOf(shown.url ?? '')} to sign in
        </a>
        . After you approve, the page shows a code. Paste it here.
        {shown.until && (
          <>
            {' '}
            Waiting until <Instant at={shown.until} />.
          </>
        )}
      </Line>
      <div data-sign-in-paste className="flex flex-wrap items-start gap-3">
        <TextField
          label="Code from the sign-in page"
          name="code"
          type="password"
          value={pasting.pasted}
          onChange={pasting.onPasted}
          autoComplete="off"
          spellCheck="false"
          inputClassName="font-mono"
          className="min-w-48 flex-1"
        />
        <div className="mt-2 flex flex-wrap gap-3">
          <CutPress pending={pending} isDisabled={pending || !pasting.pasted.trim()} onPress={pasting.onSend}>
            Send
          </CutPress>
          <Press label="Cancel" pending={pending} onPress={onCancel} />
        </div>
      </div>
    </>
  );
}

/** A connected sign-in: who is signed in, and a press to sign in again. */
function Connected({ shown, pending, onSignIn }: Place) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Line>Signed in{shown.account ? `: ${shown.account}` : ''}. Revoke the old token on your account if you had one.</Line>
      <Press label="Sign in again" pending={pending} onPress={onSignIn} />
    </div>
  );
}

/** The harness's name as a person reads it: the first letter capital. */
const titled = (harness: string) => harness.charAt(0).toUpperCase() + harness.slice(1);

/** What the press of a place that offers or ended is named, and the words beside it. */
const OFFERS: Record<'offer' | 'ended', (harness: string, shown: HarnessSignInShown) => { label: string; words: string }> = {
  offer: (harness) => ({
    label: `Sign in with ${titled(harness)}`,
    words: `Signs this server in to your ${titled(harness)} account. You approve in your browser and paste back a short code.`,
  }),
  ended: (_harness, shown) => ({ label: 'Sign in again', words: shown.why ?? '' }),
};

/** A place with nothing under way: the press to sign in, why the last one ended where one did, and the way to revoke. */
function Offer({ harness, shown, pending, onSignIn }: Place) {
  const offer = OFFERS[shown.at === 'ended' ? 'ended' : 'offer'](harness, shown);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Press label={offer.label} pending={pending} onPress={onSignIn} />
        <Line muted>{offer.words}</Line>
      </div>
      <Line muted>Replacing a token? Revoke the old one on your account once this works.</Line>
    </div>
  );
}

/** What each place of a sign-in draws. */
const PLACES: Record<HarnessSignInShown['at'], (place: Place) => ReactNode> = {
  offer: Offer,
  ended: Offer,
  waiting: Waiting,
  connected: Connected,
};

/**
 * What a sign-in shows in each place it stands, and the api's own words where it refused: a press to sign in, the address to open with
 * the field for the code and Send and Cancel, why the last one ended, or who is signed in. Exported for its stories.
 */
export function HarnessSignInView({ refused, ...place }: Place & { refused: string | null }) {
  return (
    <div data-harness-sign-in={place.shown.at} className="flex min-w-0 flex-col gap-2">
      {PLACES[place.shown.at](place)}
      {refused && (
        <Body size="small" component="p" role="alert" data-sign-in-refused className="break-words text-failure">
          {refused}
        </Body>
      )}
    </div>
  );
}

/**
 * The sign-in of `harness`, read and moved by the presses of its view; the pasted code is held here until it is sent.
 */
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
      harness={harness}
      shown={shownOf(held)}
      refused={failed && (failed instanceof Error ? failed.message : String(failed))}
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
