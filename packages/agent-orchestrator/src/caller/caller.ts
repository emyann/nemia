/**
 * Who calls a proposal's program: the contract's `Caller` (`contracts/proposal-approval.contract.ts`), and, for an agent's session that is
 * a run's, its run and step, and for an agent's standing token its narrowing. The api obtains it from the token a request presents; a
 * program here only takes it. And the actor a write records of its caller (`actorOf`), objects' `Actor`, which the board shows.
 */
import type { Actor } from 'objects';
import type { Caller } from '../../contracts/proposal-approval.contract.ts';
import type { TokenSubject } from '../../contracts/session-caller.contract.ts';
import type { FloorNarrowing } from '../../contracts/token-floor.contract.ts';

export type { Caller } from '../../contracts/proposal-approval.contract.ts';

/**
 * A caller, with the run and the step of its session where it is a run's, the narrowing of the standing token it presented where an
 * agent presented one, and whether its harness asks the person before each call (`asks`).
 */
export type ProposalCaller = Caller & {
  readonly run?: string | null;
  readonly step?: string | null;
  readonly holds?: TokenSubject;
  readonly workflow?: string | null;
  readonly narrowed?: FloorNarrowing | null;
  readonly asks?: boolean;
};

/** The person, as an in-process program calls: no token presented, so under no token's name. */
export const PERSON: ProposalCaller = { kind: 'person' };

/**
 * The name a caller's proposals are minted under: its agent, or `person`.
 * @param caller Who calls: the person, or an agent by its name.
 */
export const proposerOf = (caller: ProposalCaller) => (caller.kind === 'agent' ? caller.agent : 'person');

/**
 * The actor a write by `caller` records: the person, under the name of the token presented where one was; an agent under its name, with
 * the standing token's name where it presented one, else its session's run and step where it has them. A key with no value is left out.
 * @param caller Who calls: the person or an agent, with the token it presented and its session's run and step where it has them.
 */
export function actorOf(caller: ProposalCaller) {
  const token = caller.token ?? undefined;
  if (caller.kind === 'person') return (token === undefined ? { kind: 'person' } : { kind: 'person', token }) satisfies Actor;
  const run = caller.run ?? undefined;
  const step = caller.step ?? undefined;
  return {
    kind: 'agent',
    agent: caller.agent,
    ...(token === undefined ? {} : { token }),
    ...(token === undefined && run !== undefined ? { run } : {}),
    ...(token === undefined && step !== undefined ? { step } : {}),
  } satisfies Actor;
}
