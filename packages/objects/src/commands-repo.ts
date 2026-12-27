/**
 * The words of the reads of a factory's repository: `nemia repo files`, `lines`, `search` and `log`, each at one commit — the base branch,
 * a ref or a run's branch — and each a tool of the MCP port. Whether a ref and a run are asked together is the api's to refuse. Pure.
 */
import { CLI, type CommandWords, type Flag, type Positional } from './command.ts';
import { REPOSITORY_LINES_PAGE } from './reads.ts';

/** The factory and its volume, which the port names as every object is named. */
const REPOSITORY: readonly [Positional, Positional] = [
  { key: 'factory', takes: 'required', kind: 'name', port: { keys: ['namespace'] } },
  { key: 'volume', takes: 'required', kind: 'name', port: { keys: ['name'] } },
];

/** A text flag of `nemia repo <verb>` given once, under the key it names. */
const flagOf = (verb: string, flag: string, key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes: `${flag} takes ${takes}`, twice: `${CLI} repo ${verb} takes ${flag} once.` }) as const satisfies Flag;

/** The flags that say which commit is read. */
const commitFlags = (verb: string) => [
  flagOf(verb, '--ref', 'ref', 'the branch, tag or commit to read'),
  flagOf(verb, '--run', 'run', 'the id of a run of the factory, to read the branch its work is on'),
];

/** The flags of a page that a token reads on from. */
const pageFlags = (verb: string) => [
  flagOf(verb, '--limit', 'limit', 'the most lines to print, a whole number from 1'),
  flagOf(verb, '--continue', 'continue', 'the token the page before ended with'),
];

/** The usage of the flags every read takes. */
const AT = '[--ref <ref> | --run <runId>]';

/** The usage of the flags of a page. */
const PAGE = '[--limit <n>] [--continue <token>]';

/** A read's refusal of a word or a flag it does not take. */
const takesNo = (verb: string, usage: string) => (arg: string) => `${CLI} repo ${verb} takes ${usage}: not ${arg}.`;

const FILES_USAGE = `<factory> <volume> [<path>] [--match <glob>] ${AT} ${PAGE}`;

/** `nemia repo files`: a folder of a factory's repository, or the files a pattern names. */
export const REPO_FILES_WORDS = {
  name: 'repo files',
  served: [{ endpoint: 'volumes.files' }],
  usage: FILES_USAGE,
  help: [
    "the files of a factory's repository: one folder's, the root's by default, or",
    'with --match <glob> every file it names (src/**/*.ts); at the base branch, or',
    "at --ref <branch, tag or commit> or --run <runId>, a run's branch",
  ],
  spec: {
    positionals: [...REPOSITORY, { key: 'path', takes: 'optional', kind: 'name' }],
    flags: [flagOf('files', '--match', 'match', 'a pattern of the paths to list'), ...commitFlags('files'), ...pageFlags('files')],
    unknown: takesNo('files', FILES_USAGE),
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

const LINES_USAGE = `<factory> <volume> <file> ${AT} [--from <n>] [--limit <n>]`;

/** `nemia repo lines`: the lines of one file of a factory's repository. */
export const REPO_LINES_WORDS = {
  name: 'repo lines',
  served: [{ endpoint: 'volumes.lines', query: { limit: String(REPOSITORY_LINES_PAGE.byDefault) } }],
  usage: LINES_USAGE,
  help: [
    "the lines of one file of a factory's repository, at the base branch, --ref or",
    '--run; --from <n>: from that line; --limit <n>: that many',
  ],
  spec: {
    positionals: [...REPOSITORY, { key: 'file', takes: 'required', kind: 'name' }],
    flags: [
      ...commitFlags('lines'),
      flagOf('lines', '--from', 'from', 'the line to read from, counted from 1'),
      flagOf('lines', '--limit', 'limit', 'the most lines to print, a whole number from 1'),
    ],
    unknown: takesNo('lines', LINES_USAGE),
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

const SEARCH_USAGE = `<factory> <volume> <pattern> [--fixed] [--ignore-case] [--match <glob>] ${AT} ${PAGE}`;

/** `nemia repo search`: the lines of a factory's repository that match. */
export const REPO_SEARCH_WORDS = {
  name: 'repo search',
  served: [{ endpoint: 'volumes.search' }],
  usage: SEARCH_USAGE,
  help: [
    "the lines of a factory's repository that match <pattern>, as path:line:text, at",
    "the base branch, --ref or --run; the pattern is git's extended regular",
    'expression (no \\d, no lookaround), or with --fixed the text itself;',
    '--ignore-case: any case; --match <glob>: only the files it names',
  ],
  spec: {
    positionals: [...REPOSITORY, { key: 'pattern', takes: 'required', kind: 'text' }],
    flags: [
      { flag: '--fixed', kind: 'switch', key: 'fixed' },
      { flag: '--ignore-case', kind: 'switch', key: 'ignoreCase' },
      flagOf('search', '--match', 'match', 'a pattern of the paths to search'),
      ...commitFlags('search'),
      ...pageFlags('search'),
    ],
    unknown: takesNo('search', SEARCH_USAGE),
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

const LOG_USAGE = `<factory> <volume> [<path>] ${AT} ${PAGE}`;

/** `nemia repo log`: the commits of a factory's repository. */
export const REPO_LOG_WORDS = {
  name: 'repo log',
  served: [{ endpoint: 'volumes.commits' }],
  usage: LOG_USAGE,
  help: [
    "the commits of a factory's repository, the latest first, those that touched",
    '<path> alone where one is given; back from the base branch, --ref or --run',
  ],
  spec: {
    positionals: [...REPOSITORY, { key: 'path', takes: 'optional', kind: 'name' }],
    flags: [...commitFlags('log'), ...pageFlags('log')],
    unknown: takesNo('log', LOG_USAGE),
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const REPO_WORDS = [
  REPO_FILES_WORDS,
  REPO_LINES_WORDS,
  REPO_SEARCH_WORDS,
  REPO_LOG_WORDS,
] as const satisfies readonly CommandWords[];
