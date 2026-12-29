/**
 * The words of `nemia library add` and `nemia library rm`: what a factory adds from the store's library (`library add`, `library rm`),
 * each add a LibraryAdd of the
 * factory's namespace, `<kind>.<name>`. The library is read with `nemia get <kind> -A`.
 */
import { LIBRARY_ADD_KINDS } from './words.ts';
import type { Args, CommandWords, Flag, Spec } from './command.ts';

const CLI = 'nemia';

/** What `library add` and `library rm` take. */
const ADD_USAGE = `<${LIBRARY_ADD_KINDS.join('|')}> <name> --factory <factory>`;

/** The factory a library add or removal names, refused in the words of `verb` where it is left out. */
const factoryFlag = (verb: string) =>
  ({
    flag: '--factory',
    kind: 'name',
    key: 'factory',
    port: { keys: ['namespace'] },
    takes: `--factory takes the factory the item is added to: ${CLI} library ${verb} ${ADD_USAGE}`,
    twice: `${CLI} library ${verb} takes --factory once: one factory at a time.`,
  }) satisfies Flag;

/** The words a library add or removal parses, refused in the words of `verb`. */
const addSpec = (verb: string) =>
  ({
    positionals: [
      { key: 'kind', takes: 'required', kind: 'name', port: { keys: ['name'] } },
      { key: 'name', takes: 'required', kind: 'name' },
    ],
    flags: [factoryFlag(verb)],
    unknown: (arg) =>
      arg.startsWith('-')
        ? `${CLI} library ${verb} does not take ${arg}: ${CLI} library ${verb} ${ADD_USAGE}.`
        : `${CLI} library ${verb} takes one kind and one name, and ${arg} is one more: ${CLI} library ${verb} ${ADD_USAGE}, once per item.`,
    missing: `${CLI} library ${verb} takes the kind, then the name: ${CLI} library ${verb} ${ADD_USAGE}.`,
  }) satisfies Spec;

/** The refusal of an add or a removal with no factory, or a kind the library does not hold. */
const addCheck = (verb: string) => (args: Args) => {
  if (typeof args.factory !== 'string')
    return `${CLI} library ${verb} names the factory with --factory: ${CLI} library ${verb} ${ADD_USAGE}.`;
  return (LIBRARY_ADD_KINDS as readonly unknown[]).includes(args.kind)
    ? null
    : `${CLI} library ${verb} takes a kind the library holds, ${LIBRARY_ADD_KINDS.join(', ')}, not ${String(args.kind)}: ${CLI} library ${verb} ${ADD_USAGE}.`;
};

/** `nemia library add <kind> <name> --factory <factory>`: a library item added to a factory, which resolves it from then on. */
export const LIBRARY_ADD_WORDS = {
  name: 'library add',
  served: [{ endpoint: 'libraryadds.put', tool: false }],
  port: { through: 'apply' },
  usage: ADD_USAGE,
  help: [
    'add an item of the library to a factory, which resolves it from then on.',
    'A local MCP server is added at the version the library holds now: add it',
    'again to take a newer one',
  ],
  spec: addSpec('add'),
  check: addCheck('add'),
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the LibraryAdd's `put` of `objects`' Api" },
} as const satisfies CommandWords;

/** `nemia library rm <kind> <name> --factory <factory>`: a factory's add taken off, the item left in the library. */
export const LIBRARY_RM_WORDS = {
  name: 'library rm',
  served: [{ endpoint: 'libraryadds.delete', tool: false }],
  port: { through: 'delete' },
  usage: ADD_USAGE,
  help: ['take an add off a factory: the item stays in the library'],
  spec: addSpec('rm'),
  check: addCheck('rm'),
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the LibraryAdd's `delete` of `objects`' Api" },
} as const satisfies CommandWords;

/** The library's commands. */
export const LIBRARY_WORDS_ALL = [LIBRARY_ADD_WORDS, LIBRARY_RM_WORDS] as const;
