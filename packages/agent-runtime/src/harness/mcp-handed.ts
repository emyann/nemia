/**
 * What a session is handed of a held MCP token, and the reading of it: the one module `bin/ae-mcp-headers.ts`, which runs inside the
 * wall, loads. It reads and never writes, and asks no provider: only the host refreshes a token (`mcp-token.ts`), since a refresh token is
 * used once.
 *
 * A server's `token.json` is alone in a folder of its own beside the host's record, `mcp-tokens/<name>-<hash>/token.json`. It holds the
 * access token and when it lapses, never the refresh token, the endpoint or the client id. The wall grants the folder and not the file,
 * because a granted file stays the one that was there when the session started, while a file renamed into a granted folder is seen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import type { TokenHandOf } from '../../contracts/mcp-token.contract.ts';
import { elapsedMs } from '../core/clock.ts';
import { instantNow } from '../core/engine/now.ts';

/**
 * The token a session reads. `refreshingUntil` is there while the host refreshes it: until when, at the latest, in milliseconds since the
 * epoch, so a mark its host died on runs out by itself. The host's record decodes too, which a session started before the folders reads.
 */
const HandedToken = Schema.Struct({
  accessToken: Schema.String,
  expiresAt: Schema.NullOr(Schema.Number),
  refreshingUntil: Schema.optionalKey(Schema.Number),
});
export type HandedToken = typeof HandedToken.Type;
const readToken = Schema.decodeUnknownOption(Schema.fromJsonString(HandedToken));

/**
 * The file a session reads the token of `record` from: `token.json`, alone in a folder named as the record is.
 * @param record The host's record of the token (`tokenFileOf`).
 */
export const handedFileOf = (record: string) => path.join(record.replace(/\.json$/, ''), 'token.json');

/**
 * The token `file` holds, or `undefined` where there is none or it does not decode.
 * @param file The file a session reads (`handedFileOf`).
 */
export const readHanded = (file: string) => {
  try {
    return Option.getOrUndefined(readToken(fs.readFileSync(file, 'utf8')));
  } catch {
    return undefined;
  }
};

/**
 * What a session's helper does with the token it read (`contracts/mcp-token.contract.ts`).
 * @param held When the token lapses, and until when a refresh of it is under way.
 * @param now The time, in milliseconds since the epoch.
 * @param waitedMs How long the helper has waited on a refresh.
 * @param boundMs How long it may wait.
 * @public
 */
export const tokenHandOf: TokenHandOf = (held, now, waitedMs, boundMs) => {
  if (held.refreshingUntil !== null && now < held.refreshingUntil && waitedMs < boundMs) return 'wait';
  return held.expiresAt === null || now < held.expiresAt ? 'hand' : 'none';
};

/** What bounds a helper's wait on the host's refresh, each a parameter a test shortens. */
export type HandedBounds = {
  /** The longest to wait, in milliseconds: Claude Code gives up on a `headersHelper` at 10 s, its start included. */
  readonly waitMs: number;
  /** The pause between two looks at the file. */
  readonly pollMs: number;
};

/** The helper's bounds as shipped, under Claude Code's 10 seconds and over the host's request (`REFRESH_BOUNDS`). */
const HANDED_BOUNDS: HandedBounds = { waitMs: 8000, pollMs: 100 };

/**
 * The access token a session is handed from `file`, or `undefined` where there is none or it has lapsed. While the host refreshes it, this
 * looks again until the new one is written or the wait is spent (`tokenHandOf`): the provider ends the old one before that.
 * @param file The file a session reads (`handedFileOf`).
 * @param bounds What bounds the wait, `HANDED_BOUNDS` where absent.
 */
export const tokenHanded = async (file: string, bounds: HandedBounds = HANDED_BOUNDS) => {
  const began = instantNow();
  for (;;) {
    const read = readHanded(file);
    if (read === undefined) return undefined;
    const clocks = { expiresAt: read.expiresAt, refreshingUntil: read.refreshingUntil ?? null };
    const hand = tokenHandOf(clocks, Date.now(), Math.max(0, elapsedMs(began, instantNow())), bounds.waitMs);
    if (hand !== 'wait') return hand === 'hand' ? read.accessToken : undefined;
    await new Promise<void>((resolve) => setTimeout(resolve, bounds.pollMs));
  }
};
