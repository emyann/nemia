/**
 * The words of the moved reads: record, step, check-output, ls, inbox and watch, each parsed, helped and printed by the client
 * from these words and read through the `Api`. A check that needs the grammar of a label query is the api's to make: it refuses one in the
 * grammar's own words. The inbox's bare read is `INBOX_READ_WORDS`, apart from the inbox's writes (`INBOX_WORDS`); `nemia watch`'s words
 * are cut into `commands-reads-watch.ts`, and the inbox's manual into `commands-reads-inbox.ts`. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag } from './command.ts';
import { answerSpec, labelFlags, SELECTOR_FLAG_FORM, selectorFlag } from './commands-flags.ts';
import { INBOX_MANUAL } from './commands-reads-inbox.ts';
import { WATCH_WORDS } from './commands-reads-watch.ts';

/** A read's refusal of a word or a flag it does not take: `nemia record takes one run's id, and --include: not --x.` */
const takesNo = (verb: string, form: string) => (arg: string) => `${CLI} ${verb} takes ${form}: not ${arg}.`;

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * `-o <output>` and `--output <output>`, how a list's table prints: `wide`, every column, the one the client takes (`outputRefused`). Taken
 * at the command line alone: the client asks the list for its table and prints the columns it asks.
 */
const outputFlags = (command: string) =>
  ['-o', '--output'].map((flag) => ({
    flag,
    kind: 'text',
    key: 'output',
    takes: `${flag} takes how the table prints, wide for every column: ${CLI} ${command} ${flag} wide`,
    twice: `${CLI} ${command} takes ${flag} once.`,
    only: { side: 'cli', why: 'the client asks the list for its table and prints the columns it asks; the api is sent no output' },
  })) satisfies Flag[];

/** The refusal of an output the client does not print, or null: `-o wide` alone is one. */
const outputRefused = (command: string, args: Args) => {
  const output = textOf(args, 'output');
  return output === undefined || output === 'wide'
    ? null
    : `${CLI} ${command} prints its table as it is, or wide (every column), not as ${output}: ${CLI} ${command} -o wide`;
};

/** `--include <parts>`, the parts a fuller read answers, comma-separated, as the endpoint's `include` takes them. */
const includeFlag = (verb: string, parts: string) =>
  ({
    flag: '--include',
    kind: 'text',
    key: 'include',
    takes: `--include takes the parts to read, comma-separated: ${parts}: ${CLI} ${verb} --include <parts>`,
    twice: `${CLI} ${verb} takes --include once: list the parts comma-separated.`,
  }) as const satisfies Flag;

/**
 * `nemia record <runId> [--include <parts>] [--json]`: a run's record (its brief and each frozen step's body cut short), the lines kept
 * beside it, and what a run started with `--from <runId>` would be handed of it, each part asked by `--include`, as YAML, or JSON with
 * `--json`. The run as one object is `nemia get runs/<runId> -o json`.
 */
