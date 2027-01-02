/**
 * A factory's program started again as a person asks (`programRestarted`), as `kubectl rollout restart` does: `programRestart` says what
 * is done to its task, and the programs' controller files it again (`program.verb.ts`), so its process starts with the values its Secrets
 * hold then, and never beside the one before it. Nothing is written beside the engine's own record of the task, so a daemon killed in
 * between goes on from it. Restarting one that factories share stops it for each, so it takes a role over every factory.
 *
 * A verb: it reaches the runtime through the client (`Engine`), run by the api.
 */
import { Effect } from 'effect';
import { grantCallerOf, type ProposalCaller } from '../caller/index.ts';
import { declaredProgram, programObject } from '../factory/object/program.verb.ts';
import { awaitedKeyFixes } from '../fixes/index.ts';
import { ENGINE_MOVED, writesPublished } from '../pace/pace.store.ts';
import { Conflict, Forbidden } from '../refusal/refusal.ts';
import { grantAnswered } from '../role/grant.verb.ts';
import { asked, type Engine } from '../runtime-client.ts';
import { programAwaits } from './awaits.verb.ts';
import { programRestart } from './program.ts';
import { taskOf } from './program.verb.ts';
import { programsKept } from './record.store.ts';

/** Refuses who may not restart the program `name` everywhere it runs, since factories share it. */
const everywhereAllowed = Effect.fnUntraced(function* (caller: ProposalCaller, name: string) {
  const request = { verb: 'create', resource: 'programs', subresource: 'restart', name, factory: null, run: null } as const;
  if ((yield* grantAnswered(request, grantCallerOf(caller))).decision === 'granted') return;
  return yield* Effect.fail(
    new Forbidden({
      message: `the program ${name} is one process several factories share, so only the owner, or someone a ClusterRoleBinding lets create programs/restart in every factory, restarts it: ask them. Nothing was stopped.`,
      details: { kind: 'Program', name, causes: [{ reason: 'Ungranted' }] },
    }),
  );
});

/**
 * The program `name` of the factory `namespace` started again, and the program as it reads after: a live one asked to stop, which the
 * controller files again once it ended; one that is down forgotten, so the controller files it; one that is to start already, or that waits
 * for what its status says, left as it is. Refused (`Conflict`, `SecretAwaited`) where it runs and a key it names has no value, since it
 * would stop and not start; and (`Forbidden`, `Ungranted`) where factories share it and the caller's role is not over every one.
 * @param e The engine the program's task is read from and stopped in.
 * @param home The store's root folder.
 * @param namespace The factory's name.
 * @param name The program's name.
 * @param caller Who asks.
 */
export const programRestarted = Effect.fn('programRestarted')(function* (
  e: Engine,
  home: string,
  namespace: string,
  name: string,
  caller: ProposalCaller,
) {
  const d = yield* declaredProgram(home, namespace, name);
  const { id, shared, ahead, without } = taskOf(yield* programsKept(home), d);
  if (shared) yield* everywhereAllowed(caller, name);
  if (ahead || without) return yield* programObject(e, home, namespace, name);
  const { state } = yield* asked('view', e.view(id));
  const { said, uses } = yield* programAwaits(d);
  const act = programRestart({
    filed: Boolean(state.filedAt),
    settled: Boolean(state.settled),
    stopRequested: Boolean(state.stopRequested),
    awaits: said.length > 0,
  });
  if (act === 'SecretAwaited')
    return yield* Effect.fail(
      new Conflict({
        message: `the program ${name} runs, and would not start again: ${said.join('; ')}. It was not stopped.`,
        details: { kind: 'Program', name, causes: [{ reason: 'SecretAwaited' }], remedies: awaitedKeyFixes(namespace, uses) },
      }),
    );
  if (act === 'Stop') yield* asked('stop', e.stop(id).pipe(Effect.catchTag('StopRefused', () => Effect.void)));
  if (act === 'Forget') yield* asked('forget', e.forget([id], { yes: true }));
  if (act !== 'Nothing') yield* writesPublished([ENGINE_MOVED]);
  return yield* programObject(e, home, namespace, name);
});
