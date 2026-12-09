/**
 * A card's claim, read (`sentBack`, `claimOnStart`, `sendBackStep`, `cardNodeRefusal`, proved by contracts/card-claim.contract.ts):
 * whether a run sent its card back, what a start does with the claim, what a card node does on a pass, and which send-back node refuses a
 * run that has no card. Pure.
 */
import type { CardNodeRefusalOf, ClaimOnStartOf, SendBackStepOf, SentBack } from '../../contracts/card-claim.contract.ts';

/**
 * Whether a run started from a card sent that card back, read from the card's claim: released, or naming another run.
 * @param run The run: its id and the card it was started from.
 * @param claim The card's claim, or null where it has none.
 */
export const sentBack: SentBack = (run, claim) => run.card !== null && claim !== null && (claim.run !== run.id || claim.released);

/**
 * What a start from a card does with the card's claim, in the transaction that makes the run's record.
 * @param held The card's claim as it stands, or null where it has none.
 */
export const claimOnStart: ClaimOnStartOf = (held) => (held === null ? 'create' : held.released ? 'takeOver' : 'refused');

/**
 * What a card node does for its run on a pass: send the card back while the run holds the claim or none stands, adopt once it is released.
 * @param run The id of the run the node is in.
 * @param held The claim of the run's card, or null where it has none.
 */
export const sendBackStep: SendBackStepOf = (run, held) => (held === null || (held.run === run && !held.released) ? 'send' : 'adopt');

/**
 * The card node a run started from no card is refused for: the first of the workflow's steps that sends the run's own card back
 * (`card: patch` with no `forEach:`), or null; a card node that works on the cards of a list is open to a run with no card.
 * @param steps The workflow's steps: each one's name, its `card:` and its `forEach:`.
 * @param card The card the run is started from, or null for none.
 */
export const cardNodeRefusal: CardNodeRefusalOf = (steps, card) => {
  const first = card === null ? steps.find((s) => s.card === 'patch' && s.forEach === undefined) : undefined;
  return first === undefined ? null : first.name;
};
