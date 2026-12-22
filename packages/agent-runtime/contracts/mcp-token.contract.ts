/**
 * The decisions of a held MCP token's life: when the host refreshes it, what a host process does that finds the refresh lock taken, and
 * what a session is handed. Only the host refreshes (agent-runtime, src/harness/mcp-token.ts); a session reads (src/harness/mcp-handed.ts).
 *
 * The lock's, `refreshLockOf`: a process that wants to refresh a token while another holds its lock. A provider that rotates its
 * refresh tokens takes each one once, and GitHub's refresh ends the old access token and the old refresh token both, so two refreshes
 * of one token at once leave one process with a refusal that would drop the token for every session. So a refresh runs under a lock
 * file beside the token, taken whole or not at all, and a process that finds it taken decides here what to do.
 *
 * - `refreshLockOf`: given what the lock file says of its holder and how long this process has waited on it, whether it waits on
 *   (`wait`), breaks a lock its holder left behind (`break`), or stops waiting and hands the token it read as it stands (`stand`).
 * - `refreshTurnOf`: how long until the host asks the provider for a new token, on behalf of the sessions at work: nothing where it is due
 *   now, and no moment where the token never lapses. A refresh that did not reach the provider is asked again after a pause.
 * - `tokenHandOf`: what a session's helper does with the token it reads: hands it (`hand`), looks again while the host says a refresh is
 *   under way (`wait`), since the provider ends the old token before the new one is written, or hands none (`none`).
 *
 * The I/O around it — the lock taken by an exclusive create, its holder read and judged alive by its pid and start, the pause between
 * two looks — is the caller's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the lock file says of the process that holds it: a process still running, the one that wrote it (`live`); one gone, or a pid
 * another process has taken since (`gone`); or nothing a reader can read, a file created and not yet written, or written by a process
 * that died between the two (`unreadable`).
 */
export type LockHolder = 'live' | 'gone' | 'unreadable';

/** What the process that found the lock taken does: looks again (`wait`), removes it (`break`), or hands the token as read (`stand`). */
export type LockStep = 'wait' | 'break' | 'stand';

/** The largest wait or bound, in whole milliseconds, a clock gives: half of 2^53, so that no sum of two rounds. */
const CLOCK_BOUND = 2 ** 52;

const refreshLockSpec = spec<(holder: LockHolder, waitedMs: number, boundMs: number) => LockStep>({
  requires: ({ input: [, waitedMs, boundMs] }) =>
    Number.isInteger(waitedMs) &&
    waitedMs >= 0 &&
    waitedMs <= CLOCK_BOUND &&
    Number.isInteger(boundMs) &&
    boundMs >= 0 &&
    boundMs <= CLOCK_BOUND,
  ensures: {
    aGoneHolderIsBroken: {
      description: 'A lock whose holder is gone is broken at once, so a refresh that died never stops the next one',
      condition: ({ input: [holder], output }) => holder !== 'gone' || output === 'break',
    },
    aLiveHolderIsWaitedForWithinTheBound: {
      description: 'A refresh another running process is making is waited for, within the bound, and never made twice',
      condition: ({ input: [holder, waitedMs, boundMs], output }) => holder !== 'live' || waitedMs >= boundMs || output === 'wait',
    },
    pastTheBoundTheTokenStandsAsRead: {
      description: 'Past the bound, a process waiting on a running refresh hands the token as it read it, rather than refresh it again',
      condition: ({ input: [holder, waitedMs, boundMs], output }) => holder !== 'live' || waitedMs < boundMs || output === 'stand',
    },
    anUnreadableLockIsWaitedForWithinTheBound: {
      description: 'A lock not yet written is waited for within the bound, since its holder may be writing it',
      condition: ({ input: [holder, waitedMs, boundMs], output }) => holder !== 'unreadable' || waitedMs >= boundMs || output === 'wait',
    },
    anUnreadableLockIsBrokenPastTheBound: {
      description: 'A lock still unreadable past the bound was left by a process that died writing it, and is broken',
      condition: ({ input: [holder, waitedMs, boundMs], output }) => holder !== 'unreadable' || waitedMs < boundMs || output === 'break',
    },
  },
});
export type RefreshLockOf = Implementation<typeof refreshLockSpec>;

/** Whether `ms` is a whole number of milliseconds a clock gives, none or more. */
const span = (ms: number) => Number.isInteger(ms) && ms >= 0 && ms <= CLOCK_BOUND;

