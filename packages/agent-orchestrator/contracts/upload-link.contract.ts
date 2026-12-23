/**
 * What an upload link lets through (agent-orchestrator, src/pairing/upload-link.ts, `uploadLinkJudged`): one file, sent once, to the
 * namespace the link was asked for.
 *
 * An upload link is a ticket (`contracts/ticket.contract.ts`, `contracts/ticket-machine.contract.ts`): it needs no approval, lapses soon,
 * and is claimed once. Its claim mints no token: the request that claims it uploads one file as whoever asked for the link. Where it
 * stands is `ticketState`'s, read afresh from its files, and that a claimed or lapsed ticket stays spent is `ticketMove`'s law; what is
 * decided here is what the ticket's own machine does not know: the namespace it is bound to, and how each refusal is answered.
 *
 * A link the store does not keep is unknown, whatever became of it: never asked, or swept since. One sent to another namespace is refused
 * for that alone, whether or not it is spent, and is not claimed by it. The first request to its own namespace claims it, whatever comes of
 * the upload: a file refused for its size, or a form that does not read, has spent its link, and the caller asks for another.
 *
 * A factory's export link is judged by the same laws: its namespace is the factory's name, and what it lets through is one read of that
 * factory's export in place of an upload.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { TicketState } from 'objects';

/** A link the store keeps, as an upload is judged by it: the namespace it was asked for, and where its ticket stands. */
export type UploadLinkHeld = { readonly namespace: string; readonly phase: TicketState };

/**
 * What a link does for an upload: lets it through, once its claim is marked (`claims`); or refuses it, as a link the store does not keep
 * (`NotFound`), one bound to another namespace (`Forbidden`), or one claimed already or lapsed (`Conflict`).
 */
export type UploadLinkVerdict =
  | { readonly kind: 'claims' }
  | { readonly kind: 'refused'; readonly as: 'NotFound' | 'Forbidden' | 'Conflict' };

/** Whether `link` can still be claimed: neither claimed already nor past its time. */
const live = (link: UploadLinkHeld) => link.phase === 'claimable';

/** Whether `verdict` is the refusal `as`. */
const refusedAs = (verdict: UploadLinkVerdict, as: 'NotFound' | 'Forbidden' | 'Conflict') =>
  verdict.kind === 'refused' && verdict.as === as;

const uploadLinkJudgedSpec = spec<(link: UploadLinkHeld | null, namespace: string) => UploadLinkVerdict>({
  /** An upload link needs no approval, so its ticket never waits for one. */
  requires: ({ input: [link] }) => link === null || link.phase !== 'waiting',
  ensures: {
    aLinkNotKeptIsUnknown: {
      description: 'An upload by a link the store does not keep is refused as not found',
      condition: ({ input: [link], output }) => link !== null || refusedAs(output, 'NotFound'),
    },
    anotherNamespaceIsForbidden: {
      description: 'A link sends a file to the namespace it was asked for and to no other, whether or not it is spent',
      condition: ({ input: [link, namespace], output }) => link === null || link.namespace === namespace || refusedAs(output, 'Forbidden'),
    },
    aSpentLinkConflicts: {
      description: 'A link claimed already or past its time lets nothing through its own namespace: the caller asks for another',
      condition: ({ input: [link, namespace], output }) =>
        link === null || link.namespace !== namespace || live(link) || refusedAs(output, 'Conflict'),
    },
    aLiveLinkIsClaimed: {
      description: 'A link neither claimed nor lapsed lets one upload to its own namespace through, which claims it',
      condition: ({ input: [link, namespace], output }) =>
        link === null || link.namespace !== namespace || !live(link) || output.kind === 'claims',
    },
  },
});

/** `uploadLinkJudged`'s type, which src/pairing/upload-link.ts takes: it then imports nothing of tsverify. */
export type UploadLinkJudged = Implementation<typeof uploadLinkJudgedSpec>;
