/**
 * The factory a shared program acts in, request by request (`programActsIn`, proved by `contracts/program-acts.contract.ts`), and the
 * caller a request is judged and handled as (`callerActingIn`). Pure.
 */
import type { ProgramActsIn } from '../../contracts/program-acts.contract.ts';
import type { ProposalCaller } from '../caller/index.ts';

/**
 * The factory whose program a request is made as: the one it acts in where the program serves it, else none.
 * @param serves The factories the program serves now.
 * @param asked The factory the request acts in, null where it names none.
 * @public tsverify proves it by its contract.
 */
export const programActsIn: ProgramActsIn = (serves, asked) => (asked !== null && serves.includes(asked) ? asked : null);

/**
 * The caller as it acts in a factory: a shared program as that factory's own where it serves it, and as no factory's elsewhere; any other
 * caller as it is.
 * @param caller Who calls.
 * @param factory The factory the call acts in, null where it names none.
 */
export const callerActingIn = (caller: ProposalCaller, factory: string | null) =>
  (caller.kind === 'user' || caller.shared === undefined
    ? caller
    : { ...caller, factory: programActsIn(caller.shared.serves, factory) }) satisfies ProposalCaller;
