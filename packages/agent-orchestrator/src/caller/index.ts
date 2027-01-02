/**
 * The face of who calls a proposal's program: the caller, the person, and whose decision the caller says an answer was, re-exported by
 * name; the refusal of a caller that may not is the orchestrator's `Forbidden` (`src/refusal/refusal.ts`).
 */
export { decidedInvalid, givenBy } from './decided.ts';
export { OWNER, actorOf, grantCallerOf, type Caller, type ProposalCaller } from './caller.ts';
