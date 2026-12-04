/**
 * How the board reads a pairing by the state it stands in (`TicketState`): what each state asks of the page, a table over the states, so
 * a state added with no line here fails the typecheck.
 */
import type { TicketState } from 'objects';

/** What a pairing's state asks of the page: to ask its claim again, to say it lapsed, to sign in with its token, to list it for approval. */
type PairingRead = { readonly polls: boolean; readonly lapsed: boolean; readonly signsIn: boolean; readonly listed: boolean };

/** What each state of a pairing asks of the page. */
export const PAIRING_READ: Readonly<Record<TicketState, PairingRead>> = {
  waiting: { polls: true, lapsed: false, signsIn: false, listed: true },
  claimable: { polls: false, lapsed: false, signsIn: false, listed: false },
  claimed: { polls: false, lapsed: false, signsIn: true, listed: false },
  expired: { polls: false, lapsed: true, signsIn: false, listed: false },
};

/**
 * What a pairing's state asks of the page, or none where no state is known yet.
 * @param phase The state a claim's answer or the list names, or undefined before the first answer.
 */
export const pairingRead = (phase: TicketState | undefined) => (phase === undefined ? undefined : PAIRING_READ[phase]);
