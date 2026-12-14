/**
 * The readiness group's handlers (`objects`' `ReadinessGroup`): whether this machine is ready to run the store's workflows, and a need's
 * fix started, read and followed, each the orchestrator's own (`readinessOf`, `startFix`, `fixOf`, `followFix`) run over the request's
 * services (`inRequest`), its refusals answered by the one map (`answeredWrite`, objects/refused.ts).
 *
 * - `GET /api/readiness` — the read, piece by piece (`readinessOf`), over the machine's facts (`Facts`, the app's environment the one it
 *   listens under) and the app's memory of its needs (`needsMemoryLayer`, app.ts), which the daemon's sweep fills: none swept yet, the
 *   checks are run now. A harness's install piece carries the last install the server started of it (`lastInstall`: the fix's id, its
 *   phase and its exit code), so a reload, another browser or a shell reads the same install.
 * - `POST /api/readiness/fixes` — a need's fix filed on the engine as a command task (`startFix`), answered as it is filed (`pending`),
 *   or, where the same fix of that need is still pending or running, answered as it stands with nothing filed.
 *   Refused 404 (`NotFound`) for no such need, factory or workflow; 422 (`Invalid`) for a workflow named without its factory, an index or
 *   an answer amiss, a fix a person types on the server (naming its command), and a workflow's or a repository's fix of a factory not
 *   trusted, naming `nemia factory trust <factory>`; 409 (`Conflict`) for a fix that takes a need away while an unfinished run needs it,
 *   naming `nemia cancel <run>` for each; 403 (`Forbidden`) unless the caller's roles grant it (`admin`'s alone), since a fix acts on the
 *   machine outside a step's fence.
 * - `GET /api/readiness/fixes/:id` — the fix as it stands (`fixOf`): its phase, the tail of what it printed, its exit code once settled.
 *   404 for an id no fix was started under.
 * - `GET /api/readiness/fixes/:id/output` — what the fix prints, followed, as server-sent events (`followFix`): an `output` event a chunk
 *   of text, from its first byte, then `ended`, its data the `Fix` as JSON, after which the stream closes. 404 before the stream opens for
 *   an id no fix was started under; a read that fails on the way ends the stream, and a `GET` of the fix says where it stands.
 * - `POST /api/readiness/turns` — one tiny real turn through an installed, signed-in harness, filed on the engine as a job of it under a
 *   spend cap and a deadline (`startTurn`), or the one of it still running. 404 for a harness that runs none; 422 while it is not
 *   installed or not signed in, naming the fix; 403 unless the caller's roles grant it (`admin`'s alone), since a turn spends
 * the person's money or quota.
 * - `POST /api/readiness/sign-ins/:harness`, `GET` the same path, `POST …/code` and `DELETE` the first — a harness's own account signed in
 *   to from the board (`harnessSignIn`, `harnessSignInState`, `harnessSignInCode`, `harnessSignInCancel`): the address to open, its state,
 *   the one-time code pasted back, and a cancel. The code is handed to the engine and kept nowhere; no answer, refusal or log quotes it.
 *   404 for a harness with no account sign-in; 422 for a paste that is no code (a token or key is named as one to revoke) and for a
 *   daemon whose own environment sets the token variable; 409 for a sign-in that already waits or a code with none waiting; 403 unless
 *   the caller's roles grant it (`admin`'s alone, the reads `view` and `edit` may make). The MCP port offers none of them.
 * - `GET /api/readiness/turns/:id` — the turn as it stands (`turnOf`): running, passed on its answer with its cost, or failed saying why.
 *   404 for an id no turn was started under.
 */
import { Context, Effect, Stream } from 'effect';
import { readsBounded } from '../objects/answer-bound.ts';
import {
  followFix,
  fixOf,
  harnessSignIn,
  harnessSignInCancel,
  harnessSignInCode,
  harnessSignInState,
  liveFacts,
  readinessOf,
  startFix,
  startTurn,
  turnOf,
  type FixFollowed,
  type ReadinessFacts,
} from 'agent-orchestrator';
import { Api, type FixStreamEvent } from 'objects';
import { answered, answeredWrite } from '../objects/refused.ts';

/**
 * The machine's facts the readiness read asks, over the environment `env` the api listens under: the process's own (`liveFacts`) by
 * default, a test's where its app's layer gives another (`Layer.succeed(Facts, …)`), so its read runs no command of the machine's.
 */
export const Facts = Context.Reference<(env: NodeJS.ProcessEnv) => ReadinessFacts>('api/readiness/Facts', {
  defaultValue: () => (env) => ({ ...liveFacts(), env }),
});

/** A piece of a fix's follow as the stream's event: a chunk printed (`output`), or the fix ended (`ended`, the `Fix` as JSON). */
const eventOf = (followed: FixFollowed) =>
  (followed.kind === 'output'
    ? { event: 'output', data: followed.text }
    : { event: 'ended', data: JSON.stringify(followed.fix) }) satisfies FixStreamEvent;

export const readinessHandlers = readsBounded(Api, 'readiness', (handlers) =>
  handlers
    .handle('read', () => answeredWrite((s) => s.inRequest(Effect.flatMap(Facts, (facts) => readinessOf(facts(s.env))))))
    .handle('fix', ({ payload }) => answeredWrite((s) => s.inRequest(startFix(payload))))
    .handle('fixOf', ({ params }) => answeredWrite((s) => s.inRequest(fixOf(params.id))))
    .handle('turn', ({ payload }) => answeredWrite((s) => s.inRequest(startTurn(payload))))
    .handle('turnOf', ({ params }) => answeredWrite((s) => s.inRequest(turnOf(params.id))))
    .handle('signIn', ({ params }) => answeredWrite((s) => s.inRequest(harnessSignIn(params.harness, s.env, s.home))))
    .handle('signInState', ({ params }) => answeredWrite((s) => s.inRequest(harnessSignInState(params.harness))))
    .handle('signInCode', ({ params, payload }) =>
      answeredWrite((s) => s.inRequest(harnessSignInCode(params.harness, payload.code, s.env, s.home))),
    )
    .handle('signInCancel', ({ params }) => answeredWrite((s) => s.inRequest(harnessSignInCancel(params.harness))))
    .handle('fixOutput', ({ params }) =>
      answered(async (s) => {
        const context = await s.inRequest(Effect.context());
        const followed = await s.inRequest(followFix(params.id));
        return followed.pipe(
          Stream.map(eventOf),
          Stream.catch(() => Stream.empty),
          Stream.provideContext(context),
        );
      }),
    ),
);
