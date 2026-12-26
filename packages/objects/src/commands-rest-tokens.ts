/**
 * The words of the standing tokens: `nemia token add`, `nemia token ls` and `nemia token rm`, each served by the `tokens` group
 * of the api (`GET` and `POST /api/tokens`, `DELETE /api/tokens/:name`), whose handlers take the owner's token alone. A token is minted
 * for a user (`--user`), as `nemia token add laptop --user owner`. The writes are out of an agent's reach (class `none`): a token
 * minted is a credential. And `nemia auth whoami`, which says which user a token signs in (`GET /api/selfsubjectreview`). Pure.
 */
import type { CommandWords } from './command.ts';
import { expiresAtOf } from './token.ts';

/** Why a token command is the command line's, beside the endpoint the api serves it on. */
const CLI_ALONE = {
  side: 'cli',
  why: "the api serves its endpoint with a handler of its own, which takes the owner's token alone; a token minted is a credential, never a tool's",
} as const;

/** How `nemia token add` is typed, as its refusals end on it. */
const ADD_SHAPE = 'nemia token add <name> --user <user> [--expires <when>], as nemia token add laptop --user owner --expires 30d';

/** `nemia token add <name> --user <user>`: a standing token minted for a user, printed this once. */
export const TOKEN_ADD_WORDS = {
  name: 'token add',
  usage: '<name> --user <user> [--expires <when>]',
  help: [
    'mint a token under a name, printed this once: the store keeps only its',
    'digest. A request presenting it, as Authorization: Bearer <token>, is',
    'the user --user names: owner for your own device, or another user held',
    'to the roles bound to it (nemia apply -f). --expires 30d, 90d, <n>d,',
    'YYYY-MM-DD or never (the default) says when it stops working.',
    'nemia token rm frees it',
  ],
  spec: {
    positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
    flags: [
      {
        flag: '--user',
        kind: 'name',
        key: 'user',
        takes: `--user takes the user the token signs in, as owner for your own device: ${ADD_SHAPE}.`,
      },
      {
        flag: '--expires',
        kind: 'text',
        key: 'expires',
        takes: `--expires takes when the token stops working: 30d, 90d, <n>d, YYYY-MM-DD or never: ${ADD_SHAPE}.`,
        port: { keys: ['expiresAt'] },
      },
    ],
    unknown: (arg) => `nemia token add takes the token's name and --user, not ${arg}: ${ADD_SHAPE}.`,
    missing: `nemia token add takes the token's name: ${ADD_SHAPE}.`,
  },
  check: (args) => {
    if (args.user === undefined)
      return `--user names the user the token signs in, and this one names none: add --user owner for your own device: ${ADD_SHAPE}.`;
    if (typeof args.expires === 'string' && expiresAtOf(args.expires, new Date()) === undefined)
      return `--expires takes 30d, 90d, <n>d (1 to 3650), YYYY-MM-DD or never, not ${args.expires}: ${ADD_SHAPE}.`;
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
    'the tokens, by name: the user each signs in, its roles, who minted it,',
    'when it was minted and when it expires. Never a token itself',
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

/** `nemia auth whoami`: the name and groups the api takes the caller to be, as `kubectl auth whoami` prints them. */
export const AUTH_WHOAMI_WORDS = {
  name: 'auth whoami',
  usage: '',
  help: ['the user you are, as the api knows you: your name and groups'],
  spec: { positionals: [], flags: [], unknown: (arg) => `nemia auth whoami takes nothing, not ${arg}: nemia auth whoami.` },
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the api serves it as the caller's own review, `GET /api/selfsubjectreview`, with a handler of its own",
  },
  served: [{ endpoint: 'auth.whoami', tool: false }],
  port: { off: 'auth_can-i says it too, in status.userInfo, given an empty list of calls' },
} as const satisfies CommandWords;

/** The token words, and who-am-I beside them, in the order the help lists them. */
export const REST_TOKEN_WORDS = [
  TOKEN_ADD_WORDS,
  TOKEN_LS_WORDS,
  TOKEN_RM_WORDS,
  AUTH_WHOAMI_WORDS,
] as const satisfies readonly CommandWords[];
