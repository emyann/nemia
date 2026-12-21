/** The face of `changes/`: the changes shape a step signs off with, and what choices do to them, by name. */
export {
  CHANGES_SCHEMA,
  changeFields,
  changesOf,
  changesRefusals,
  proposalBodyOf,
  type ChangeEntry,
  type ChangeItem,
  type ProposalItem,
} from './changes.ts';
export { answersRefused, changesChosen } from './choice.ts';
export { gateProposalMove } from './gate-proposal.ts';
