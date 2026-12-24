/**
 * The plan's utilization as Claude Code's sessions heard it: the newest `rate_limit_event` any session this store runs received, kept in
 * one file of the store (`claudeHeardFile`) and read by the quota (`claudeQuota`) where `get_usage` has no limits to give — a machine
 * signed in by a long-lived token, whose `get_usage` answers `rate_limits_available: false` (`docs/harness.md`, *The quota of a token*).
 * The event comes with a model turn, whatever the token's scopes, so a session that spends anyway says it for free.
 *
 * The host alone writes the store's file: a session held in the holder's process keeps what it hears there (`attached-session.ts`,
 * `keepHeard`), and a job's own process keeps it in its run's own folder (`bin/ae-claude-job.ts`, on the file its runner names,
 * `HarnessIO.heardFile`), from where each look of the runner copies the newest (`heardCopied`). Whether a reading takes the kept one's
 * place is `heardTaken`, since a job's is its session's word. The file holds the newest event that names a window, and the time it was
 * received, which the event itself does not carry. What is read is decoded by its schema first; what does not decode is unread, never
 * absent.
 */
import type { HeardTaken } from '../../../contracts/heard-taken.contract.ts';
import path from 'node:path';
import { Option, Schema } from 'effect';
import { decodedFile, writeWhole } from '../../core/engine/drain.ts';

/** A window's status, as the SDK words the event's own (`SDKRateLimitInfo.status`, `sdk.d.ts:6999`). */
const Status = Schema.Literals(['allowed', 'allowed_warning', 'rejected']);

/**
 * One window of `unifiedWindows`: its use as a fraction (0.4 is 40%), when it begins again in seconds since the epoch, and its status.
 * The SDK's type (`SDKRateLimitInfo`, `sdk.d.ts:6998`) does not declare `unifiedWindows`; Claude Code sends it all the same (measured,
 * `docs/harness.md`, *The plan's utilization a session hears*).
 */
const UnifiedWindow = Schema.Struct({
  utilization: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  resetsAt: Schema.optionalKey(Schema.Finite),
  status: Status,
});

/** The fields of an event's `rate_limit_info` the runtime reads: its windows, by Claude Code's key (`five_hour`, `seven_day`, …). */
const RateLimitInfoSchema = Schema.Struct({
  unifiedWindows: Schema.optionalKey(Schema.Record(Schema.String, UnifiedWindow)),
});

/** The kept reading, as its file holds it (`HeardQuota`). */
const HeardSchema = Schema.Struct({
  at: Schema.String.check(Schema.makeFilter((t: string) => Number.isFinite(Date.parse(t)), { expected: 'a date and time' })),
  limits: Schema.Array(
    Schema.Struct({ key: Schema.String, usedPercentage: Schema.Finite, resetsAt: Schema.NullOr(Schema.String), status: Status }),
  ),
});

const decodeInfo = Schema.decodeUnknownOption(RateLimitInfoSchema);
const decodeHeard = Schema.decodeUnknownOption(HeardSchema);

/**
 * Where the store at `root` keeps the newest event its Claude Code sessions heard: one file, for every session.
 * @param root The store's root folder.
 */
export const claudeHeardFile = (root: string) => path.join(root, 'quota', 'claude.json');

/**
 * What an event's `rate_limit_info` says, received at `at` (ms since the epoch): each window of its `unifiedWindows`, its use in percent
 * to a tenth, its reset ISO or null, and its status. Null where it does not decode, or names no window. Pure.
 * @param info The event's `rate_limit_info`, as the SDK handed it, undecoded.
 * @param at When the event was received, in ms since the epoch.
 */
export function heardOf(info: unknown, at: number) {
  const decoded = Option.getOrNull(decodeInfo(info));
  const windows = Object.entries(decoded?.unifiedWindows ?? {});
  if (!windows.length) return null;
  const limits = windows.map(([key, w]) => ({
    key,
    usedPercentage: Math.round(w.utilization * 1000) / 10,
    resetsAt: w.resetsAt === undefined ? null : new Date(w.resetsAt * 1000).toISOString(),
    status: w.status,
  }));
  return { at: new Date(at).toISOString(), limits };
}

/**
 * The newest reading kept on `file`; null where none is, it is no regular file, or it does not decode.
 * @param file The heard file: the store's (`claudeHeardFile`), or a job's own.
 */
export const readHeard = (file: string) => {
  const held = decodedFile(file, decodeHeard);
  return held && { at: held.at, limits: held.limits.map((l) => ({ ...l })) };
};

/**
 * Whether a reading said to be received at `saidAt` takes the place of the one kept, received at `keptAt`, each in ms since the epoch.
 * Proved: `contracts/heard-taken.contract.ts`.
 * @param keptAt When the kept reading was received; null where none is kept.
 * @param saidAt When the reading offered says it was received: a session's word.
 * @param now The host's clock, read after the kept reading was.
 * @public
 */
export const heardTaken: HeardTaken = (keptAt, saidAt, now) => saidAt <= now && (keptAt === null || keptAt > now || saidAt > keptAt);

/** When `held` says it was received, in ms since the epoch; null where nothing is held. */
const receivedAt = (held: { readonly at: string } | null) => (held === null ? null : Date.parse(held.at));

/** `reading` written whole on `file`: whether it was. */
const written = (file: string, reading: unknown) => {
  try {
    writeWhole(file, reading);
    return true;
  } catch {
    return false;
  }
};

/**
 * Keeps the event `info` a session received at `at` on `file`, written whole, where it names a window (`heardOf`) and takes the place
 * of what is kept there (`heardTaken`): sessions run side by side, and the newest is the one the plan is at. Answers whether it was kept.
 * Never throws: what a session hears of the plan is not worth its turn, so a write that fails answers `false` and leaves the reading before
 * it.
 * @param file The heard file: the store's (`claudeHeardFile`), or a job's own.
 * @param info The event's `rate_limit_info`, as the SDK handed it, undecoded.
 * @param at When the session received the event, in ms since the epoch.
 */
export const keepHeard = (file: string, info: unknown, at: number) => {
  const heard = heardOf(info, at);
  if (heard === null) return false;
  const keptAt = receivedAt(readHeard(file));
  return heardTaken(keptAt, at, Date.now()) && written(file, heard);
};

/**
 * Copies to the store's `file` the newest of what the jobs heard, each on its own file of `from`, where one takes the place of what is
 * kept (`heardTaken`): written once, and not at all where none does. A file that is not there, is no regular file or does not decode is
 * passed over, and the store's is read only where one of them says something. Never throws.
 * @param file The store's heard file (`claudeHeardFile`).
 * @param from Each job's own heard file.
 */
export const heardCopied = (file: string, from: readonly string[]) => {
  const said = from.flatMap((own) => readHeard(own) ?? []);
  if (!said.length) return;
  const held = readHeard(file);
  const now = Date.now();
  const newest = said.reduce((kept, s) => (heardTaken(receivedAt(kept), Date.parse(s.at), now) ? s : kept), held);
  if (newest !== null && newest !== held) written(file, newest);
};
