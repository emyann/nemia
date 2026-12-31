/**
 * The words of a factory's Secrets that no general verb does: a key's value set (`nemia factory secret set`), read from stdin alone, and a
 * key removed (`nemia factory secret unset`). The Secrets are read with `nemia get secrets` and removed with `nemia delete`. Pure.
 */
import { type CommandWords } from './command.ts';
import { writerSpec } from './commands-writers.ts';

/** What both take. */
const SECRET_USAGE = '<factory> <secret> <key>';

/** The factory, the Secret and the key, as each is typed. */
const WHICH_KEY = [
  { key: 'factory', takes: 'required', kind: 'name', port: { keys: ['namespace'] } },
  { key: 'secret', takes: 'required', kind: 'name', port: { keys: ['name'] } },
  { key: 'key', takes: 'required', kind: 'name' },
] as const;

/** `nemia factory secret set <factory> <secret> <key>`: a key's value, from stdin. */
export const FACTORY_SECRET_SET_WORDS = {
  name: 'factory secret set',
  served: [{ endpoint: 'secrets.setKey', tool: false }],
  port: { off: 'a tool call would carry the value through a session, its journal and its transcript' },
  usage: `${SECRET_USAGE} < <file>`,
  help: [
    "a key of a factory's Secret set, or replaced, to what stdin holds, one",
    'trailing line break left out: printf %s "$TOKEN" | nemia factory secret',
    'set <factory> <secret> <key>. No command reads it back; what waited for',
    'it starts, and a program that runs takes it at nemia programs restart. A',
    'server, a step, a check or a program names it in its env as',
    '{ valueFrom: { secretKeyRef: { name, key } } }',
  ],
  spec: writerSpec('factory secret set', SECRET_USAGE, WHICH_KEY, []),
  writes: true,
  class: 'none',
  only: { side: 'cli', why: "the api serves it as the Secret's `setKey` of `objects`' Api" },
} as const satisfies CommandWords;

/** `nemia factory secret unset <factory> <secret> <key>`: a key removed, and its value with it. */
export const FACTORY_SECRET_UNSET_WORDS = {
  name: 'factory secret unset',
  served: [{ endpoint: 'secrets.unsetKey', tool: false }],
  port: { off: "no session removes a key, whatever its roles: a person types it, or removes it on the factory's page" },
  usage: SECRET_USAGE,
  help: ["a key of a factory's Secret removed with its value; what names it waits", 'until it is set again'],
  spec: writerSpec('factory secret unset', SECRET_USAGE, WHICH_KEY, []),
  writes: true,
  class: 'none',
  only: { side: 'cli', why: "the api serves it as the Secret's `unsetKey` of `objects`' Api" },
} as const satisfies CommandWords;