export const RECORD_WORDS = {
  name: 'record',
  served: [{ endpoint: 'runs.record' }],
  usage: '<runId> [--include <parts>] [--json]',
  help: [
    "a run's record and what is kept beside it, as YAML; --include <parts>,",
    'comma-separated: record (the default), lines (the decide and refresh lines,',
    "each step's, the card it came from) and concluded (what a run started with",
    '--from <runId> would be handed of it); --json: as JSON',
  ],
  spec: answerSpec('record', '<runId> [--include <parts>] [--json]', ['runId'], [includeFlag('record', 'record, lines, concluded')]),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/**
 * `nemia step <runId> <step> [--try <n>] [--include <parts>] [--json]`: what a try of a step signed off with, its latest by default, and,
 * by `--include`, what the step was told and the path its task walked through the runtime's lifecycle.
 */
export const STEP_WORDS = {
  name: 'step',
  served: [{ endpoint: 'steps.step', query: { fields: '' } }],
  usage: '<runId> <step> [--try <n>] [--include <parts>] [--json]',
  help: [
    "what a step's try signed off with: its latest, or --try <n>; --include <parts>,",
    'comma-separated: tries (the default), told (what the step was told, its brief',
    'by layer and its task by part) and path (the path its task walked through the',
    "runtime's lifecycle); the other parts as YAML, --json: all as JSON",
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name' },
      { key: 'step', takes: 'required', kind: 'name' },
    ],
    flags: [
      { flag: '--try', kind: 'text', key: 'try', takes: "a try's number", twice: `${CLI} step takes --try once.` },
      includeFlag('step', 'tries, told, path'),
      { flag: '--json', kind: 'switch', key: 'json', only: { side: 'cli', why: 'the api answers the whole answer, as JSON' } },
    ],
    unknown: takesNo('step', "one run's id, one step's name, --try <n>, --include <parts> and --json"),
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** A text flag of `nemia check-output` given once, under the key it names, as its refusal of none says what it takes. */
const checkOutputFlag = (flag: string, key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes, twice: `${CLI} check-output takes ${flag} once.` }) as const satisfies Flag;

/** The refusal of `--last` beside `--from`, `--before` or `--limit`, which read from elsewhere, and of `--from` beside `--before`. */
const checkOutputRefused = (args: Args) => {
  const given = (key: string) => textOf(args, key) !== undefined;
  if (given('last') && (given('from') || given('before') || given('limit')))
    return `${CLI} check-output reads the last lines with --last, or a page from or before a line with --from or --before and --limit, not both: drop --last, or the others`;
  if (given('from') && given('before'))
    return `${CLI} check-output reads on from a line with --from, or the lines before one with --before, not both: drop one of them`;
  return null;
};

/**
 * `nemia check-output <run> <step> [--try n]`: what a try's check printed, its latest try's by default, read from the runtime whole, a
 * page at a time: stdout, or stderr with `--stderr`; every line, or the page `--from`, `--before`, `--limit` and `--last` cut; only the
 * lines containing `--match`'s text, case-insensitively, each under its number.
 */
export const CHECK_OUTPUT_WORDS = {
  name: 'check-output',
  served: [{ endpoint: 'steps.checkOutput' }],
  usage: '<runId> <step> [--try <n>] [--check <name>] [--stderr] [--from <n> | --before <n>] [--limit <n>] [--last <n>] [--match <text>]',
  help: [
    "what a step's try's check printed, its latest try or --try <n>, the check",
    'named by --check <name> where the step has several:',
    'stdout whole, or --stderr; --from <n> or --before <n> with --limit <n>,',
    'or --last <n>: one page; --match <text>: the lines containing it, any',
    'case, numbered',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name' },
      { key: 'step', takes: 'required', kind: 'name' },
    ],
    flags: [
      checkOutputFlag('--try', 'try', "a try's number"),
      checkOutputFlag('--check', 'check', "one of the step's checks, by its name"),
      { flag: '--stderr', kind: 'switch', sets: { stream: 'stderr' } },
      checkOutputFlag('--from', 'from', 'the line number to read on from, from 1'),
      checkOutputFlag('--before', 'before', 'the line number the lines printed end before, from 1'),
      checkOutputFlag('--limit', 'limit', 'how many lines to print from there'),
      checkOutputFlag('--last', 'last', 'how many of the last lines to print'),
      checkOutputFlag('--match', 'match', 'the text the lines printed contain'),
    ],
    unknown: takesNo(
      'check-output',
      "one run's id, one step's name, --try <n>, --check <name>, --stderr, --from <n>, --before <n>, --limit <n>, --last <n> and --match <text>",
    ),
  },
  check: checkOutputRefused,
  writes: false,
  class: 'read',
  only: { side: 'cli', why: "the api serves it as the `checkOutput` of `objects`' steps group, calling this handler" },
} as const satisfies CommandWords;

/** The key `-l` fills, as its builder names it. */
const QUERY_KEY = selectorFlag('nemia ls').key ?? '';

/** The refusal of a run named beside `-l`: one run is read whole, and the runs a label query takes are listed without one. */
const lsRefused = (args: Args) => {
  const run = textOf(args, 'runId');
  const queried = args[QUERY_KEY];
  if (run !== undefined && Array.isArray(queried) && queried.length > 0)
    return `${CLI} ls ${run} reads that one run whole, and takes no -l: type \`${CLI} ls ${run}\`, or \`${CLI} ls -l ${queried.join(' -l ')}\` for the runs it takes`;
  return outputRefused('ls', args);
};

/**
 * `nemia ls`: the runs, as the server prints their table, with the pause, the schedules and the daemon around it; or one run named,
 * read as its object (`runs.show`) and printed a step a line.
 */
