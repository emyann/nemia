/**
 * What a write that grants is judged by before it is made (`mintJudged`, `retireJudged`, `objectJudged`): the roles' escalation rule
 * (`escalation.ts`) over every binding of the store, refused `Forbidden` with the permission missing and the fix.
 */
import { Effect } from 'effect';
import type { GrantCaller, GrantRequest } from '../../contracts/role-grant.contract.ts';
import { Forbidden } from '../refusal/refusal.ts';
import { TokenDoor } from '../token/token.store.ts';
import { credentialVerdictOf, escalationOf, userGrantsOf, type Escalation, type GrantedRules } from './escalation.ts';
import { boundGrantsEverywhere } from './grant.verb.ts';

/**
 * The permission `request` is, in words: its verb on its resource, the name it reaches and the factory.
 * @param request The permission a writer does not hold.
 */
const wordsOf = (request: GrantRequest) =>
  `${request.verb} on ${request.resource}${request.name === null ? '' : ` ${request.name}`} ${request.factory === null ? 'store-wide' : `in ${request.factory}`}`;

/**
 * Fails `Forbidden` where `escalation` escalates, naming the permission and the fix.
 * @param escalation The decision.
 * @param what What the write is, for the words.
 */
const refuseEscalation = (escalation: Escalation, what: string) =>
  escalation.decision === 'within'
    ? Effect.void
    : Effect.fail(
        new Forbidden({
          reason: 'escalates',
          message: `${what} would grant ${wordsOf(escalation.missing)}, which you do not hold: ask someone who holds it to do this, or have a role that grants it bound to you first. Nothing was written.`,
        }),
      );

/**
 * Refuses a write of a Role, a ClusterRole or a binding whose rules the writer does not hold at their scope.
 * @param writer Who writes.
 * @param granted What the object would grant, by scope.
 * @param what The object, for the words.
 */
export const objectJudged = (writer: GrantCaller, granted: readonly GrantedRules[], what: string) =>
  Effect.gen(function* () {
    const bound = yield* boundGrantsEverywhere;
    yield* refuseEscalation(escalationOf(writer, bound, granted), what);
  });

/**
 * Refuses a token minted for `user` by a caller that does not hold every permission the user holds, or for `owner` by another than `owner`.
 * @param writer Who mints.
 * @param user The user the token signs in.
 */
export const mintJudged = (writer: GrantCaller, user: string) =>
  Effect.gen(function* () {
    const bound = yield* boundGrantsEverywhere;
    const verdict = credentialVerdictOf(writer, user, escalationOf(writer, bound, userGrantsOf(user, bound)));
    if (verdict.kind === 'allowed') return;
    return yield* new Forbidden({
      reason: verdict.reason,
      message:
        verdict.reason === 'owner-credential'
          ? 'only the user owner mints a token that signs in owner: sign in as owner, or mint the token for your own user. Nothing was minted.'
          : `a token for ${user} would grant more than you hold: bind yourself the roles ${user} holds first, or mint it as a user who holds them. Nothing was minted.`,
    });
  });

/**
 * Refuses the retirement of a token that signs in `owner` by another than `owner`. A token that is none is left to the retirement's 404.
 * @param writer Who retires.
 * @param name The token's name.
 */
export const retireJudged = (writer: GrantCaller, name: string) =>
  Effect.gen(function* () {
    const kept = (yield* (yield* TokenDoor).standing.list()).find((token) => token.name === name);
    if (kept === undefined) return;
    const verdict = credentialVerdictOf(writer, kept.user, { decision: 'within' });
    if (verdict.kind === 'allowed') return;
    return yield* new Forbidden({
      reason: verdict.reason,
      message: `the token ${name} signs in owner, and only owner retires it: sign in as owner to run nemia token rm ${name}. Nothing was retired.`,
    });
  });
