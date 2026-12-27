/**
 * The words of the read of the daemon's log: `nemia daemon log`, what the daemon printed, a page at a time, and a tool of the MCP port.
 * `nemia daemon` itself is the client's own read. Whether a position is one of the log's is the api's to refuse. Pure.
 */
import { CLI, type CommandWords, type Flag } from './command.ts';
import { DAEMON_LOG_PAGE } from './reads.ts';

/** A text flag of `nemia daemon log` given once, under the key it names. */
const flagOf = (flag: string, key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes: `${flag} takes ${takes}`, twice: `${CLI} daemon log takes ${flag} once.` }) as const satisfies Flag;

const USAGE = '[--before <position> | --from <position>] [--limit <n>]';

/** `nemia daemon log`: what the daemon printed. */
export const DAEMON_LOG_WORDS = {
  name: 'daemon log',
  served: [{ endpoint: 'server.daemonLog', query: { limit: String(DAEMON_LOG_PAGE.byDefault) } }],
  usage: USAGE,
  help: [
    "the daemon's log, its last lines by default, wherever it is kept; --before or",
    '--from <position>: the lines before or after a page, as that page says it;',
    '--limit <n>: that many',
  ],
  spec: {
    positionals: [],
    flags: [
      flagOf('--before', 'before', 'the position a page gave, to read the lines before it'),
      flagOf('--from', 'from', 'the position a page gave, to read on from it'),
      flagOf('--limit', 'limit', 'the most lines to print, a whole number from 1'),
    ],
    unknown: (arg) => `${CLI} daemon log takes ${USAGE}: not ${arg}.`,
  },
  check: (args) =>
    args.before === undefined || args.from === undefined
      ? null
      : `${CLI} daemon log reads from one place, not from --before and --from: keep one of them.`,
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const DAEMON_WORDS = [DAEMON_LOG_WORDS] as const satisfies readonly CommandWords[];