/** Whether `ms` is a whole number of milliseconds a clock gives, on either side of zero. */
const instant = (ms: number) => Number.isInteger(ms) && ms >= -CLOCK_BOUND && ms <= CLOCK_BOUND;

/** Whether a refresh was tried less than `retryMs` ago. */
const triedLately = (triedMs: number | null, retryMs: number) => triedMs !== null && triedMs < retryMs;

const refreshTurnSpec = spec<(leftMs: number | null, triedMs: number | null, retryMs: number) => number | null>({
  /**
   * `leftMs` is the time until the token is due, none or less once it is, null for one that never lapses; `triedMs` how long ago this
   * process last asked, null where it has not; `retryMs` the pause between two asks.
   */
  requires: ({ input: [leftMs, triedMs, retryMs] }) =>
    (leftMs === null || instant(leftMs)) && (triedMs === null || span(triedMs)) && span(retryMs),
  ensures: {
    aTokenThatNeverLapsesIsNeverRefreshed: {
      description: 'A token with no expiry owes no refresh, at no moment',
      condition: ({ input: [leftMs], output }) => leftMs !== null || output === null,
    },
    aTokenNotDueIsRefreshedWhenItFallsDue: {
      description: 'A token not yet due is refreshed at the moment it falls due, neither before nor after',
      condition: ({ input: [leftMs], output }) => leftMs === null || leftMs <= 0 || output === leftMs,
    },
    aDueTokenIsRefreshedNow: {
      description: 'A due token no refresh was tried for lately is refreshed at once',
      condition: ({ input: [leftMs, triedMs, retryMs], output }) =>
        leftMs === null || leftMs > 0 || triedLately(triedMs, retryMs) || output === 0,
    },
    aFailedRefreshIsAskedAgainAfterThePause: {
      description: 'A token still due after a refresh tried lately is asked for again once the pause has passed, never sooner',
      condition: ({ input: [leftMs, triedMs, retryMs], output }) =>
        leftMs === null || leftMs > 0 || triedMs === null || triedMs >= retryMs || output === retryMs - triedMs,
    },
  },
});
export type RefreshTurnOf = Implementation<typeof refreshTurnSpec>;

/**
 * The token a session reads, as its clocks say: when it lapses, null where it never does, and until when the host says a refresh of it is
 * under way, null where none is.
 */
export type HandedClocks = { readonly expiresAt: number | null; readonly refreshingUntil: number | null };

/** What a session's helper does with the token it read. */
export type TokenHand = 'hand' | 'wait' | 'none';

/** Whether the host is refreshing the token at `now`: a mark a dead host left runs out by itself. */
const refreshing = (held: HandedClocks, now: number) => held.refreshingUntil !== null && now < held.refreshingUntil;

/** Whether the token has not lapsed at `now`. */
const lives = (held: HandedClocks, now: number) => held.expiresAt === null || now < held.expiresAt;

const tokenHandSpec = spec<(held: HandedClocks, now: number, waitedMs: number, boundMs: number) => TokenHand>({
  requires: ({ input: [held, now, waitedMs, boundMs] }) =>
    instant(now) &&
    span(waitedMs) &&
    span(boundMs) &&
    (held.expiresAt === null || instant(held.expiresAt)) &&
    (held.refreshingUntil === null || instant(held.refreshingUntil)),
  ensures: {
    aRefreshUnderWayIsWaitedFor: {
      description: 'While the host refreshes the token, the helper waits for the new one, within its bound',
      condition: ({ input: [held, now, waitedMs, boundMs], output }) => !refreshing(held, now) || waitedMs >= boundMs || output === 'wait',
    },
    aLivingTokenIsHanded: {
      description: 'With no refresh to wait for, or the wait spent, a token that has not lapsed is handed',
      condition: ({ input: [held, now, waitedMs, boundMs], output }) =>
        (refreshing(held, now) && waitedMs < boundMs) || !lives(held, now) || output === 'hand',
    },
    aLapsedTokenIsNeverHanded: {
      description: 'With no refresh to wait for, or the wait spent, a lapsed token is not handed: the server reads needs-auth',
      condition: ({ input: [held, now, waitedMs, boundMs], output }) =>
        (refreshing(held, now) && waitedMs < boundMs) || lives(held, now) || output === 'none',
    },
  },
});
export type TokenHandOf = Implementation<typeof tokenHandSpec>;
