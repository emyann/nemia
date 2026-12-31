/**
 * The words of a factory's programs beside the general ones: `nemia programs log`, what a program printed, a page at a time, and `nemia
 * programs restart`, a program started again; each a tool of the MCP port. Whether a position is one of the program's, and whether a
 * program may start again, is the api's to refuse. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag } from './command.ts';
import { PROGRAM_LOG_PAGE } from './reads.ts';

/** A text flag of `nemia programs log` given once, under the key it names. */
const flagOf = (flag: string, key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes: `${flag} takes ${takes}`, twice: `${CLI} programs log takes ${flag} once.` }) as const satisfies Flag;

/** The keys that each name a place to read, of which a read takes one. */
const PLACES = ['attempt', 'before', 'from'] as const;

/** The refusal of a read that names more than one place, or null. */
const placesRefused = (args: Args) => {
  const named = PLACES.filter((key) => args[key] !== undefined).map((key) => `--${key}`);
  if (named.length < 2) return null;
  return `${CLI} programs log reads from one place, not from ${named.join(' and ')}: keep one of them.`;
};

const USAGE = '<factory> <program> [--attempt <n> | --before <position> | --from <position>] [--limit <n>]';

/** `nemia programs log`: what a factory's program printed. */
export const PROGRAMS_LOG_WORDS = {
  name: 'programs log',
  served: [{ endpoint: 'programs.log', query: { limit: String(PROGRAM_LOG_PAGE.byDefault) } }],
  usage: USAGE,
  help: [
    "what a factory's program printed, its last lines by default; --before or --from",
    '<position>: the lines before or after a page, as that page says it;',
    '--attempt <n>: the last lines of an earlier start; --limit <n>: that many',
  ],
  spec: {
    positionals: [
      { key: 'factory', takes: 'required', kind: 'name', port: { keys: ['namespace'] } },
      { key: 'program', takes: 'required', kind: 'name', port: { keys: ['name'] } },
    ],
    flags: [
      flagOf('--attempt', 'attempt', 'the start of the program to read, counted from 1'),
      flagOf('--before', 'before', 'the position a page gave, to read the lines before it'),
      flagOf('--from', 'from', 'the position a page gave, to read on from it'),
      flagOf('--limit', 'limit', 'the most lines to print, a whole number from 1'),
    ],
    unknown: (arg) => `${CLI} programs log takes ${USAGE}: not ${arg}.`,
  },
  check: placesRefused,
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** `nemia programs restart`: a factory's program started again. */
export const PROGRAMS_RESTART_WORDS = {
  name: 'programs restart',
  served: [{ endpoint: 'programs.restart' }],
  usage: '<factory> <program>',
  help: [
    "start a factory's program again: the one that runs is stopped, and a new one",
    'starts within seconds of its end, with the values its Secrets hold then. One that',
    'is down starts too. What it printed before goes: read nemia programs log first.',
    'One factories share starts again for all of them, so it takes a role over every one',
  ],
  spec: {
    positionals: [
      { key: 'factory', takes: 'required', kind: 'name', port: { keys: ['namespace'] } },
      { key: 'program', takes: 'required', kind: 'name', port: { keys: ['name'] } },
    ],
    flags: [],
    unknown: (arg) => `${CLI} programs restart takes <factory> <program>: not ${arg}.`,
  },
  writes: true,
  class: 'ask',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const PROGRAM_WORDS = [PROGRAMS_LOG_WORDS, PROGRAMS_RESTART_WORDS] as const satisfies readonly CommandWords[];
