/**
 * Who calls a proposal's program: the contract's `Caller` (`contracts/proposal-approval.contract.ts`), and, for an agent's session that is
 * a run's, its run and step. The api obtains it from the token a request presents; a program here only takes it. And the actor a write
 * records of its caller (`actorOf`), objects' `Actor`, which the board shows.
 */
import { Schema } from 'effect';
import { OWNER_USER, type Actor } from 'objects';
import type { Caller } from '../../contracts/proposal-approval.contract.ts';
import type { GrantCaller } from '../../contracts/role-grant.contract.ts';
import type { TokenSubject } from '../../contracts/session-caller.contract.ts';

export type { Caller } from '../../contracts/proposal-approval.contract.ts';

/**
 * A caller, with the run and the step of its session where it is a run's, and whether its harness asks the person before each call
 * (`asks`).
 */
export type ProposalCaller = Caller & {
  readonly run?: string | null;
  readonly step?: string | null;
  readonly holds?: TokenSubject;
  readonly workflow?: string | null;
  readonly asks?: boolean;
};

/**
 * Who calls, as a verb's input takes it: a user by its name, or an agent by a session's token, with what the token was minted for and its
 * run, step and workflow.
 */
export const CallerGiven = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('user'), name: Schema.String, token: Schema.optionalKey(Schema.NullOr(Schema.String)) }),
  Schema.Struct({
    kind: Schema.Literal('agent'),
    agent: Schema.String,
    holds: Schema.optionalKey(Schema.Literals(['agent', 'step', 'program'])),
    factory: Schema.NullOr(Schema.String),
    run: Schema.optionalKey(Schema.NullOr(Schema.String)),
    step: Schema.optionalKey(Schema.NullOr(Schema.String)),
    workflow: Schema.optionalKey(Schema.NullOr(Schema.String)),
  }),
]);

/** The user `owner`, as an in-process program calls: no token presented, so under no token's name. */
export const OWNER: ProposalCaller = { kind: 'user', name: OWNER_USER, token: null };

/**
 * The caller as the roles' judgement reads it: a user by its name, or the subject an agent's token was minted for.
 * @param caller Who calls.
 */
export const grantCallerOf = (caller: ProposalCaller) =>
  (caller.kind === 'user'
    ? { kind: 'user', name: caller.name }
    : {
        kind: 'subject',
        holds: caller.holds ?? 'agent',
        name: caller.agent,
        factory: caller.factory ?? null,
        run: caller.run ?? null,
        step: caller.step ?? null,
        workflow: caller.workflow ?? null,
      }) satisfies GrantCaller;

/**
 * The name a caller's proposals are minted under: its user's name, or its agent's.
 * @param caller Who calls: a user by its name, or an agent by its name.
 */
export const proposerOf = (caller: ProposalCaller) => (caller.kind === 'agent' ? caller.agent : caller.name);

/**
 * The actor a write by `caller` records: a user, under the name of the token presented where one was; an agent under its name, with its
 * session's run and step where it has them. A key with no value is left out.
 * @param caller Who calls: a user or an agent, with the token it presented and its session's run and step where it has them.
 */
export function actorOf(caller: ProposalCaller) {
  if (caller.kind === 'user') {
    const token = caller.token ?? undefined;
    return (token === undefined ? { kind: 'user', user: caller.name } : { kind: 'user', user: caller.name, token }) satisfies Actor;
  }
  const run = caller.run ?? undefined;
  const step = caller.step ?? undefined;
  return {
    kind: 'agent',
    agent: caller.agent,
    ...(run === undefined ? {} : { run }),
    ...(step === undefined ? {} : { step }),
  } satisfies Actor;
}
