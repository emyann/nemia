/**
 * A server's sign-in on its row of a factory's MCP page, for a server whose record signs in through Nemia (`oauth`): Sign out
 * where it reads `connected`, nothing where it reads `disabled`, and Sign in at every other state — `needs-auth`, `pending`, `failed`
 * and a state unread alike, since a server with no sign-in can settle on any of them. A server without `oauth` draws nothing.
 *
 * A person only signs in. The press starts a sign-in the engine holds, and the board draws what it answered: a code to type at the
 * provider's page, where the provider offers one, or an address to open in the browser, where the provider sends the browser back to a
 * callback. The board reads the sign-in's state on every load of the page, which the api answers from memory and spawns nothing for, so a
 * sign-in that waits is drawn again with the way to finish it and a Cancel; it polls every 2 seconds while one waits, and once it reads
 * `connected` after this page saw it wait, the servers are read again once, so the row's chip says what a session now finds; so they are
 * after a sign-out completes. Pressing Sign in reads the servers no more than opening the page does. No secret or token is typed or shown.
 *
 * By the browser, where the daemon runs on another machine than the person's browser, the provider sends the browser back to a
 * `localhost` address the daemon's machine alone listens on, and that page fails to load. So the person may paste the address the
 * browser was sent to, and Complete hands it to the waiting sign-in (`completeSignIn`); a refusal is said in the panel, and the state is
 * read again. The pasted address is sent once and kept nowhere.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, TextField } from '@/components/ui/ds';
import { TEXT_LINK, PendingButton } from '@/components/look';
import { Instant } from '../time/Instant';
import { SIGN_IN_HELD } from '../../lib/api/signInHeld.ts';
import {
  completeSignIn,
  factoryServersQuery,
  signInServer,
  signInStateQuery,
  signOutServer,
  type SignInStarted,
  type SignInState,
} from '../../lib/api/factories.ts';

/** Where a sign-in stands on the board, as its view draws it. */
export type SignInShown =
  | { readonly at: 'offer' }
  | { readonly at: 'waiting'; readonly started: SignInStarted }
  | { readonly at: 'ended'; readonly why: string }
  | { readonly at: 'connected' };

/** The host of the address a sign-in opens, as its link names it: `github.com`. */
const hostOf = (address: string) => {
  try {
    return new URL(address).host;
  } catch {
    return 'the sign-in page';
  }
};

/** What a waiting sign-in's paste field holds, and what it does: the text typed, its change, and the press that hands it on. */
type Pasting = {
  readonly pasted: string;
  readonly onPasted: (text: string) => void;
  readonly onComplete: () => void;
};

/** Which press of a sign-in is still out: signing in, signing out (or cancelling, the same call), or completing with a pasted address. */
type SignInOut = 'sign-in' | 'sign-out' | 'complete';

/** No paste field's state: a view drawn where no sign-in waits, which shows no field, is given this. */
const NOT_PASTING: Pasting = { pasted: '', onPasted: () => {}, onComplete: () => {} };

/**
 * The field a waiting sign-in takes the address the browser was sent to in, for a browser that runs on another machine than the daemon,
 * and the press that hands it on: pressed only once something is pasted.
 */
function PasteBack({ out, pasting }: { out: SignInOut | null; pasting: Pasting }) {
  return (
    <div data-sign-in-paste className="flex flex-wrap items-start gap-3">
      <TextField
        label="Callback address"
        name="callback"
        value={pasting.pasted}
        onChange={pasting.onPasted}
        placeholder="http://localhost:8791/callback?code=…&state=…"
        autoComplete="off"
        spellCheck="false"
        supportingText="If the page fails to load, paste its address."
        inputClassName="font-mono"
        className="min-w-64 flex-1"
      />
      <PendingButton
        pending={out === 'complete'}
        variant="outlined"
        size="xsmall"
        isDisabled={out !== null || pasting.pasted.trim() === ''}
        onPress={pasting.onComplete}
        className="mt-2"
      >
        Complete
      </PendingButton>
    </div>
  );
}

/**
 * What a waiting sign-in draws by its road: by a code, the code in large type, the provider's page to type it at and when it stops
 * being good; by the browser, the link to open and the field to paste the address the browser was sent to. Either has a Cancel.
 */
