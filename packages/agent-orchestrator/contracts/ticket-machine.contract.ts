/**
 * A ticket as a machine (agent-orchestrator, src/pairing/ticket.ts): what an event does to a ticket in each state (`ticketMove`). A
 * ticket is a pairing a new client asked for, a board's first-visit link, a file's upload link, or a factory's export link. Its state is
 * read afresh from its files at every verb (`ticketState`, contracts/ticket.contract.ts), never carried, and the store that writes those
 * files asks this function before each write (`pairing/pairing.store.ts`): the laws below say every answer it gives, so the result is
 * open nowhere, and the store's own test walks each pair of a state and an event against the files.
 *
 * The machine's words are declared here and taken by the code, so this file reads nothing of `src` and stands before the code does. The
 * states are objects' (`TicketState`), which the api serves.
 *
 * The laws are a person's: a ticket is claimed once and stays claimed, an approval is never taken back, a ticket past its time is spent
 * whether or not it was approved, and only a claim does what the ticket is for: mints its token, or lets its one file through.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { TicketState } from 'objects';

/**
 * What moves a ticket: the person's approval of a pairing by its short code (`approve`), a claim with its secret, the client's or the
 * browser's that opens a link (`claim`), and its time passing unclaimed (`lapse`), which nothing writes: the clock moves it, and
 * `ticketState` reads it.
 */
export type TicketEvent = 'approve' | 'claim' | 'lapse';

/** How a move is refused: the ticket is spent, claimed already or past its time (`Conflict`). */
export type TicketRefusal = 'Conflict';

/** What an event does to a ticket in a state: moves it to another, leaves it as it stands, or is refused. */
export type TicketMove =
  | { readonly kind: 'edge'; readonly to: TicketState }
  | { readonly kind: 'stays' }
  | { readonly kind: 'refused'; readonly as: TicketRefusal };

/** Whether a ticket in `state` is spent: claimed once already, or past its time unclaimed. */
const spent = (state: TicketState) => state === 'claimed' || state === 'expired';

/** Whether `event` is a person's or a client's act on the ticket, as against its time passing. */
const acted = (event: TicketEvent) => event === 'approve' || event === 'claim';

/** Whether `move` is the move to `state`. */
const goesTo = (move: TicketMove, state: TicketState) => move.kind === 'edge' && move.to === state;

const ticketMoveSpec = spec<(from: TicketState, event: TicketEvent) => TicketMove>({
  ensures: {
    aSpentTicketRefusesEveryAct: {
      description:
        'An approval or a claim is refused, as a conflict, exactly on a ticket claimed already or past its time: the client asks for a new one',
      condition: ({ input: [from, event], output }) =>
        !acted(event) || (output.kind === 'refused' && output.as === 'Conflict') === spent(from),
    },
    anApprovalOpensAWaitingPairing: {
      description: 'A pairing that waits for its approval can be claimed once the person approves it',
      condition: ({ input: [from, event], output }) => event !== 'approve' || from !== 'waiting' || goesTo(output, 'claimable'),
    },
    anApprovalGivenAgainChangesNothing: {
      description: 'An approval of a ticket that can be claimed already leaves it as it stands, and is answered as it stands',
      condition: ({ input: [from, event], output }) => event !== 'approve' || from !== 'claimable' || output.kind === 'stays',
    },
    aClaimWaitsForTheApproval: {
      description: 'A claim of a pairing nobody approved yet leaves it waiting: the client is answered its state and asks again',
      condition: ({ input: [from, event], output }) => event !== 'claim' || from !== 'waiting' || output.kind === 'stays',
    },
    aClaimSpendsAClaimableTicket: {
      description: 'A claim of a ticket that can be claimed marks it claimed, and what it is for is done then, once',
      condition: ({ input: [from, event], output }) => event !== 'claim' || from !== 'claimable' || goesTo(output, 'claimed'),
    },
    anUnclaimedTicketLapses: {
      description: 'An unclaimed ticket within its time expires when its time passes, approved or not',
      condition: ({ input: [from, event], output }) => event !== 'lapse' || spent(from) || goesTo(output, 'expired'),
    },
    aSpentTicketOutlivesItsTime: {
      description: 'A ticket claimed or expired stays as it stands when its time passes: the clock never takes a claim back',
      condition: ({ input: [from, event], output }) => event !== 'lapse' || !spent(from) || output.kind === 'stays',
    },
    claimedIsForGood: {
      description: 'Nothing moves a claimed ticket: it is claimed once, and never claimed twice',
      condition: ({ input: [from], output }) => from !== 'claimed' || output.kind !== 'edge',
    },
    noApprovalIsTakenBack: {
      description: 'No move leads a ticket back to waiting: an approval given is never withdrawn',
      condition: ({ output }) => !goesTo(output, 'waiting'),
    },
    onlyAClaimClaims: {
      description: 'Only a claim moves a ticket to claimed: an approval or the clock never does what it is for',
      condition: ({ input: [, event], output }) => event === 'claim' || !goesTo(output, 'claimed'),
    },
  },
});

/** `ticketMove`'s type, which src/pairing/ticket.ts takes: it then imports nothing of tsverify. */
export type TicketMoved = Implementation<typeof ticketMoveSpec>;
