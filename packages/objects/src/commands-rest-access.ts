/**
 * The words of access. `nemia bind <role> <user> --factory <factory> [--off]` hands a role to a user in a factory, or takes it back, by one
 * whole write of the RoleBinding named as the role is (`roleBindOf`). `nemia access <factory> record|refuse [--dry-run]`, served by
 * `PUT /api/factories/:name/access`, whose handler takes the person's token alone, sets what the factory does with a call no role grants:
 * record it, or refuse it. With `--dry-run` it writes nothing and lists, from the Ungranted records, each call that would now be refused.
 * Out of an agent's reach (class `none`): a mode written is a grant withheld. Pure.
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

/** What `nemia bind` takes. */
const BIND_USAGE = '<role> <user> --factory <factory> [--off]';

/** How `nemia bind` is typed, as its refusals end on it. */
const BIND_SHAPE = `nemia bind ${BIND_USAGE}, as nemia bind signer sam --factory hiring`;

/** `nemia bind <role> <user> --factory <factory>`: a role handed to a user in a factory, or, with `--off`, taken back. */
export const BIND_WORDS = {
  name: 'bind',
  served: [{ endpoint: 'rolebindings.put', tool: false }],
  port: { through: 'apply' },
  usage: BIND_USAGE,
  help: [
    'hand a role to a user in a factory, or take it back with --off: the user',
    'joins or leaves the RoleBinding named as the role is, and whoever else it',
    'names stays. Only someone who holds the role may, and it holds at once,',
    'for a gate that already waits too',
  ],
  spec: {
    positionals: [
      { key: 'role', takes: 'required', kind: 'name', port: { keys: ['name', 'roleRef'] } },
      { key: 'user', takes: 'required', kind: 'name', port: { keys: ['subjects'] } },
    ],
    flags: [
      {
        flag: '--factory',
        kind: 'name',
        key: 'factory',
        port: { keys: ['namespace'] },
        takes: `--factory takes the factory the role is handed over in: ${BIND_SHAPE}`,
        twice: `nemia bind takes --factory once, one factory at a time: ${BIND_SHAPE}`,
      },
      { flag: '--off', kind: 'switch', key: 'off', port: { keys: ['subjects'] } },
    ],
    unknown: (arg) => `nemia bind takes one role and one user, not ${arg}: ${BIND_SHAPE}.`,
    missing: `nemia bind takes the role, then the user: ${BIND_SHAPE}.`,
  },
  check: (args) => (typeof args.factory === 'string' ? null : `nemia bind names the factory with --factory: ${BIND_SHAPE}.`),
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the RoleBinding's `put` of `objects`' Api" },
} as const satisfies CommandWords;

/** The access words, in the order the help lists them. */
export const REST_ACCESS_WORDS = [ACCESS_WORDS, BIND_WORDS] as const satisfies readonly CommandWords[];
