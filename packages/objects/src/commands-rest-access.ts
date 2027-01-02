/**
 * The words of access. `nemia bind <role> <user> (--factory <factory> | --all-factories) [--expires <when> | --off]` hands a role to a user
 * in a factory, or in every one, until an end where one is given, or takes it back, by one whole write of the RoleBinding, or the
 * ClusterRoleBinding, named as the role is (`roleBindOf`). Which of the two is always typed, so a `--factory` forgotten never hands a role
 * out everywhere. `nemia access
 * <factory> record|refuse [--dry-run]`, served by `PUT /api/factories/:name/access`, whose handler takes the person's token alone, sets
 * what the factory does with a call no role grants: record it, or refuse it. With `--dry-run` it writes nothing and lists, from the
 * Ungranted records, each call that would now be refused. Out of an agent's reach (class `none`): a mode written is a grant withheld. And
 * `nemia auth can-i <verb> <resource>`, which says whether the caller may do a call, and which roles would allow it (`POST
 * /api/selfsubjectaccessreviews`). Pure.
 */
import type { Args, CommandWords, Flag } from './command.ts';
import { ANSWER_JSON, DRY_RUN } from './commands-flags.ts';
import { EXPIRES_TAKES, expiresAtOf } from './token.ts';
import { ACCESS_MODES, RESOURCE_VERBS } from './words.ts';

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
const BIND_USAGE = '<role> <user> (--factory <factory> | --all-factories) [--expires <when> | --off]';

/** How `nemia bind` is typed, as its refusals end on it. */
const BIND_SHAPE = `nemia bind ${BIND_USAGE}, as nemia bind signer sam --factory hiring`;

/** Why the end `nemia bind` is given is refused, or null where it is given none or one it takes. */
const endRefusal = (args: Args) => {
  if (typeof args.expires !== 'string') return null;
  if (args.off === true)
    return `--expires says when a role handed over ends, and --off takes it back now: type one of them: ${BIND_SHAPE}.`;
  const now = new Date();
  const end = expiresAtOf(args.expires, now);
  if (end === undefined) return `--expires takes ${EXPIRES_TAKES}, not ${args.expires}: ${BIND_SHAPE}.`;
  return end !== null && Date.parse(end) <= now.getTime()
    ? `--expires takes a time after now, and ${args.expires} has passed: ${BIND_SHAPE}.`
    : null;
};

/** What a `nemia bind` that says neither reach, or both, is told. */
const BIND_REACH = `nemia bind takes one factory by --factory, or every one, those made later too, by --all-factories: ${BIND_SHAPE}.`;

/** `nemia bind <role> <user>`: a role handed to a user in a factory, or in every one, or, with `--off`, taken back. */
export const BIND_WORDS = {
  name: 'bind',
  served: [
    { endpoint: 'rolebindings.put', tool: false },
    { endpoint: 'clusterrolebindings.put', tool: false },
  ],
  port: { through: 'apply' },
  usage: BIND_USAGE,
  help: [
    'hand a role to a user in a factory, or take it back with --off: the user',
    'joins or leaves the RoleBinding named as the role is, and whoever else it',
    'names stays. --all-factories hands over a role of the store in every',
    'factory, those made later too, by the ClusterRoleBinding of that name.',
    'Only someone who holds the role may, and it holds at once, for a gate',
    'that already waits too. --expires 8h, 2d, YYYY-MM-DD or YYYY-MM-DDTHH:MM',
    'ends it by itself then; with none it lasts until taken back, and typed',
    'again it takes the end given now',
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
        way: true,
        port: { keys: ['namespace'] },
        takes: `--factory takes the factory the role is handed over in: ${BIND_SHAPE}`,
      },
      {
        flag: '--all-factories',
        kind: 'switch',
        key: 'allFactories',
        way: true,
        port: { off: 'apply says it by the kind, a ClusterRoleBinding' },
      },
      {
        flag: '--expires',
        kind: 'text',
        key: 'expires',
        takes: `--expires takes when the user stops holding the role: ${EXPIRES_TAKES}: ${BIND_SHAPE}.`,
        port: { keys: ['subjects'] },
      },
      { flag: '--off', kind: 'switch', key: 'off', port: { keys: ['subjects'] } },
    ],
    unknown: (arg) => `nemia bind takes one role and one user, not ${arg}: ${BIND_SHAPE}.`,
    oneWay: BIND_REACH,
    missing: `nemia bind takes the role, then the user: ${BIND_SHAPE}.`,
  },
  check: (args) => (typeof args.factory === 'string' || args.allFactories === true ? endRefusal(args) : BIND_REACH),
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the `put` of the RoleBinding, or of the ClusterRoleBinding, of `objects`' Api" },
} as const satisfies CommandWords;

