/**
 * Who a handler's request is from, for what turns on the caller itself and not on its roles alone: a service the api gives a handler by
 * the request's caller (`withRequestCaller`); where none is given, the program is the command line's, and the caller is the one the
 * session's token in `WF_SESSION_TOKEN` names (`sessionCaller`): the person from a shell, the session's agent from a session.
 */
import { Context, Effect } from 'effect';
import type { StatusDetails } from 'objects';
import type { ProposalCaller } from '../caller/index.ts';
import { setting } from '../config/config.store.ts';
import { sessionFixes } from '../fixes/index.ts';
import { Conflict } from '../refusal/refusal.ts';
import { sessionCaller } from './caller.verb.ts';

/** The caller the api gives a handler: the request's; undefined where the command line runs it. */
const RequestCaller = Context.Reference<ProposalCaller | undefined>('agent-orchestrator/RequestCaller', {
  defaultValue: () => undefined,
});

/**
 * `program` given the caller its request is from, for the api.
 * @param caller The request's caller.
 */
export const withRequestCaller =
  (caller: ProposalCaller) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    Effect.provideService(program, RequestCaller, caller);

/**
 * The caller of the request at hand: the one given, else the one the session's token names. A token refused is refused `Conflict`.
 * @param object The served object the request is about, named in a refusal.
 * @param notDone What a refusal says was not done.
 */
export const requestCaller = Effect.fn('requestCaller')(function* (object: Pick<StatusDetails, 'kind' | 'name'>, notDone: string) {
  const given = yield* RequestCaller;
  const caller = given ?? (yield* sessionCaller(yield* setting('sessionToken')));
  if (caller.kind === 'refused')
    return yield* Effect.fail(
      new Conflict({
        message: `the session token in WF_SESSION_TOKEN is refused (${caller.reason}). ${notDone}`,
        details: { ...object, causes: [{ reason: caller.reason }], remedies: sessionFixes() },
      }),
    );
  return caller satisfies ProposalCaller;
});
