/**
 * The words of the who-am-I read: `nemia auth whoami`, served by the `auth` group of the api (`GET /api/selfsubjectreview`). Pure.
 */
import type { CommandWords } from './command.ts';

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
    why: 'it answers who the caller of the api is, which the command line prints; a session has no use for the words',
  },
  served: [{ endpoint: 'auth.whoami' }],
} as const satisfies CommandWords;
