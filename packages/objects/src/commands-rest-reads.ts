/**
 * The words of the rest of the store's reads: `logs`, `series` and `memory`, each a read of one
 * endpoint the client prints. Pure.
 */
import type { CommandWords } from './command.ts';
import { SERIES_RANGES } from './words.ts';

/** `nemia logs <runId> <step> [--tail <n>]`: the session output of a step's current task, its last lines. */
export const LOGS_WORDS = {
  name: 'logs',
  served: [{ endpoint: 'steps.log' }],
  usage: '<runId> <step> [--tail <n>]',
  help: ["that step's session output, its last <n> lines with --tail"],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name' },
      { key: 'step', takes: 'required', kind: 'name' },
    ],
    flags: [
      {
        flag: '--tail',
        kind: 'text',
        key: 'tail',
        takes: 'nemia logs --tail takes how many of the last lines to print: nemia logs <runId> <step> --tail 50',
        twice: 'nemia logs takes --tail once.',
      },
    ],
    unknown: (arg) => `nemia logs takes one run's id and one step's name, and --tail <n>: not ${arg}.`,
  },
  writes: false,
  class: 'read',
  only: { side: 'cli', why: "the api serves its end as the `log` of `objects`' steps group, calling this handler" },
} as const satisfies CommandWords;

/** What `--last` takes, as its refusal says it. */
export const LAST_TAKES =
  '--last takes how many of the recent passes to read, a whole number from 1: nemia daemon --include passes --last <n>';

/** What `--range` takes, as its refusal says it. */
export const RANGE_TAKES = `--range takes ${SERIES_RANGES.join(', ')}: nemia series --range 7d`;

/** `nemia series`: the system's series over a range, a point a minute, an hour or a day. */
export const SERIES_WORDS = {
  name: 'series',
  served: [{ endpoint: 'server.series' }],
  usage: '[--range 24h|7d|30d|all] [--json]',
  help: [
    "the system's series over a range: a pass's time and its phases, its",
    'journal reads, the runs in the store, the sessions queued and admitted',
    'and the longest wait, the load, and the quota used. --range: 24h (a',
    'point a minute, the default), 7d or 30d (an hour), all (a day);',
    '--json: the whole answer',
  ],
  spec: {
    positionals: [],
    flags: [
      { flag: '--range', kind: 'text', key: 'range', takes: RANGE_TAKES, twice: 'nemia series takes --range once.' },
      { flag: '--json', kind: 'switch', key: 'json', only: { side: 'cli', why: 'the api answers the whole answer, as JSON' } },
    ],
    unknown: (arg) => `nemia series does not take ${arg}. It takes --range <range> and --json.`,
    apart: () => RANGE_TAKES,
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** `nemia memory [<fact>]`: the facts Nemia keeps, or one fact's words. */
export const MEMORY_WORDS = {
  name: 'memory',
  served: [{ endpoint: 'nemia.memory' }],
  usage: '[<fact>]',
  help: ["what Nemia keeps of the store: bare, her facts' names; given one, its", 'words. Read only: her session alone writes them'],
  spec: {
    positionals: [{ key: 'fact', takes: 'optional', kind: 'name' }],
    flags: [],
    unknown: (arg) => `nemia memory takes one fact's name, not ${arg}: nemia memory [<fact>].`,
  },
  writes: false,
  class: 'read',
  only: { side: 'cli', why: "the api serves it as the nemia group's `memory` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;
