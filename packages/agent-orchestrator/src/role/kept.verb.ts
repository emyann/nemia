/**
 * The acts `admin` does not give (`KEPT_ROLE_NAMES`), asked where they are done: whether a caller holds the built-in role that gives one,
 * as a gate that names a role asks its own (`gateAnswerOf`), from the bindings as they stand now, and the refusal of one who does not,
 * with the way out. The three asked of a proposal's approval are judged by `proposalApproval`, which reads what is held from here too.
 */
import { Effect } from 'effect';
import type { StatusDetails } from 'objects';
import { grantCallerOf, type ProposalCaller } from '../caller/index.ts';
import { keptFixes } from '../fixes/index.ts';
import { Forbidden } from '../refusal/refusal.ts';
import { requestCaller } from '../token/request-caller.verb.ts';
import type { KeptRole } from './builtin.ts';
import { gateAnswerOf } from './gate-role.ts';
import { boundGrantsFor } from './grant.verb.ts';

/** An act refused to who lacks its role: the object it is on, the field it writes, what it does in words, and what was not done. */
export type KeptAct = {
  readonly object: Pick<StatusDetails, 'kind' | 'name'>;
  readonly field: string;
  readonly does: string;
  readonly notDone: string;
};

/**
 * Whether `caller` holds the kept act `role` in `factory` now.
 * @param role The built-in role that gives the act.
 * @param factory The factory the act is in, or null for the whole store, which a ClusterRoleBinding alone gives.
 * @param caller Who does it.
 */
export const keptHeld = (role: KeptRole, factory: string | null, caller: ProposalCaller) =>
  Effect.map(boundGrantsFor(factory), (bound) => gateAnswerOf(role, factory, grantCallerOf(caller), bound) === 'taken');

/**
 * The refusal (`Forbidden`, `Ungranted`) of an act to a caller who lacks the role that gives it, naming the role, with its ways out.
 * @param role The built-in role that gives the act.
 * @param factory The factory the act is in, or null for the whole store.
 * @param caller Who asked.
 * @param act What was asked, and what was not done.
 */
export const keptRefusal = (role: KeptRole, factory: string | null, caller: ProposalCaller, act: KeptAct) =>
  new Forbidden({
    message: `${act.does} takes the role ${role}, which admin does not give and this caller does not hold. ${act.notDone}`,
    details: {
      ...act.object,
      causes: [{ reason: 'Ungranted', field: act.field }],
      remedies: keptFixes([role], caller.kind === 'user' ? caller.name : null, factory),
    },
  });

/**
 * Refuse an act the request's caller does not hold the role of (`keptRefusal`); passes, writing nothing, for one who does.
 * @param role The built-in role that gives the act.
 * @param factory The factory the act is in, or null for the whole store.
 * @param act What is asked, and what a refusal says was not done.
 */
export const keptJudged = Effect.fn('keptJudged')(function* (role: KeptRole, factory: string | null, act: KeptAct) {
  const caller = yield* requestCaller(act.object, act.notDone);
  if (!(yield* keptHeld(role, factory, caller))) return yield* Effect.fail(keptRefusal(role, factory, caller, act));
});
