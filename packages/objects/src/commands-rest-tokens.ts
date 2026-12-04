/**
 * The words of the person's standing tokens: `nemia token add`, `nemia token ls` and `nemia token rm`, each served by the `tokens` group
 * of the api (`GET` and `POST /api/tokens`, `DELETE /api/tokens/:name`), whose handlers take the person's token alone. A token is minted
 * for the person, under the name of the device it is for, or for an agent (`--agent`), bound to one factory (`--factory`) or store-wide,
 * and holding the roles named (`--clusterrole`, `--role`, as `kubectl create rolebinding` spells them). The writes are out
 * of an agent's reach (class `none`): a token minted is a credential. Pure.
 */
import type { CommandWords } from './command.ts';
import { expiresAtOf } from './token.ts';

/** Why a token command is the command line's, beside the endpoint the api serves it on. */
const CLI_ALONE = {
  side: 'cli',
  why: "the api serves its endpoint with a handler of its own, which takes a token the person holds alone; a token minted is a credential, never a tool's",
} as const;

/** How `nemia token add` is typed, as its refusals end on it. */
const ADD_SHAPE =
  'nemia token add <name> [--agent <agent>] [--factory <factory>] [--clusterrole <names>] [--role <names>] [--expires <when>], as nemia token add ci --clusterrole view --expires 30d';

/** `nemia token add <name>`: a standing token minted, printed this once. */
export const TOKEN_ADD_WORDS = {
  name: 'token add',
  usage: '<name> [--agent <agent>] [--factory <factory>] [--clusterrole <names>] [--role <names>] [--expires <when>]',
  help: [
    'mint a token under a name, printed this once: the store keeps only its',
    'digest. With no roles it is yours, named for the device it is for: a',
    'request presenting it, as Authorization: Bearer <token>, is you. With',
    '--clusterrole <names> (as view, edit) or --role <names> (roles of the',
    'factory, which needs --factory), each a comma list, it is an agent held',
    'to those roles, whatever the factory’s access mode: --agent <agent>',
    'names it, else it is named for the token. --expires 30d, 90d, <n>d,',
    'YYYY-MM-DD or never (the default) says when it stops working.',
    'nemia token rm frees it',
  ],
  spec: {
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [
      { flag: '--agent', kind: 'name', key: 'agent', takes: `--agent takes the agent that holds the token: ${ADD_SHAPE}.` },
      { flag: '--factory', kind: 'name', key: 'factory', takes: `--factory takes the factory the token is bound to: ${ADD_SHAPE}.` },
      {
        flag: '--clusterrole',
        kind: 'text',
        key: 'clusterroles',
        takes: `--clusterrole takes the ClusterRoles the token holds, a comma list like view,edit: ${ADD_SHAPE}.`,
      },
      {
        flag: '--expires',
        kind: 'text',
        key: 'expires',
        takes: `--expires takes when the token stops working: 30d, 90d, <n>d, YYYY-MM-DD or never: ${ADD_SHAPE}.`,
      },
      {
        flag: '--role',
        kind: 'text',
        key: 'roles',
        takes: `--role takes the Roles of its factory the token holds, a comma list: ${ADD_SHAPE}.`,
      },
    ],
    unknown: (arg) => `nemia token add takes the token's name and its holder's flags, not ${arg}: ${ADD_SHAPE}.`,
    missing: `nemia token add takes the token's name: ${ADD_SHAPE}.`,
  },
  check: (args) => {
    const roled = args.clusterroles !== undefined || args.roles !== undefined;
    if (args.agent === undefined && !roled && args.factory !== undefined)
      return `--factory says an agent's token, and this one names no roles: add --clusterrole view, or another role: ${ADD_SHAPE}.`;
    if (typeof args.expires === 'string' && expiresAtOf(args.expires, new Date()) === undefined)
      return `--expires takes 30d, 90d, <n>d (1 to 3650), YYYY-MM-DD or never, not ${args.expires}: ${ADD_SHAPE}.`;
    if (args.agent !== undefined && !roled)
      return `an agent's token holds at least one role, and this one names none: add --clusterrole view, or another role: ${ADD_SHAPE}.`;
    if (args.roles !== undefined && args.factory === undefined)
      return `--role names Roles of one factory, and this one names no --factory: ${ADD_SHAPE}.`;
    return null;
  },
  writes: true,
  class: 'none',
  only: CLI_ALONE,
  served: [{ endpoint: 'tokens.mint' }],
} as const satisfies CommandWords;

/** `nemia token ls`: the standing tokens the store keeps, never a token itself. */
export const TOKEN_LS_WORDS = {
  name: 'token ls',
  usage: '',
  help: [
    'the tokens you minted, by name: who holds each, the factory and the',
    'roles of an agent’s, when it was minted and when it expires. Never a',
    'token itself',
  ],
  spec: { positionals: [], flags: [], unknown: (arg) => `nemia token ls takes nothing, not ${arg}: nemia token ls.` },
  writes: false,
  class: 'read',
  only: CLI_ALONE,
  served: [{ endpoint: 'tokens.list' }],
} as const satisfies CommandWords;

/** `nemia token rm <name>`: the token named retired, a request presenting it refused from then on. */
export const TOKEN_RM_WORDS = {
  name: 'token rm',
  usage: '<name>',
  help: ['retire the token named <name>: a request presenting it is refused', 'from then on'],
  spec: {
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [],
    unknown: (arg) => `nemia token rm takes the token's name alone, not ${arg}: nemia token rm <name>, as nemia token rm laptop.`,
    missing: `nemia token rm takes the token's name: nemia token rm <name>, as nemia token rm laptop.`,
  },
  writes: true,
  class: 'none',
  only: CLI_ALONE,
  served: [{ endpoint: 'tokens.retire' }],
} as const satisfies CommandWords;

/** The token words, in the order the help lists them. */
export const REST_TOKEN_WORDS = [TOKEN_ADD_WORDS, TOKEN_LS_WORDS, TOKEN_RM_WORDS] as const satisfies readonly CommandWords[];
