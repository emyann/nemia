/**
 * The words of the moved reads: record, step, check-output and watch, each parsed, helped and printed by the client
 * from these words and read through the `Api`. A check that needs the grammar of a label query is the api's to make: it refuses one in the
 * grammar's own words. `nemia watch`'s words are cut into `commands-reads-watch.ts`; the runs and the cards are read by
 * `nemia get`, which has no words here. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag } from './command.ts';
import { answerSpec, RUN_NAMED } from './commands-flags.ts';
import { DOWNLOAD_WORDS } from './commands-general-download.ts';
import { WATCH_WORDS } from './commands-reads-watch.ts';

/** A read's refusal of a word or a flag it does not take: `nemia record takes one run's id, and --include: not --x.` */
const takesNo = (verb: string, form: string) => (arg: string) => `${CLI} ${verb} takes ${form}: not ${arg}.`;

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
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
 * `nemia record <runId> [--include <parts>] [--json]`: a run's record (its brief cut short and its frozen steps named by their digest), the
 * lines kept beside it, what a run started with `--from <runId>` would be handed of it, where its time went and what it changed, each part
 * asked by `--include`, as YAML, or JSON with `--json`. The run as one object is `nemia get runs/<runId> -o json`.
 */
export const RECORD_WORDS = {
  name: 'record',
  served: [{ endpoint: 'runs.record' }],
  usage: '<runId> [--include <parts>] [--json]',
  help: [
    "a run's record and what is kept beside it, as YAML; --include <parts>,",
    'comma-separated: record (the default), lines (the decide and refresh lines,',
    "each step's, the card it came from), concluded (what a run started with",
    '--from <runId> would be handed of it), timeline (where its time went: each',
    "round, the run in total, each step's tries) and changed (the files and lines",
    'each branch of its result changed, merged or not); --json: as JSON',
  ],
  spec: answerSpec(
    'record',
    '<runId> [--include <parts>] [--json]',
    ['runId'],
    [includeFlag('record', 'record, lines, concluded, timeline, changed')],
    { runId: RUN_NAMED },
  ),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/**
 * `nemia step <runId> <step> [--try <n>] [--include <parts>] [--keys <names>] [--fields <names>] [--body-from <n>] [--body-limit <n>]
 * [--files-from <path>] [--files-limit <n>] [--json]`: what a try of a step signed off with, its latest
 * by default, and, by `--include`, what the step was told and the path its task walked through the runtime's lifecycle. `--fields` names
 * the output fields answered whole however long, where the parts are read (`--json`, `--include`), which leave a long one out otherwise,
 * `--body-from` and `--body-limit` the page of the body, `--files-from` and `--files-limit` the page of its files, and `--keys` the keys of
 * the answer to give alone.
 */
export const STEP_WORDS = {
  name: 'step',
  served: [{ endpoint: 'steps.step', query: { fields: '' } }],
  usage:
    '<runId> <step> [--try <n>] [--include <parts>] [--keys <names>] [--fields <names>] [--body-from <n>] [--body-limit <n>] [--files-from <path>] [--files-limit <n>] [--json]',
  help: [
    "what a step's try signed off with: its latest, or --try <n>; --include <parts>,",
    'comma-separated: tries (the default), artifacts (the tries, with the files',
    'each handed on, counted alone otherwise), files (a page of what its files folder',
    'holds, with its totals), told (what the step was told, its brief',
    'by layer and its task by part) and path (the path its task walked through the',
    "runtime's lifecycle); the other parts as YAML, --json: all as JSON;",
    'with either, --fields <names>, comma-separated: the closeout fields to answer,',
    '* for all, where a long one is left out otherwise; --body-from <n> and',
    '--body-limit <n>: the characters of its body to answer; --files-from <path>',
    'and --files-limit <n>: the page of its files, from the next the page before gave;',
    '--keys <names>, comma-separated: those keys of the answer alone, as',
    'tries.check or tries.closeout.summary, as YAML, or JSON with --json;',
    'a name --fields or --keys gives that the answer does not hold is refused,',
    'naming those it does, and each try says how much it asks of you (asked)',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name' },
      { key: 'step', takes: 'required', kind: 'name' },
    ],
    flags: [
      { flag: '--try', kind: 'text', key: 'try', takes: "a try's number", twice: `${CLI} step takes --try once.` },
      includeFlag('step', 'tries, artifacts, files, told, path'),
      {
        flag: '--keys',
        kind: 'text',
        key: 'keys',
        takes: `--keys takes the keys of the answer to give alone, comma-separated: ${CLI} step <runId> <step> --keys tries.check`,
        twice: `${CLI} step takes --keys once: list the keys comma-separated.`,
      },
      {
        flag: '--fields',
        kind: 'text',
        key: 'fields',
        takes: `--fields takes the closeout fields to answer, comma-separated, * for all: ${CLI} step <runId> <step> --fields <names> --json`,
        twice: `${CLI} step takes --fields once: list the fields comma-separated.`,
      },
      {
        flag: '--body-from',
        kind: 'text',
        key: 'bodyFrom',
        takes: 'the character the body starts at',
        twice: `${CLI} step takes --body-from once.`,
      },
      {
        flag: '--body-limit',
        kind: 'text',
        key: 'bodyLimit',
        takes: 'how many characters of the body',
        twice: `${CLI} step takes --body-limit once.`,
      },
      {
        flag: '--files-from',
        kind: 'text',
        key: 'filesFrom',
        takes: "the path the page of the step's files starts at",
        twice: `${CLI} step takes --files-from once.`,
      },
      {
        flag: '--files-limit',
        kind: 'text',
        key: 'filesLimit',
        takes: "how many of the step's files",
        twice: `${CLI} step takes --files-limit once.`,
      },
      { flag: '--json', kind: 'switch', key: 'json', only: { side: 'cli', why: 'the api answers the whole answer, as JSON' } },
    ],
    unknown: takesNo(
      'step',
      "one run's id, one step's name, --try <n>, --include <parts>, --keys <names>, --fields <names>, --body-from <n>, --body-limit <n>, --files-from <path>, --files-limit <n> and --json",
    ),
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

export { WATCH_WORDS };

/** The group's words, in the order the help lists them. */
export const READ_WORDS = [
  RECORD_WORDS,
  STEP_WORDS,
  CHECK_OUTPUT_WORDS,
  DOWNLOAD_WORDS,
  WATCH_WORDS,
] as const satisfies readonly CommandWords[];