export const LS_WORDS = {
  name: 'ls',
  served: [{ endpoint: 'runs.listAll' }],
  usage: '[<runId>] [-l <key>=<value>] [--show-labels] [-L <key>] [-o wide]',
  help: [
    'runs and their steps — a run waiting on another says waiting on <run>,',
    'one the cap on runs in flight holds waiting for a run slot (2 of 2 in',
    "flight); what each step's tries and the run have cost, where measured;",
    'last, whether a nemia up ticks the store and when its last pass was;',
    'first, while the store is paused, Pausing: N finishing and each',
    'session or check at work, or Paused once none is, then each',
    'check it holds; a step whose check it holds',
    'says waiting on the pause. -l: the runs whose labels match (team=core,',
    'given again for another); --show-labels: each run with its labels;',
    '-L <key>: that label beside each run, given again for another; -o',
    'wide: every column, each step among them',
  ],
  spec: {
    positionals: [{ key: 'runId', takes: 'optional', kind: 'name' }],
    flags: [...labelFlags('nemia ls'), ...outputFlags('ls')],
    unknown: (arg) => `${CLI} ls takes one run's id, or none, -l <key>=<value>, --show-labels, -L <key> and -o wide: not ${arg}.`,
  },
  check: lsRefused,
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The refusal of a `-L` given no key. */
const LABEL_COLUMN_TAKES = `${CLI} inbox -L takes the label key whose value each line shows: ${CLI} inbox -L team`;

/** The refusal of a `-l` given nothing to match. */
const INBOX_QUERY_TAKES = `${CLI} inbox -l takes what the cards' labels, workflow and factory are to match: ${SELECTOR_FLAG_FORM}`;

/** The refusal of a `--sort` that is none of the three. */
const INBOX_SORT_TAKES = `${CLI} inbox --sort takes newest, oldest or name: ${CLI} inbox --sort oldest`;

/** The sorts `nemia inbox --sort` takes, and the `orderBy` each asks of the cards' list. */
export const INBOX_SORTS = {
  newest: 'metadata.creationTimestamp desc',
  oldest: 'metadata.creationTimestamp',
  name: 'metadata.name',
} as const;

/** The refusal of a `--sort` that is none of newest, oldest or name, or null. */
const sortRefused = (args: Args) => {
  const sort = textOf(args, 'sort');
  return sort === undefined || sort in INBOX_SORTS ? null : `${INBOX_SORT_TAKES}, not ${sort}`;
};

/**
 * `nemia inbox`, the inbox's bare read: one page of the cards in play, or of every one with `--all`, as the server prints their table,
 * and how to start, queue or drop one. `nemia inbox --help` prints its manual, which says every form of the inbox.
 */
export const INBOX_READ_WORDS = {
  name: 'inbox',
  usage: '',
  help: [
    'a page of the cards still in play: name, first line, workflow when set,',
    'and started as <runId>, <phase> (nemia inbox --help); --all: those whose',
    'run ended too; -l: the cards whose labels match; --search <words>: those',
    'whose title or name hold them; --phase <phase>: those in it; --sort',
    'newest|oldest|name; --limit <n>, --continue <token>: the page; --show-labels,',
    '-L <key>: their labels on each line; -o wide: every column',
  ],
  spec: {
    positionals: [],
    flags: [
      { ...selectorFlag('nemia inbox'), takes: INBOX_QUERY_TAKES },
      { flag: '--all', kind: 'switch', key: 'all' },
      {
        flag: '--search',
        kind: 'text',
        key: 'search',
        takes: `${CLI} inbox --search takes the words a card's title or name hold: ${CLI} inbox --search "release notes"`,
        twice: `${CLI} inbox takes --search once.`,
      },
      {
        flag: '--phase',
        kind: 'text',
        key: 'phase',
        takes: `${CLI} inbox --phase takes a phase: notStarted, blocked, waiting, working, done, failed or cancelled`,
        twice: `${CLI} inbox takes --phase once.`,
        only: { side: 'cli', why: "it is sent as the list's fieldSelector, status.phase=<phase>" },
      },
      {
        flag: '--sort',
        kind: 'text',
        key: 'sort',
        takes: INBOX_SORT_TAKES,
        twice: `${CLI} inbox takes --sort once.`,
        only: { side: 'cli', why: "it is sent as the list's orderBy: newest, oldest or name" },
      },
      {
        flag: '--limit',
        kind: 'text',
        key: 'limit',
        takes: `${CLI} inbox --limit takes how many cards the page holds: ${CLI} inbox --limit 25`,
        twice: `${CLI} inbox takes --limit once.`,
      },
      {
        flag: '--continue',
        kind: 'text',
        key: 'continue',
        takes: `${CLI} inbox --continue takes the token the page before it printed: ${CLI} inbox --continue <token>`,
        twice: `${CLI} inbox takes --continue once.`,
      },
      { flag: '--show-labels', kind: 'switch', key: 'showLabels' },
      { flag: '-L', kind: 'text', key: 'labelColumns', many: true, takes: LABEL_COLUMN_TAKES },
      ...outputFlags('inbox'),
    ],
    apart: (_value, flag) => (flag === '-L' ? LABEL_COLUMN_TAKES : flag === '--sort' ? INBOX_SORT_TAKES : INBOX_QUERY_TAKES),
    unknown: (arg) =>
      `${CLI} inbox does not take ${arg}. It lists the inbox — ${CLI} inbox — files a card with ${CLI} inbox add "<idea>", queues one with ${CLI} inbox queue <name>, and drops one with ${CLI} delete cards/<name> (${CLI} inbox --help).`,
  },
  check: (args) => outputRefused('inbox', args) ?? sortRefused(args),
  writes: false,
  class: 'read',
  served: [{ endpoint: 'cards.listAll', query: { fieldSelector: 'status.inPlay=true' } }],
  only: {
    side: 'cli',
    why: "the command line's listing: the api's list of the Card (`GET /api/cards`, `objects`' Api) is the package's `cardList`, never this handler, and prints its rows as a Table (`cardTable`)",
  },
  manual: INBOX_MANUAL,
} as const satisfies CommandWords;

export { WATCH_WORDS };

/** The group's words, in the order the help lists them. */
export const READ_WORDS = [
  INBOX_READ_WORDS,
  LS_WORDS,
  RECORD_WORDS,
  STEP_WORDS,
  CHECK_OUTPUT_WORDS,
  WATCH_WORDS,
] as const satisfies readonly CommandWords[];
