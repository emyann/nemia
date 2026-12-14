/**
 * A harness's own account signed in to from the board: the engine asked to hold the sign-in (`harnessSignIn`), read it
 * (`harnessSignInState`), take the one-time code the person pasted back (`harnessSignInCode`) or end it (`harnessSignInCancel`). The
 * code is handed to the engine and no further: it is in no answer, no refusal and no record.
 *
 * The harness reads the token variable before a stored sign-in, so a sign-in takes effect only once the daemon stops handing its
 * sessions the token it loaded from the store (`dropKeptToken`): a sign-in that connects takes the kept token away, file and variable,
 * and sweeps the needs once so the readiness read says the new state. A variable the daemon's own environment set is never changed, and
 * a sign-in is refused before it starts while one is set, naming the fix.
 *
 * Not a command of the table, so no CLI verb: a sign-in waits on a person.
 */
import { Effect } from 'effect';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { EngineService, type HarnessSignInState } from '../runtime-client.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { needsOnce, NeedsMemory } from '../needs/needs.verb.ts';
import { dropKeptToken, tokenOriginOf, TOKEN_NAME, TOKEN_VARIABLE } from './sign-in.store.ts';

/** Whether a sign-in in each word has signed the account in: only a connected one has. */
const CONNECTED: Readonly<Record<HarnessSignInState['state'], boolean>> = {
  none: false,
  waiting: false,
  connected: true,
  expired: false,
  failed: false,
};

/** The engine's state of `harness`'s sign-in as the api serves it: named by its harness. */
const served = (harness: string) => (state: HarnessSignInState) => ({ harness, ...state });

/** A refusal of the engine's, in a refusal's kind: a sign-in that waits, or a code with none waiting, is a `Conflict`; no account
 * sign-in, `NotFound`; any other `Invalid`. */
const kindOf = (e: { readonly message: string; readonly reason: string }) =>
  e.reason === 'held' || e.reason === 'none-waiting'
    ? new Conflict({ message: e.message })
    : e.reason === 'no-account-sign-in'
      ? new NotFound({ message: e.message })
      : new Invalid({ message: e.message });

/**
 * A sign-in of `harness` started: the address to open and when it stops waiting. Refused (`Invalid`) while the daemon's own environment
 * sets the token variable, naming it, since the harness reads it before a sign-in and the board never changes it.
 * @param harness The harness whose account is signed in.
 * @param env The daemon's environment.
 * @param home The store's root.
 */
export const harnessSignIn = Effect.fn('harnessSignIn')(function* (harness: string, env: Record<string, string | undefined>, home: string) {
  if (harness === DEFAULT_HARNESS && tokenOriginOf(env, home) === 'given')
    return yield* Effect.fail(
      new Invalid({
        message: `the daemon's own environment sets ${TOKEN_VARIABLE}, which ${harness} reads before a sign-in, so a sign-in here would take no effect, and the board does not change the daemon's environment: take it out of the service's environment (its unit or shell), then nemia service restart, then sign in again. A token kept with nemia ${TOKEN_NAME} set is taken away by the sign-in itself.`,
      }),
    );
  const e = yield* EngineService;
  return yield* e.harnessSignIn(harness).pipe(Effect.mapError(kindOf), Effect.map(served(harness)));
});

/** The state of `harness`'s last sign-in on this engine, from memory: `none`, `waiting`, `connected`, `expired` or `failed`. */
export const harnessSignInState = Effect.fn('harnessSignInState')(function* (harness: string) {
  const e = yield* EngineService;
  return yield* e.harnessSignInState(harness).pipe(Effect.mapError(kindOf), Effect.map(served(harness)));
});

/**
 * The code the person pasted back, handed to `harness`'s waiting sign-in: answers the state it ends in. Where it connects, a token the
 * store kept is taken away (`dropKeptToken`) and the needs swept once, where the process keeps a memory of them. Refused where none waits
 * (`Conflict`) and where the paste is no code (`Invalid`, saying what it was, never its text).
 * @param harness The harness whose waiting sign-in takes the code.
 * @param code What the person pasted.
 * @param env The daemon's environment.
 * @param home The store's root.
 */
export const harnessSignInCode = Effect.fn('harnessSignInCode')(function* (
  harness: string,
  code: string,
  env: Record<string, string | undefined>,
  home: string,
) {
  const e = yield* EngineService;
  const state = yield* e.harnessSignInCode(harness, code).pipe(Effect.mapError(kindOf));
  if (!CONNECTED[state.state] || harness !== DEFAULT_HARNESS) return served(harness)(state);
  dropKeptToken(env, home);
  const memo = yield* NeedsMemory;
  if (memo !== undefined) yield* Effect.ignore(needsOnce(memo));
  return served(harness)(state);
});

/** `harness`'s waiting sign-in cancelled: its state reads `none`. */
export const harnessSignInCancel = Effect.fn('harnessSignInCancel')(function* (harness: string) {
  const e = yield* EngineService;
  return yield* e.harnessSignInCancel(harness).pipe(Effect.mapError(kindOf), Effect.map(served(harness)));
});
