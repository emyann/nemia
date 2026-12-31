/**
 * What a call becomes by the roles bound to its caller (`callJudged`): the one judgement, which the api asks before each call it
 * answers and for a caller that asks whether it may do one. It reads the bindings and the access modes, and writes nothing: a call no
 * role grants is recorded by who asked, where it is made.
 */
import { Cause, Effect, Exit } from 'effect';
import type { CallVerdict } from '../../contracts/access-verdict.contract.ts';
import type { AccessMode } from 'objects';
import { accessModeOf, strictestAccessMode } from './access.verb.ts';
import type { GrantCaller, GrantRequest } from './grant.ts';
import { grantAnswered } from './grant.verb.ts';
import { sessionBarred } from './session-barred.ts';
import { callVerdictOf } from './verdict.ts';

/**
 * What the judgement of a call comes to: its verdict, with the factory at refuse among those a shared program serves (`refusing`), null
 * where it serves none at refuse or the call is held to no such factory; or `unread`, where the roles or an access mode (`of`) could not
 * be read, with what could not in words, why, and whether the call goes through all the same (`through`), as a session's does where the
 * roles alone did not read, the person does not keep the call and no factory of it refuses, and as an interrupted one does, which is
 * judged nothing.
 */
export type CallJudged =
  | { readonly kind: 'judged'; readonly verdict: CallVerdict; readonly refusing: string | null }
  | {
      readonly kind: 'unread';
      readonly of: 'roles' | 'modes';
      readonly what: string;
      readonly cause: Cause.Cause<unknown>;
      readonly through: boolean;
    };

/** The verbs of a read: any other is a write, which a session's is refused where it reaches another factory than its own. */
const READING: readonly string[] = ['get', 'list', 'watch'];

/** The first of the factories `serves` that is at refuse, or null where none is. */
const refusingIn = (serves: readonly string[]) =>
  Effect.map(
    Effect.forEach(serves, (factory) => accessModeOf(factory)),
    (modes) => serves.find((_, i) => modes[i] === 'refuse') ?? null,
  );

/**
 * The access modes of the factory `request` acts in, the strictest of all where it is asked of every one (`everywhere`), and of the
 * caller's own factory `own`, or the strictest of those a shared program serves (`serves`) where it acts in none, with the one of them
 * that is at refuse (`refusing`), read together, as an exit.
 */
const modesRead = (request: GrantRequest, own: string | null, everywhere: boolean, serves: readonly string[]) =>
  Effect.gen(function* () {
    const asked = yield* everywhere ? strictestAccessMode : accessModeOf(request.factory);
    if (own === null && serves.length > 0) {
      const refusing = yield* refusingIn(serves);
      const caller: AccessMode = refusing === null ? 'record' : 'refuse';
      return { request: asked, caller, refusing };
    }
    return { request: asked, caller: !everywhere && request.factory === own ? asked : yield* accessModeOf(own), refusing: null };
  }).pipe(Effect.exit);

/**
 * What `request` of `who` becomes: refused before a role or a mode is read where no session makes such a call (`sessionBarred`), so
 * neither a role nor what cannot be read lets it through; else judged against the bindings that could hold it (`grantAnswered`), the
 * built-in ones before any read of
 * the store, so the owner reads nothing; a user's ungranted call refused with no mode read; a session's by the access modes of the
 * factory the request acts in and of its own (`callVerdictOf`). It never fails: what could not be read is said by `unread`.
 * @param request What the call asks, in the words a role rule names it.
 * @param who Who calls.
 * @param held Whether the person keeps the call: refused unless a role grants it, at every mode.
 * @param everywhere Whether `request`, which names no factory, stands for the call in every one, as only a caller that asks whether it
 * may do a call can say: a write then reaches past a session's own factory, and one factory at refuse refuses. A call made is in one.
 * @param serves The factories a shared program serves, whose modes hold a call it makes in none of them.
 */
export const callJudged = Effect.fnUntraced(function* (
  request: GrantRequest,
  who: GrantCaller,
  held: boolean,
  everywhere = false,
  serves: readonly string[] = [],
) {
  if (sessionBarred(request, who)) {
    return { kind: 'judged', verdict: { kind: 'refused', by: 'session' }, refusing: null } satisfies CallJudged;
  }
  const answer = yield* Effect.exit(grantAnswered(request, who));
  if (Exit.isFailure(answer)) {
    const { cause } = answer;
    const unread = { kind: 'unread', of: 'roles', cause } as const;
    const what = `the roles bound to the ${who.kind === 'user' ? 'user' : 'caller'} could not be read`;
    if (Cause.hasInterrupts(cause)) return { ...unread, what, through: true } satisfies CallJudged;
    if (who.kind === 'user') return { ...unread, what, through: false } satisfies CallJudged;
    const modes = yield* modesRead(request, who.factory, everywhere, serves);
    const through = !held && Exit.isSuccess(modes) && modes.value.request !== 'refuse' && modes.value.caller !== 'refuse';
    return { ...unread, what, through } satisfies CallJudged;
  }
  const verdictAt = (modes: Parameters<typeof callVerdictOf>[2], outside: boolean, refusing: string | null = null) =>
    ({ kind: 'judged', verdict: callVerdictOf(answer.value, who, modes, { held, outside }), refusing }) satisfies CallJudged as CallJudged;
  if (answer.value.decision === 'granted' || who.kind === 'user') return verdictAt({ request: 'record', caller: 'record' }, false);
  const modes = yield* modesRead(request, who.factory, everywhere, serves);
  if (Exit.isFailure(modes)) {
    const through = Cause.hasInterrupts(modes.cause);
    const what = "a factory's access mode could not be read";
    return { kind: 'unread', of: 'modes', what, cause: modes.cause, through } satisfies CallJudged;
  }
  const elsewhere = everywhere || (request.factory !== null && request.factory !== who.factory);
  const { refusing, ...read } = modes.value;
  return verdictAt(read, !READING.includes(request.verb) && elsewhere, refusing);
});
