/**
 * The refresh of the MCP tokens the sessions at work use, on the engine's tick: a session only reads its token
 * (`harness/mcp-handed.ts`), so the host asks for a new one before the old one lapses. Level-triggered: each pass reads the tasks in
 * flight and the tokens on disk afresh, starts what is due in the background, and answers when the next is, which the tick's report
 * carries (`TickReport.dueInMs`). A token no session in flight uses is left alone until one starts, which refreshes it first (`tokened`).
 */
import { Effect, type Scope } from 'effect';
import type { RefreshTurnOf } from '../../contracts/mcp-token.contract.ts';
import { elapsedMs, type Instant } from '../core/clock.ts';
import { instantNow } from '../core/engine/now.ts';
import type { TaskView } from '../core/engine/index.ts';
import { turnOf } from '../core/turn.ts';
import { configForTurn } from '../harness/args.ts';
import { heldToken, tokenLeftMs, tokenRecordsOf } from '../harness/mcp-token.ts';

/** The pause between two asks for one token, where the first did not reach the provider. */
export const REFRESH_RETRY_MS = 30_000;

/**
 * How long until the host asks the provider for a new token, null for never (`contracts/mcp-token.contract.ts`).
 * @param leftMs How long until the token is due, none or less once it is, null for one that never lapses.
 * @param triedMs How long ago this process last asked, null where it has not.
 * @param retryMs The pause between two asks.
 * @public
 */
export const refreshTurnOf: RefreshTurnOf = (leftMs, triedMs, retryMs) => {
  if (leftMs === null || leftMs > 0) return leftMs;
  return triedMs !== null && triedMs < retryMs ? retryMs - triedMs : 0;
};

/** The records of the remote servers `state`'s session was started with, none for a task settled or with no attempt in flight. */
const recordsOf = (root: string, state: TaskView['state']) => {
  const attempt = state.attempts.at(-1);
  if (state.settled !== null || attempt === undefined || attempt.endedAt !== null) return [];
  const config = configForTurn(state.config, turnOf(state, attempt.turn ?? 0).config);
  return tokenRecordsOf(root, config?.mcp).map(([, record]) => record);
};

/**
 * What a tick does for the tokens of the tasks it viewed: starts each refresh that is due, in `scope` and never waited for, and answers
 * how many milliseconds until the next, null for none. A refresh once started is not cut as `scope` closes, which waits for it: the
 * provider may have ended the old refresh token already. When each was last asked for is kept in memory, set as the ask starts.
 * @param root The engine's store root, where the tokens are held.
 * @param scope The engine's scope, which the refreshes run in.
 * @param retryMs The pause between two asks for one token, `REFRESH_RETRY_MS` where absent.
 */
export const tokensKept = (root: string, scope: Scope.Scope, retryMs: number = REFRESH_RETRY_MS) => {
  const tried = new Map<string, Instant>();
  return Effect.fnUntraced(function* (views: readonly Pick<TaskView, 'state'>[]) {
    const records = new Set(views.flatMap((v) => recordsOf(root, v.state)));
    for (const record of tried.keys()) if (!records.has(record)) tried.delete(record);
    let next: number | null = null;
    for (const record of records) {
      const now = instantNow();
      const last = tried.get(record);
      const turn = refreshTurnOf(tokenLeftMs(record, now.at), last === undefined ? null : Math.max(0, elapsedMs(last, now)), retryMs);
      if (turn === null) continue;
      if (turn === 0) {
        tried.set(record, now);
        yield* Effect.promise(() => heldToken(record).catch(() => undefined)).pipe(
          Effect.forkIn(scope, { startImmediately: true, uninterruptible: true }),
        );
      }
      const wait = turn === 0 ? retryMs : turn;
      next = next === null ? wait : Math.min(next, wait);
    }
    return next;
  });
};
