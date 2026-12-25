/**
 * What a call becomes by the roles bound to its caller (`callJudged`): the one judgement, which the api asks before each call it
 * answers and for a caller that asks whether it may do one. It reads the bindings and the access modes, and writes nothing: a call no
 * role grants is recorded by who asked, where it is made.
 */
import { Cause, Effect, Exit } from 'effect';
import type { CallVerdict } from '../../contracts/access-verdict.contract.ts';
import { accessModeOf } from './access.verb.ts';
import type { GrantCaller, GrantRequest } from './grant.ts';
import { grantAnswered } from './grant.verb.ts';
import { callVerdictOf } from './verdict.ts';

/**
 * What the judgement of a call comes to: its verdict; or `unread`, where the roles or an access mode (`of`) could not be read, with what
 * could not in words, why, and whether the call goes through all the same (`through`), as a session's does where the roles alone did not
 * read, the person does not keep the call and no factory of it refuses, and as an interrupted one does, which is judged nothing.
 */
export type CallJudged =
  | { readonly kind: 'judged'; readonly verdict: CallVerdict }
  | {
      readonly kind: 'unread';
      readonly of: 'roles' | 'modes';
      readonly what: string;
      readonly cause: Cause.Cause<unknown>;
      readonly through: boolean;
    };

/** The verbs of a read: any other is a write, which a session's is refused where it reaches another factory than its own. */
const READING: readonly string[] = ['get', 'list', 'watch'];

/** The access modes of the factory `request` acts in and of the caller's own factory `own`, read together, as an exit. */
const modesRead = (request: GrantRequest, own: string | null) =>
  Effect.gen(function* () {
    const modes = yield* Effect.all({
      request: accessModeOf(request.factory),
      caller: request.factory === own ? Effect.succeed(undefined) : accessModeOf(own),
    });
    return { request: modes.request, caller: modes.caller ?? modes.request };
  }).pipe(Effect.exit);

/**
 * What `request` of `who` becomes: judged against the bindings that could hold it (`grantAnswered`), the built-in ones before any read of
 * the store, so the owner reads nothing; a user's ungranted call refused with no mode read; a session's by the access modes of the
 * factory the request acts in and of its own (`callVerdictOf`). It never fails: what could not be read is said by `unread`.
 * @param request What the call asks, in the words a role rule names it.
 * @param who Who calls.
 * @param held Whether the person keeps the call: refused unless a role grants it, at every mode.
 */
export const callJudged = Effect.fnUntraced(function* (request: GrantRequest, who: GrantCaller, held: boolean) {
  const answer = yield* Effect.exit(grantAnswered(request, who));
  if (Exit.isFailure(answer)) {
    const { cause } = answer;
    const unread = { kind: 'unread', of: 'roles', cause } as const;
    const what = `the roles bound to the ${who.kind === 'user' ? 'user' : 'caller'} could not be read`;
    if (Cause.hasInterrupts(cause)) return { ...unread, what, through: true } satisfies CallJudged;
    if (who.kind === 'user') return { ...unread, what, through: false } satisfies CallJudged;
    const modes = yield* modesRead(request, who.factory);
    const through = !held && Exit.isSuccess(modes) && modes.value.request !== 'refuse' && modes.value.caller !== 'refuse';
    return { ...unread, what, through } satisfies CallJudged;
  }
  const verdictAt = (modes: Parameters<typeof callVerdictOf>[2], outside: boolean) =>
    ({ kind: 'judged', verdict: callVerdictOf(answer.value, who, modes, { held, outside }) }) satisfies CallJudged as CallJudged;
  if (answer.value.decision === 'granted' || who.kind === 'user') return verdictAt({ request: 'record', caller: 'record' }, false);
  const modes = yield* modesRead(request, who.factory);
  if (Exit.isFailure(modes)) {
    const through = Cause.hasInterrupts(modes.cause);
    const what = "a factory's access mode could not be read";
    return { kind: 'unread', of: 'modes', what, cause: modes.cause, through } satisfies CallJudged;
  }
  return verdictAt(modes.value, !READING.includes(request.verb) && request.factory !== null && request.factory !== who.factory);
});
