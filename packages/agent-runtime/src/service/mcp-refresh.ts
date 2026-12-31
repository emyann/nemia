/**
 * The refresh of what the sessions at work read and may not refresh, on the engine's tick: the MCP tokens the runtime holds
 * (`harness/mcp-handed.ts`), the copies of Claude Code's own sign-ins a walled session was handed (`harness/claude/handed.ts`), and the
 * copy of the sign-in of a harness whose sessions have a home of their own (`HarnessSpec.home`), so the host asks for a new one before the
 * old one lapses. Each is a source (`RefreshSource`), and one loop paces them all. Level-triggered: each pass reads the tasks in flight and
 * the tokens on disk afresh, starts what is due in the background, and answers when the next is, which the tick's report carries
 * (`TickReport.dueInMs`). A token no session in flight uses is left alone until one starts, which refreshes it first (`tokened`,
 * `claudeHandedOn`, `ownHomeOps`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, type Scope } from 'effect';
import type { RefreshTurnOf } from '../../contracts/mcp-token.contract.ts';
import { elapsedMs, type Instant } from '../core/clock.ts';
import { instantNow } from '../core/engine/now.ts';
import type { TaskView } from '../core/engine/index.ts';
import { turnOf } from '../core/turn.ts';
import { configForTurn } from '../harness/args.ts';
import { claudeSourcesOf, type ClaudeHandedAt } from '../harness/claude/handed.ts';
import type { HandedCopy } from '../harness/detached/own-home.ts';
import { heldToken, tokenLeftMs, tokenRecordsOf } from '../harness/mcp-token.ts';
import { serversNow, type Secrets } from '../harness/secret-env.ts';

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

/**
 * One token the host keeps fresh: `id`, the same on every pass; `leftMs`, how long from `now` until it is due, none or less once it is,
 * null for never; and `renew`, which refreshes it.
 */
export type RefreshSource = {
  readonly id: string;
  readonly leftMs: (now: number) => number | null;
  readonly renew: () => Promise<unknown>;
};

/** What a pass's views are read for. */
type Viewed = Pick<TaskView, 'state'>;

/**
 * The state and configuration each task in flight of `views` was started with: none settled, nor with no attempt at work. Its servers are
 * given the values their secrets have now, since a token is found by its server's headers; one with a secret that has none is left out.
 */
const inFlight = (views: readonly Viewed[], secrets: Secrets | undefined) =>
  views.flatMap(({ state }) => {
    const attempt = state.attempts.at(-1);
    if (state.settled !== null || attempt === undefined || attempt.endedAt !== null) return [];
    const config = configForTurn(state.config, turnOf(state, attempt.turn ?? 0).config);
    const given = config?.mcp === undefined ? config : { ...config, mcp: serversNow(secrets, config.mcp, state.taskId).servers };
    return [{ state, cwd: state.cwd, config: given }];
  });

/**
 * The tokens the runtime holds itself for the servers of the tasks in flight, as sources.
 * @param root The engine's store root, where the tokens are held.
 * @param secrets What the engine gives, or none.
 */
export const heldSources = (root: string, secrets?: Secrets) => (views: readonly Viewed[]) =>
  inFlight(views, secrets).flatMap(({ config }) =>
    tokenRecordsOf(root, config?.mcp).map(
      ([, record]) => ({ id: record, leftMs: (now) => tokenLeftMs(record, now), renew: () => heldToken(record) }) satisfies RefreshSource,
    ),
  );

/**
 * The copies of Claude Code's own sign-ins handed to the walled sessions in flight, as sources (`claudeSourcesOf`).
 * @param at Where the copies are made and how Claude Code is asked.
 * @param isClaude Whether a task filed for this harness, undefined for the engine's default, runs on Claude Code.
 * @param secrets What the engine gives, or none.
 */
export const claudeSources =
  (at: ClaudeHandedAt, isClaude: (harness: string | undefined) => boolean, secrets?: Secrets) => (views: readonly Viewed[]) =>
    claudeSourcesOf(
      at,
      inFlight(views, secrets).filter(({ state }) => isClaude(state.harness)),
    ) satisfies RefreshSource[];

/**
 * The copy of a harness's sign-in its walled sessions in flight read, as a source, where one was handed it (its folder is there).
 * @param copy The copy, as the harness keeps it (`OwnHome.signIn`).
 * @param isOn Whether a task filed for this harness, undefined for the engine's default, runs on the harness.
 */
export const homeSources = (copy: HandedCopy, isOn: (harness: string | undefined) => boolean) => (views: readonly Viewed[]) =>
  (inFlight(views, undefined).some(({ state }) => isOn(state.harness)) && fs.existsSync(path.dirname(copy.file))
    ? [{ id: copy.file, leftMs: copy.leftMs, renew: () => copy.settled().then(() => undefined) }]
    : []) satisfies RefreshSource[];

/**
 * What a tick does for the tokens of the tasks it viewed: starts each refresh that is due, in `scope` and never waited for, and answers
 * how many milliseconds until the next, null for none. A refresh once started is not cut as `scope` closes, which waits for it: the
 * provider may have ended the old refresh token already. When each was last asked for is kept in memory, set as the ask starts.
 * @param scope The engine's scope, which the refreshes run in.
 * @param sourcesOf What the tasks a pass viewed need kept fresh, read at each pass.
 * @param retryMs The pause between two asks for one token, `REFRESH_RETRY_MS` where absent.
 */
export const tokensKept = (
  scope: Scope.Scope,
  sourcesOf: (views: readonly Viewed[]) => readonly RefreshSource[],
  retryMs: number = REFRESH_RETRY_MS,
) => {
  const tried = new Map<string, Instant>();
  return Effect.fnUntraced(function* (views: readonly Viewed[]) {
    const sources = new Map(sourcesOf(views).map((source) => [source.id, source]));
    for (const id of tried.keys()) if (!sources.has(id)) tried.delete(id);
    let next: number | null = null;
    for (const [id, source] of sources) {
      const now = instantNow();
      const last = tried.get(id);
      const turn = refreshTurnOf(source.leftMs(now.at), last === undefined ? null : Math.max(0, elapsedMs(last, now)), retryMs);
      if (turn === null) continue;
      if (turn === 0) {
        tried.set(id, now);
        yield* Effect.promise(() => source.renew().catch(() => undefined)).pipe(
          Effect.forkIn(scope, { startImmediately: true, uninterruptible: true }),
        );
      }
      const wait = turn === 0 ? retryMs : turn;
      next = next === null ? wait : Math.min(next, wait);
    }
    return next;
  });
};
