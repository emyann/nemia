/**
 * The word of a factory's access mode: `nemia access <factory> record|refuse [--dry-run]`, served by `PUT /api/factories/:name/access`,
 * whose handler takes the person's token alone. The mode says what the factory does with a call no role grants: record it, or refuse it.
 * With `--dry-run` it writes nothing and lists, from the Ungranted records, each call that would now be refused. Out of an agent's reach
 * (class `none`): a mode written is a grant withheld. Pure.
 */
import type { Args, CommandWords } from './command.ts';
import { DRY_RUN } from './commands-flags.ts';
import { ACCESS_MODES } from './words.ts';

/** How `nemia access` is typed, as its refusals end on it. */
const ACCESS_SHAPE = 'nemia access <factory> <record|refuse> [--dry-run], as nemia access hiring refuse --dry-run';

/** The refusal of a mode that is neither word, or null where it is one. */
const modeRefusal = (mode: Args[string]) =>
  (ACCESS_MODES as readonly unknown[]).includes(mode)
    ? null
    : `the mode is record or refuse, not ${typeof mode === 'string' ? mode : JSON.stringify(mode)}: ${ACCESS_SHAPE}.`;

/** `nemia access <factory> <record|refuse>`: a factory's access mode switched, or, with `--dry-run`, what would be refused listed. */
export const ACCESS_WORDS = {
  name: 'access',
  usage: '<factory> <record|refuse> [--dry-run]',
  help: [
    'switch what a factory does with a call no role grants: record, which',
    'answers it and keeps it among the ungranted calls (every factory starts',
    'there), or refuse, which answers it 403. --dry-run writes nothing and',
    'lists each call that would now be refused, by agent, step or program, so',
    'a rule can be proposed for it first. Only you switch it',
  ],
  spec: {
    positionals: [
      { key: 'factory', takes: 'required', kind: 'name' },
      { key: 'mode', takes: 'required', kind: 'name' },
    ],
    flags: [DRY_RUN],
    unknown: (arg) => `nemia access takes a factory and its mode, not ${arg}: ${ACCESS_SHAPE}.`,
    missing: `nemia access takes a factory and its mode: ${ACCESS_SHAPE}.`,
  },
  check: (args) => modeRefusal(args.mode),
  writes: true,
  class: 'none',
  only: {
    side: 'cli',
    why: "the api serves its endpoint with a handler of its own, which takes a token the person holds alone; a mode written decides what no role grants, never a tool's",
  },
  served: [{ endpoint: 'factories.setAccess', tool: false }],
  port: { off: 'a mode written decides what no role grants, so the person alone sets it' },
} as const satisfies CommandWords;

/** The access words, in the order the help lists them. */
export const REST_ACCESS_WORDS = [ACCESS_WORDS] as const satisfies readonly CommandWords[];
