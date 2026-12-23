/**
 * Where a ticket stands (`ticketState`, `contracts/ticket.contract.ts`) — a pairing a new client asked for, a board's first-visit
 * link, a file's upload link or a factory's export link (`upload-link.ts`) — how long the first two last (`PAIRING_TTL_MS`,
 * `LINK_TTL_MS`), and the short code a pairing is approved by: eight characters of an alphabet with no 0, O, 1, I or L, shown as
 * `XXXX-XXXX` (`shortCode`, `codeShown`), matched with or without its dash, in either case (`codeRead`). What an event does to a ticket in
 * each state is `ticketMove`, proved law by law (`contracts/ticket-machine.contract.ts`), which the pairing store asks before each write;
 * what each state and event means is a table over its words (`TICKET_STANDS`, `TICKET_EVENTS`), and `ticketDiagram` prints the machine for
 * the package's README. Pure but for `shortCode`'s random bytes.
 */
import crypto from 'node:crypto';
import type { TicketState } from 'objects';
import type { TicketEvent, TicketMoved } from '../../contracts/ticket-machine.contract.ts';
import type { TicketStateOf } from '../../contracts/ticket.contract.ts';

export type { TicketEvent } from '../../contracts/ticket-machine.contract.ts';
export type { Ticket } from '../../contracts/ticket.contract.ts';

/** How long a pairing waits for its approval and its claim: ten minutes. */
export const PAIRING_TTL_MS = 10 * 60_000;

/** How long a first-visit link waits to be opened: ten minutes. */
export const LINK_TTL_MS = 10 * 60_000;

/**
 * Where a ticket stands at `nowMs`: claimed for good once claimed; else expired past its time; else waiting where it needs an approval
 * nobody gave; else claimable.
 * @param ticket The ticket: when it was made, how long it waits, and whether it needs an approval and has one and its claim.
 * @param nowMs The time it is judged at, in ms since the epoch.
 */
export const ticketState: TicketStateOf = (ticket, nowMs) => {
  if (ticket.claimedAtMs !== undefined) return 'claimed';
  if (nowMs >= ticket.createdAtMs + ticket.ttlMs) return 'expired';
  return ticket.needsApproval && ticket.approvedAtMs === undefined ? 'waiting' : 'claimable';
};

/** Every event, each with the fact that makes it, as the diagram says it. */
export const TICKET_EVENTS: Readonly<Record<TicketEvent, string>> = {
  approve: 'approved by its code',
  claim: 'claimed with its secret',
  lapse: 'its time passed unclaimed',
};

/** What each state says of a ticket, in words, in the order the diagram names the states. */
export const TICKET_STANDS: Readonly<Record<TicketState, string>> = {
  waiting: 'waits for its approval',
  claimable: 'can be claimed',
  claimed: 'was claimed already, and is claimed once',
  expired: 'has lapsed, unclaimed',
};

/**
 * What an event does to a ticket in a state (contracts/ticket-machine.contract.ts).
 * @param from The state the ticket is in, read afresh by `ticketState`.
 * @param event What is asked of the ticket: an approval, a claim, or its time passing.
 */
export const ticketMove: TicketMoved = (from: TicketState, event: TicketEvent) => {
  if (event === 'lapse') return from === 'claimed' || from === 'expired' ? { kind: 'stays' } : { kind: 'edge', to: 'expired' };
  if (from === 'claimed' || from === 'expired') return { kind: 'refused', as: 'Conflict' };
  if (event === 'approve') return from === 'waiting' ? { kind: 'edge', to: 'claimable' } : { kind: 'stays' };
  return from === 'waiting' ? { kind: 'stays' } : { kind: 'edge', to: 'claimed' };
};

/** Every move `ticketMove` makes between two states, read off it: each state asked each event. */
const ticketEdges = () =>
  (Object.keys(TICKET_STANDS) as TicketState[]).flatMap((from) =>
    (Object.keys(TICKET_EVENTS) as TicketEvent[]).flatMap((event) => {
      const move = ticketMove(from, event);
      return move.kind === 'edge' ? [{ from, to: move.to, event }] : [];
    }),
  );

/**
 * The ticket as a Mermaid state diagram: how each kind begins, and every move `ticketMove` makes, by the fact that makes it.
 * @public
 */
export const ticketDiagram = () =>
  [
    'stateDiagram-v2',
    `  [*] --> ${ticketState({ createdAtMs: 0, ttlMs: 1, needsApproval: true }, 0)}: a pairing asked`,
    `  [*] --> ${ticketState({ createdAtMs: 0, ttlMs: 1, needsApproval: false }, 0)}: a first-visit link minted`,
    `  [*] --> ${ticketState({ createdAtMs: 0, ttlMs: 1, needsApproval: false }, 0)}: an upload link asked`,
    `  [*] --> ${ticketState({ createdAtMs: 0, ttlMs: 1, needsApproval: false }, 0)}: an export link asked`,
    ...ticketEdges().map((e) => `  ${e.from} --> ${e.to}: ${TICKET_EVENTS[e.event]}`),
  ].join('\n');

/** The characters of a short code: digits and capitals, with none a person reads as another (0 and O, 1, I and L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** How many characters a short code has. */
const CODE_LENGTH = 8;

/** A new short code, `CODE_LENGTH` characters of `CODE_ALPHABET` drawn from random bytes, unshown: no dash. */
export const shortCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET.charAt(crypto.randomInt(CODE_ALPHABET.length))).join('');

/**
 * A short code as a person is shown it: its two halves split by a dash, `XXXX-XXXX`.
 * @param code The short code as the store keeps it, with no dash.
 */
export const codeShown = (code: string) => `${code.slice(0, CODE_LENGTH / 2)}-${code.slice(CODE_LENGTH / 2)}`;

/**
 * A short code as a person typed it, read as the store keeps it: its dash and spaces taken off, in capitals. Undefined for a text that is
 * no code: of another length, or holding a character outside the alphabet.
 * @param typed The text the person typed.
 */
export const codeRead = (typed: string) => {
  const bare = typed.replace(/[\s-]/g, '').toUpperCase();
  return bare.length === CODE_LENGTH && bare.split('').every((c) => CODE_ALPHABET.includes(c)) ? bare : undefined;
};
