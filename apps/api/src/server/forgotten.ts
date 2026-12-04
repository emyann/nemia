/**
 * The tokens Forget cleared from a browser (`DELETE /api/session`), kept in the app's memory for a while (`FORGOTTEN_KEPT`), so that a
 * read the board sent before Forget but answered after it sets no cookie that signs the browser back in (`cookieRenewed`,
 * server/renewal.ts, asked by `callerGate`). Forget clears the cookie only: the token stays live, a mark is no refusal, and signing in
 * again with the token (`POST /api/session`) takes the mark off. Each token is kept by its digest, never as it is. One for an app, lost
 * at a restart, which no read in flight outlives.
 */
import { Context, Duration, Layer } from 'effect';
import { tokenDigest } from 'agent-orchestrator';

/**
 * How long a token stays marked forgotten after Forget: far longer than a read in flight takes to be answered, and short enough that a
 * browser still signed in with the same token is renewed again soon after.
 */
export const FORGOTTEN_KEPT = Duration.minutes(10);

/** The tokens marked forgotten, each read and written at the time the caller's clock reads now, in milliseconds. */
export type ForgottenMarks = {
  /** Marks `token` forgotten from `nowMs` for as long as the marks keep one. */
  readonly forget: (token: string, nowMs: number) => void;
  /** Takes the mark off `token`: it was signed in again. */
  readonly signedIn: (token: string) => void;
  /** Whether `token` is marked forgotten at `nowMs`. */
  readonly forgotten: (token: string, nowMs: number) => boolean;
};

/**
 * Marks of forgotten tokens, none yet, each kept for `keptMs`: a mark past it is read as none, and dropped at the next Forget.
 * @param keptMs How long a mark lasts, in milliseconds.
 */
export const forgottenMarks = (keptMs: number) => {
  const until = new Map<string, number>();
  const marks: ForgottenMarks = {
    forget: (token, nowMs) => {
      for (const [digest, end] of until) if (end <= nowMs) until.delete(digest);
      until.set(tokenDigest(token), nowMs + keptMs);
    },
    signedIn: (token) => {
      if (until.size > 0) until.delete(tokenDigest(token));
    },
    forgotten: (token, nowMs) => {
      if (until.size === 0) return false;
      const end = until.get(tokenDigest(token));
      return end !== undefined && nowMs < end;
    },
  };
  return marks;
};

/** The app's marks of forgotten tokens (`forgottenMarks`), one for an app, kept `FORGOTTEN_KEPT`. */
export class Forgotten extends Context.Service<Forgotten, ForgottenMarks>()('api/Forgotten') {
  static readonly live: Layer.Layer<Forgotten> = Layer.sync(Forgotten)(() => forgottenMarks(Duration.toMillis(FORGOTTEN_KEPT)));
}
