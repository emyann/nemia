/**
 * The words of `nemia audit`: the writes the api recorded, by who made them and since when (`GET /api/auditevents`, the `audit` group),
 * in the shape of `kubectl logs --since` and `--since-time`. The record is the owner's: the api's roles refuse every other caller. Pure.
 */
import type { CommandWords } from './command.ts';

/** How `nemia audit` is typed, as its refusals end on it. */
const SHAPE = 'nemia audit [--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>], as nemia audit --since 12h';

/** The units a duration is typed in: seconds, minutes, hours and days. */
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/**
 * The time a duration such as `30m`, `8h` or `2d` goes back to from `now`, as an ISO 8601 time; undefined for any other word.
 * @param word The duration as typed: a whole number and one of s, m, h, d.
 * @param now The moment the duration counts back from.
 */
export function sinceOf(word: string, now: Date) {
  const found = /^(\d{1,6})([smhd])$/.exec(word);
  const unit = found === null ? undefined : UNIT_MS[found[2] as keyof typeof UNIT_MS];
  return found === null || unit === undefined ? undefined : new Date(now.getTime() - Number(found[1]) * unit).toISOString();
}

/** `nemia audit`: every write the api recorded and every edit made outside Nemia, newest first. */
export const AUDIT_WORDS = {
  name: 'audit',
  usage: '[--user <name>] [--since <duration>] [--since-time <time>] [--limit <n>]',
  help: [
    'the writes the api recorded, newest first: who made each, when, the',
    'endpoint, what it was aimed at, how it was answered and its take-back',
    "where one exists. --user keeps one user's writes, --since 12h (s, m,",
    'h or d) or --since-time <ISO time> keeps the writes after a time.',
    'Reads are not recorded, and nor are the writes of nemia --local.',
    "A factory's files changed outside Nemia are listed too, with what",
    'changed; --user leaves them out, since nothing says who made them',
  ],
  spec: {
    positionals: [],
    flags: [
      { flag: '--user', kind: 'name', key: 'user', takes: `--user takes the username whose writes to keep: ${SHAPE}.` },
      { flag: '--since', kind: 'name', key: 'since', takes: `--since takes how far back to look, as 30m, 12h or 2d: ${SHAPE}.` },
      {
        flag: '--since-time',
        kind: 'name',
        key: 'sinceTime',
        port: { keys: ['since'] },
        takes: `--since-time takes an ISO 8601 time: ${SHAPE}.`,
      },
      { flag: '--limit', kind: 'name', key: 'limit', takes: `--limit takes the most entries to print, a whole number from 1: ${SHAPE}.` },
    ],
    unknown: (arg) => `nemia audit takes no ${arg}: ${SHAPE}.`,
  },
  check: (args) => {
    if (typeof args.since === 'string' && sinceOf(args.since, new Date()) === undefined)
      return `--since takes a whole number and s, m, h or d (30m, 12h, 2d), not ${args.since}: ${SHAPE}.`;
    if (typeof args.sinceTime === 'string' && Number.isNaN(Date.parse(args.sinceTime)))
      return `--since-time takes an ISO 8601 time (2026-12-06T08:00:00Z), not ${args.sinceTime}: ${SHAPE}.`;
    if (args.since !== undefined && args.sinceTime !== undefined) return `--since and --since-time say the same thing: give one: ${SHAPE}.`;
    if (typeof args.limit === 'string' && !/^[1-9]\d*$/.test(args.limit))
      return `--limit takes a whole number from 1, not ${args.limit}: ${SHAPE}.`;
    return null;
  },
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: 'the api serves its endpoint with a handler of its own, which the roles answer to a caller they grant the record, the owner by default',
  },
  served: [{ endpoint: 'audit.list' }],
  port: { own: { continue: 'the shell reads as many pages as --limit asks' } },
} as const satisfies CommandWords;

/** The audit words, in the order the help lists them. */
export const REST_AUDIT_WORDS = [AUDIT_WORDS] as const satisfies readonly CommandWords[];
