/**
 * The face of who calls a proposal's program: the caller, the person, a proposer's name, re-exported by name; the
 * refusal of a caller that may not is the orchestrator's `Forbidden` (`src/refusal/refusal.ts`).
 */
export { CallerGiven, OWNER, actorOf, grantCallerOf, proposerOf, type Caller, type ProposalCaller } from './caller.ts';
