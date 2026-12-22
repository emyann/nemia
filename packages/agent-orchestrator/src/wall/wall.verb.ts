/**
 * `nemia bare [allow | off]`: whether this store's sessions may run with no wall on a machine that cannot make one, read bare, allowed and
 * taken back. The machine is read by the engine (`Engine.wall`) and the person's word off the store (`bare.store.ts`), afresh at each
 * call. Only a user changes it: the api's roles judge the route first, and an agent's session is refused here whatever they grant.
 */
import { Effect, Schema } from 'effect';
import { BARE_WORDS } from 'objects';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import type { Served } from '../command/entry.verb.ts';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { oneLine } from '../record/record.ts';
import { Conflict, Forbidden, NotFound } from '../refusal/refusal.ts';
import { EngineService, tried } from '../runtime-client.ts';
import { sessionCaller } from '../token/caller.verb.ts';
import { putBare, readBare, removeBare } from './bare.store.ts';
import { wallOf } from './read.verb.ts';
import { ALLOW_LINE, bareChange } from './wall.ts';

/** The machine's wall and the person's word on this store: what `GET /api/wall` and `nemia bare` answer. */
export const wallNowRead = Effect.fn('wallNowRead')(function* () {
  return yield* wallOf(yield* EngineService, yield* StoreRoot);
});

/** Refused, `Forbidden`, `PersonOnly`, where `caller` is an agent's or a step's session. */
const aPersonAlone = (caller: ProposalCaller, line: string) =>
  bareChange(caller.kind) === 'changes'
    ? Effect.void
    : Effect.fail(
        new Forbidden({
          message: `only a person says whether sessions run with no wall, not an agent's session: type ${line} in your own shell. Nothing changed.`,
          details: { causes: [{ reason: 'PersonOnly' }] },
        }),
      );

/**
 * The person's word that this store's sessions may run with no wall: written, or the one that stands kept as it is. Answers the wall as it
 * reads then.
 * @param caller Who allows it: a user, or refused.
 * @param why Why, in the person's words, where they said.
 */
export const allowBare = Effect.fn('allowBare')(function* (caller: ProposalCaller, why?: string) {
  yield* aPersonAlone(caller, ALLOW_LINE);
  const home = yield* StoreRoot;
  const said = oneLine(why ?? '', Infinity);
  const by = caller.kind === 'user' ? caller.name : caller.agent;
  if (readBare(home) === undefined)
    yield* tried(() => putBare(home, { at: new Date().toISOString(), by, ...(said ? { why: said } : {}), actor: actorOf(caller) }));
  return yield* wallNowRead();
});

/**
 * The person's word taken back: where the machine cannot wall, no session starts from then on. Refused `NotFound` where none stands.
 * @param caller Who takes it back: a user, or refused.
 */
export const disallowBare = Effect.fn('disallowBare')(function* (caller: ProposalCaller) {
  yield* aPersonAlone(caller, 'nemia bare off');
  if (!removeBare(yield* StoreRoot))
    return yield* Effect.fail(
      new NotFound({
        message: `nobody allowed this store's sessions to run with no wall: nemia bare says how the machine stands`,
        details: { causes: [{ reason: 'BareNotAllowed' }] },
      }),
    );
  return yield* wallNowRead();
});

/** What `nemia bare` takes: what to set, nothing for the read, and why. */
export const BareInput = Schema.Struct({
  set: Schema.optionalKey(Schema.Literals(['allow', 'off'])),
  why: Schema.optionalKey(Schema.String),
});
export type BareInput = typeof BareInput.Type;

/** `nemia bare` run in this process: the caller is the one the session's token names, a person from a shell. */
export const BARE: Served<Effect.Success<ReturnType<typeof wallNowRead>>, BareInput> = {
  ...BARE_WORDS,
  input: BareInput,
  handler: ({ set, why }) =>
    Effect.gen(function* () {
      if (set === undefined) return yield* wallNowRead();
      const caller = yield* sessionCaller(yield* setting('sessionToken'));
      if (caller.kind === 'refused')
        return yield* Effect.fail(
          new Conflict({
            message: `the session token in WF_SESSION_TOKEN is refused (${caller.reason}): run it from your own shell, where none is set. Nothing changed.`,
            details: { causes: [{ reason: caller.reason }] },
          }),
        );
      return yield* set === 'allow' ? allowBare(caller, why) : disallowBare(caller);
    }),
};
