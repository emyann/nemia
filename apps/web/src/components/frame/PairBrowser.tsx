import { useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link2 } from 'lucide-react';
import { Button } from '@/components/ui/ds';
import { askPairing, claimPairing } from '@/lib/api/pairing';
import { signIn } from '@/lib/api/session';
import { pairingRead } from '@/lib/pairingRead';
import { clientNameOf } from '@/lib/setup';
import { Pending } from '@/components/look';

/** How often a pairing's claim is asked again while it waits on the person, in milliseconds. */
const CLAIM_EVERY_MS = 2_000;

/** Reloads the page, where every read is made again with the cookie the api set. */
const reload = () => window.location.reload();

/** The status a refusal carries, where it carries one. */
const statusOf = (error: unknown) => {
  const status = typeof error === 'object' && error !== null ? Reflect.get(error, 'status') : undefined;
  return typeof status === 'number' ? status : undefined;
};

/** The words of the failure after the ask: the session's keep refused, else the claim's, or none where neither failed. */
const failureOf = (keep: Error | null, claimed: Error | null) => (keep ?? claimed)?.message;

/**
 * A pairing asked for, waiting: the code the person approves, large, and the command that approves it at the server's shell; whether it
 * waits or was approved and is being signed in.
 */
function PairCode({ code, approved }: { code: string; approved: boolean }) {
  return (
    <div data-pair-browser={approved ? 'claimed' : 'waiting'} className="flex flex-col gap-2">
      <p className="text-body-medium text-on-surface-variant">
        Approve this browser with its code, at the server's shell or from a board already signed in:
      </p>
      <p
        data-pair-code
        className="self-start bg-surface-container-high px-3 py-2 font-mono text-body-large tracking-widest text-on-surface select-all"
      >
        {code}
      </p>
      <p data-pair-said className="text-body-small text-on-surface-variant" aria-live="polite">
        {approved ? 'Approved: signing this browser in…' : 'Waiting for the approval…'}
      </p>
    </div>
  );
}

/**
 * The sign-in's other way: this browser paired, with no token pasted. Pressed, it asks the api for a pairing under this browser's name
 * (`board-<browser>`), shows the code the person approves — at the server's shell by its pairings' approve command, or from a board
 * already signed in — and asks for the claim every two seconds until it is approved; then the token the claim answers is sent once as
 * the bearer of `POST /api/session`, which keeps it as this browser's cookie, and the page loads again, forgetting it. A pairing that
 * lapsed, or was claimed elsewhere, is said, and so is one that failed after the ask (the claim refused, or the session not kept): each
 * with the press to pair again.
 */
export function PairBrowser() {
  const ask = useMutation({ mutationFn: () => askPairing(clientNameOf(navigator.userAgent)) });
  const asked = ask.data;
  const claim = useQuery({
    queryKey: ['pair-claim', asked?.id],
    queryFn: () => claimPairing(asked?.id ?? '', asked?.secret ?? ''),
    enabled: asked !== undefined,
    refetchInterval: (query) =>
      query.state.status === 'success' && pairingRead(query.state.data?.phase)?.polls === true ? CLAIM_EVERY_MS : false,
    retry: false,
    gcTime: 0,
  });
  const send = useMutation({ mutationFn: (token: string) => signIn(token), onSuccess: reload });
  const read = pairingRead(claim.data?.phase);
  const token = claim.data?.token;
  const refused = claim.isError ? statusOf(claim.error) : undefined;
  const lapsed = read?.lapsed === true || refused === 409 || refused === 404;
  const failure = failureOf(send.error, claim.error);
  const failed = !lapsed && failure !== undefined;
  useEffect(() => {
    if (read?.signsIn === true && token !== undefined && send.isIdle) send.mutate(token);
  }, [read, token, send]);

  const again = () => {
    send.reset();
    ask.mutate();
  };

  if (asked !== undefined && !lapsed && !failed) return <PairCode code={asked.code} approved={send.isPending} />;
  return (
    <div data-pair-browser={failed ? 'failed' : lapsed ? 'lapsed' : 'idle'} className="flex flex-col gap-2">
      {failed && (
        <p role="alert" data-pair-failed className="text-body-small break-words text-failure">
          This browser could not be signed in. Pair it again, and approve its new code. The api said: {failure}
        </p>
      )}
      {lapsed && (
        <p role="alert" data-pair-lapsed className="text-body-small text-failure">
          That pairing lapsed or was used before it was approved: ask for another one, and approve its code within ten minutes.
        </p>
      )}
      {ask.isError && (
        <p role="alert" className="text-body-small break-words text-failure">
          Could not ask for a pairing: {ask.error.message}
        </p>
      )}
      <div>
        <Button variant="outlined" icon={ask.isPending ? Pending : Link2} data-pair-press isDisabled={ask.isPending} onPress={again}>
          {ask.isPending ? 'Asking…' : 'Pair this browser'}
        </Button>
      </div>
    </div>
  );
}