function Waiting({
  started,
  out,
  pasting,
  onCancel,
}: {
  started: SignInStarted;
  out: SignInOut | null;
  pasting: Pasting;
  onCancel: () => void;
}) {
  const cancel = (
    <PendingButton pending={out === 'sign-out'} isDisabled={out !== null} variant="outlined" size="xsmall" onPress={onCancel}>
      Cancel
    </PendingButton>
  );
  if (started.route === 'device') {
    return (
      <>
        <p className="text-body-medium text-on-surface">
          Enter this code at{' '}
          <a
            data-sign-in-link
            href={started.verificationUri}
            target="_blank"
            rel="noopener noreferrer"
            className={`${TEXT_LINK} underline`}
          >
            {hostOf(started.verificationUri)}
          </a>
          :
        </p>
        <Body size="large" component="p" data-sign-in-code className="font-mono tracking-widest text-on-surface select-all">
          {started.userCode}
        </Body>
        <div className="flex flex-wrap items-center gap-3">
          {cancel}
          <span className="text-body-small text-on-surface-variant">
            Expires <Instant at={started.until} />.
          </span>
        </div>
      </>
    );
  }
  return (
    <>
      <p className="text-body-medium text-on-surface">
        <a data-sign-in-link href={started.authUrl} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} underline`}>
          Open {hostOf(started.authUrl)}
        </a>
        . Approve there. Expires <Instant at={started.until} />.
      </p>
      <PasteBack out={out} pasting={pasting} />
      <div>{cancel}</div>
    </>
  );
}

/**
 * What a sign-in of a server shows, in each place it stands: the press that starts one, the code or the link to open while one waits
 * with its Cancel, why the last one ended with the press to try again, and the press that signs out of a connected server; and the api's
 * own words where it refused. `out` is the press still out, which draws its wait while the other is off. Exported for its stories.
 */
export function SignInView({
  shown,
  refused,
  out,
  pasting = NOT_PASTING,
  onSignIn,
  onSignOut,
}: {
  shown: SignInShown;
  refused: string | null;
  out: SignInOut | null;
  pasting?: Pasting;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  return (
    <div data-server-sign-in={shown.at} className="flex flex-col gap-2">
      {shown.at === 'connected' ? (
        <div className="flex flex-wrap items-center gap-3">
          <PendingButton pending={out === 'sign-out'} isDisabled={out !== null} variant="outlined" size="xsmall" onPress={onSignOut}>
            Sign out
          </PendingButton>
        </div>
      ) : shown.at === 'waiting' ? (
        <Waiting started={shown.started} out={out} pasting={pasting} onCancel={onSignOut} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <PendingButton pending={out === 'sign-in'} isDisabled={out !== null} variant="outlined" size="xsmall" onPress={onSignIn}>
            {shown.at === 'ended' ? 'Sign in again' : 'Sign in'}
          </PendingButton>
          {shown.at === 'ended' && <span className="text-body-small text-on-surface-variant">{shown.why}</span>}
        </div>
      )}
      {refused !== null && (
        <p data-sign-in-refused className="text-body-small break-words text-failure">
          {refused}
        </p>
      )}
    </div>
  );
}

/**
 * Where a sign-in stands, from the server's record, its state and the engine's word on its sign-in, read on every load: `null` where
 * nothing is drawn. Exported for its stories.
 * @param state The servers' read's word for the server's state, `null` where it was unread.
 * @param oauth Whether the server's record signs it in through Nemia (`oauth`): a server without it draws nothing.
 * @param held The engine's word on the server's sign-in, undefined until it is read. A held `connected` defers to the harness's word.
 */
export const signInShownOf = (state: string | null, oauth: boolean, held: SignInState | undefined) => {
  if (!oauth) return null satisfies SignInShown | null;
  const shows = held === undefined ? undefined : SIGN_IN_HELD[held.state].shows;
  if (shows === 'waiting' && held?.started) return { at: 'waiting', started: held.started } satisfies SignInShown | null;
  if (shows === 'ended' && held) return { at: 'ended', why: held.why ?? `The sign-in ${held.state}.` } satisfies SignInShown | null;
  if (state === 'connected') return { at: 'connected' } satisfies SignInShown | null;
  if (state === 'disabled') return null satisfies SignInShown | null;
  return { at: 'offer' } satisfies SignInShown | null;
};

/**
 * The sign-in of `server` of the factory `factory`, whose state the servers' read said `state`: drawn where its record has `oauth`
 * (`signInShownOf`), its sign-in's state read only then.
 */
export function ServerSignIn({ factory, server, state, oauth }: { factory: string; server: string; state: string | null; oauth: boolean }) {
  const queryClient = useQueryClient();
  const servers = factoryServersQuery(factory);
  const stateQuery = signInStateQuery(factory, server);
  const rereadState = () => queryClient.invalidateQueries({ queryKey: stateQuery.queryKey, exact: true });
  const reread = () => Promise.all([rereadState(), queryClient.invalidateQueries({ queryKey: servers.queryKey, exact: true })]);
  const signIn = useMutation({
    mutationFn: () => signInServer(factory, server),
    onSuccess: rereadState,
  });
  const signOut = useMutation({ mutationFn: () => signOutServer(factory, server), onSuccess: reread });
  const [pasted, setPasted] = useState('');
  const complete = useMutation({
    mutationFn: (url: string) => completeSignIn(factory, server, url),
    onSuccess: () => setPasted(''),
    onSettled: rereadState,
  });
  const held = useQuery({ ...stateQuery, enabled: oauth }).data;
  const heldState = held?.state;
  const sawWaiting = useRef(false);
  useEffect(() => {
    const behaviour = heldState === undefined ? undefined : SIGN_IN_HELD[heldState];
    if (behaviour?.polls) {
      sawWaiting.current = true;
      return;
    }
    if (behaviour?.rereadsServers && sawWaiting.current) void queryClient.invalidateQueries({ queryKey: servers.queryKey, exact: true });
    if (behaviour !== undefined) sawWaiting.current = false;
  }, [heldState, queryClient, servers.queryKey]);
  const shown = signInShownOf(state, oauth, held);
  if (shown === null) return null;
  const failed = signIn.error ?? signOut.error ?? complete.error;
  return (
    <SignInView
      shown={shown}
      refused={failed === null ? null : failed instanceof Error ? failed.message : String(failed)}
      out={signIn.isPending ? 'sign-in' : signOut.isPending ? 'sign-out' : complete.isPending ? 'complete' : null}
      pasting={{
        pasted,
        onPasted: setPasted,
        onComplete: () => complete.mutate(pasted.trim()),
      }}
      onSignIn={() => {
        signOut.reset();
        complete.reset();
        setPasted('');
        signIn.mutate();
      }}
      onSignOut={() => {
        signIn.reset();
        signOut.mutate();
      }}
    />
  );
}
