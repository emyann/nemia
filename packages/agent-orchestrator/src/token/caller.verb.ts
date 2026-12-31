/**
 * Who a request is from, by the token it presents and what its route needs of one (`sessionCaller`): the record of a standing token
 * read by its digest first, then the record of a session's (`TokenDoor`), whether that session is still the live one judged afresh against
 * the run's record and the engine (`liveSession`), then the pure judgement (`callerOf`). Remembers nothing between requests: a session's
 * token ends with its try, and its record is deleted by the token sweep (`sweep.verb.ts`) once it has ended; a standing one ends with its
 * record, removed by name; no list of revoked ones is kept. What the api reads of the
 * tokens, re-exported here so the package's entry names it from one module.
 */
import { Clock, Effect } from 'effect';
import { EngineService, asked } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { factoriesServed } from '../program/record.store.ts';
import { RunId } from '../record/record.model.ts';
import { callerOf, tokenLife, tokenRunOf, tokenTaskOf, type CallerOf, type TokenNeed } from './token.ts';
import { TokenDoor, standingOf, tokenDigest, type TokenFiled } from './token.store.ts';

export { type CallerOf, type StandingRecord, type TokenNeed } from './token.ts';
export { TokenDoor, tokenDoorAt, tokenDigest, type StandingTokenFiled, type TokenFiled } from './token.store.ts';
export { SESSION_TOKEN } from '../filed/filed.ts';

/** What the engine says of the task `task`: whether it was filed and whether it has settled. */
const taskOf = Effect.fnUntraced(function* (task: string) {
  const { state } = yield* asked('view', (yield* EngineService).view(task));
  return tokenTaskOf(state);
});

/**
 * Whether the session a token was minted for is still the live one: for a step's, its run is there and not called off, the step's
 * current task is the token's (a later try or round files another) or one of its current check tasks (a check acts as the step's agent),
 * and that task has not settled; for a session that is no run's
 * (Nemia's), its task has not settled, the keeper filing her anew under another once she was stopped.
 */
const liveSession = Effect.fn('liveSession')(function* (record: TokenFiled) {
  const run = record.run === null ? undefined : yield* (yield* RunDoor).runs.find(RunId.read(record.run), () => {});
  const of = tokenRunOf(record, run);
  if (tokenLife(of, { filed: true, settled: false }) !== 'live') return false;
  return tokenLife(of, yield* taskOf(record.task)) === 'live';
});

/**
 * The caller a request is, from the token it presents (`undefined`: it presents none) and what its route needs of one (`need`, `none`
 * where not said): with none, the user `owner` where the route needs none and refused `TokenRequired` where it needs one; a standing
 * token,
 * the user it signs in under its name, or refused `TokenExpired` once its expiry has passed; refused `UnknownToken`
 * where the store keeps no record of it, `UserTokenRequired` for a session's where
 * the route needs a standing one, `SessionEnded` where its session is no longer the live one, and otherwise its agent in its factory,
 * run and step (`callerOf`); a program factories share, in none, is told with those it serves now, off the programs' record at each
 * request, so one it no longer serves is out of its reach at once. Reads the store's root off the program (`StoreRoot`, through
 * `TokenDoor`), the run off `RunDoor` and the task off the engine (`EngineService`), each only where the judgement turns on it.
 */
export const sessionCaller = Effect.fn('sessionCaller')(function* (token: string | undefined, need: TokenNeed = 'none') {
  const now = yield* Clock.currentTimeMillis;
  if (token === undefined) return callerOf(false, need, null, null, false, now);
  const door = yield* TokenDoor;
  const kept = yield* door.standing.read(tokenDigest(token));
  const standing = kept === null ? null : standingOf(kept);
  const record = standing !== null ? null : yield* door.tokens.read(token);
  const live = record === null || need === 'standing' ? false : yield* liveSession(record);
  const caller: CallerOf = callerOf(true, need, standing, record, live, now);
  if (caller.kind !== 'agent' || record === null || record.holds !== 'program' || record.factory !== null) return caller;
  const home = yield* StoreRoot;
  const serves = yield* Effect.sync(() => factoriesServed(home, record.task));
  return { ...caller, shared: { task: record.task, serves } } satisfies ProposalCaller;
});