/** What `nemia auth can-i` takes. */
const CAN_I_USAGE = '<verb> <resource>[/<sub-resource>] [<name>] [-n <factory> | -A] [--json]';

/** How `nemia auth can-i` is typed, as its refusals end on it. */
const CAN_I_SHAPE = `nemia auth can-i ${CAN_I_USAGE}, as nemia auth can-i create runs/approve -n hiring`;

/** What each word of `nemia auth can-i` is on the port: a part of the one call its `spec` lists. */
const IN_SPEC = { keys: ['spec'] } as const;

/** `nemia auth can-i <verb> <resource>`: whether the caller may do a call, and the roles that would allow it. */
export const AUTH_CAN_I_WORDS = {
  name: 'auth can-i',
  usage: CAN_I_USAGE,
  help: [
    'whether you may do a call, why, and where you may not, the roles that',
    'would allow it. Said in the words of a role rule, as create runs/approve',
    'or get cards; -n names the factory (default without it), -A asks for',
    'every factory. A gate that names a role needs two: create runs/approve',
    'and create gates/answer <role>. A dry run is answered as its write.',
    'Exits 0 for yes and 1 for no. The call itself can still refuse for its',
    'own reasons',
  ],
  spec: {
    positionals: [
      { key: 'verb', takes: 'required', kind: 'name', port: IN_SPEC },
      { key: 'resource', takes: 'required', kind: 'name', port: IN_SPEC },
      { key: 'name', takes: 'optional', kind: 'name', port: IN_SPEC },
    ],
    flags: [
      ...['-n', '--namespace'].map(
        (flag) =>
          ({
            flag,
            kind: 'name',
            key: 'namespace',
            way: true,
            port: IN_SPEC,
            takes: `${flag} takes the factory the call is in: ${CAN_I_SHAPE}`,
          }) satisfies Flag,
      ),
      ...['-A', '--all-namespaces'].map(
        (flag) => ({ flag, kind: 'switch', key: 'allNamespaces', way: true, port: IN_SPEC }) satisfies Flag,
      ),
      ANSWER_JSON,
    ],
    unknown: (arg) => `nemia auth can-i does not take ${arg}: ${CAN_I_SHAPE}.`,
    oneWay: `nemia auth can-i takes one factory by -n, or every one by -A: ${CAN_I_SHAPE}.`,
    missing: `nemia auth can-i takes the verb, then the resource: ${CAN_I_SHAPE}.`,
  },
  check: (args) =>
    (RESOURCE_VERBS as readonly unknown[]).includes(args.verb)
      ? null
      : `the verb is one of ${RESOURCE_VERBS.join(', ')}, as a role rule names it: ${CAN_I_SHAPE}.`,
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the api serves it as the caller's own access review, `POST /api/selfsubjectaccessreviews`, with a handler of its own",
  },
  served: [{ endpoint: 'auth.canI' }],
} as const satisfies CommandWords;

/** The access words, in the order the help lists them. */
export const REST_ACCESS_WORDS = [ACCESS_WORDS, BIND_WORDS, AUTH_CAN_I_WORDS] as const satisfies readonly CommandWords[];
