/**
 * Who files a factory's upgrade or make, for the rule that some are a person's alone (`upgradeFiler`): a service the api gives the
 * handler by the request's caller (`withUpgradeCaller`); where none is given, the program is the command line's, and the caller is the one
 * the session's token in `WF_SESSION_TOKEN` names (`sessionCaller`): the person from a shell, the session's agent from a session.
 */
import { Context, Effect } from 'effect';
import { setting } from '../../config/config.store.ts';
import type { ProposalCaller } from '../../caller/index.ts';
import { Conflict, Forbidden } from '../../refusal/refusal.ts';
import { sessionCaller } from '../../token/caller.verb.ts';
import { upgradeFiler } from './person-files.ts';

/** The caller the api gives a handler that files an upgrade: the request's; undefined where the command line runs it. */
export const UpgradeCaller = Context.Reference<ProposalCaller | undefined>('agent-orchestrator/UpgradeCaller', {
  defaultValue: () => undefined,
});

/**
 * `program` given the caller that files the upgrade: the request's, for the api.
 * @param caller The request's caller.
 */
export const withUpgradeCaller =
  (caller: ProposalCaller) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    Effect.provideService(program, UpgradeCaller, caller);

/**
 * Refuses the filing of what is a person's alone where an agent's session files it, `Forbidden`, `PersonOnly`, naming the line a person
 * types; a token refused is refused `Conflict`. Reads no caller where `personOnly` is false.
 * @param personOnly Whether what is filed is a person's alone (`personAskedOf`).
 * @param factory The factory, named in a refusal.
 * @param line The line a person types to file it.
 * @param notDone What a refusal says was not done.
 */
export const filedByAPerson = Effect.fn('filedByAPerson')(function* (personOnly: boolean, factory: string, line: string, notDone: string) {
  if (!personOnly) return;
  const given = yield* UpgradeCaller;
  const caller = given ?? (yield* sessionCaller(yield* setting('sessionToken')));
  if (caller.kind === 'refused')
    return yield* Effect.fail(
      new Conflict({
        message: `the session token in WF_SESSION_TOKEN is refused (${caller.reason}): run it from the session its run filed, or from your own shell, where none is set. ${notDone}`,
        details: { kind: 'Factory', name: factory, causes: [{ reason: caller.reason }] },
      }),
    );
  const verdict = upgradeFiler(caller.kind, true);
  if (verdict.kind === 'refused')
    return yield* Effect.fail(
      new Forbidden({
        message: `this takes code to run from a catalog nobody vouched for, so only a person files it, not an agent's session: type ${line} yourself, or file it on the board. ${notDone}`,
        details: { kind: 'Factory', name: factory, causes: [{ reason: 'PersonOnly' }] },
      }),
    );
});
