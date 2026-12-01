/**
 * The words of the factories' verbs: every `nemia factory …`. This file holds the factory's own — listed, filed and its places trusted
 * again — and lists the group in help order, its other verbs
 * cut by concept into the files beside it (`commands-factories-<concept>.ts`). Pure.
 */
import { type CommandWords, type Spec } from './command.ts';
import { answerSpec, leftOut } from './commands-flags.ts';
import { FACTORY_HOME_WORDS } from './commands-factories-home.ts';
import { FACTORY_MANUAL } from './commands-factories-manual.ts';
import { FACTORY_MOVE_WORDS } from './commands-factories-move.ts';
import { FACTORY_SERVER_SIGN_IN_WORDS } from './commands-factories-parts.ts';
import {
  APPLY_USAGE,
  FACTORY_ADOPT_WORDS,
  FACTORY_APPLY_WORDS,
  FACTORY_DIFF_WORDS,
  FACTORY_RESOLVE_WORDS,
  FACTORY_UPGRADE_WORDS,
  NO_TRUST,
  retiredRepo,
  VOLUMES,
} from './commands-factories-templated.ts';
import { FACTORY_INSTRUCT_WORDS, FACTORY_INSTRUCTION_WORDS, FACTORY_RULES_WORDS } from './commands-factories-words.ts';

/** `nemia factory`: the default factory, then each in the store; a word it does not take is refused naming its forms. */
export const FACTORY_LIST_WORDS = {
  name: 'factory',
  served: [{ endpoint: 'factories.listAll' }],
  usage: '',
  help: [
    "the store's factories: the default first — every run and card that",
    'names no factory, read, never written — then each by name with its',
    'repositories (nemia factory --help)',
  ],
  spec: {
    positionals: [],
    flags: [],
    unknown: (arg) =>
      `nemia factory does not take ${arg}. It lists the factories — nemia factory ls — files one with nemia factory add <name> [--volume <path|url>:rw], takes a hand-made one over by a template with nemia factory diff <name> --template <folder|archive>, then nemia factory adopt, trusts its places again with nemia factory trust <name>, writes the rules its agents are told with nemia factory rules <name> --file <path>, says where Nemia's instruction for it is kept with nemia factory instruction <name>, and writes it with nemia factory instruct <name> --file <path>. What a factory is made of is changed with nemia apply, taken back with nemia delete, and read with nemia get (nemia factory --help).`,
  },
  writes: false,
  class: 'read',
  only: { side: 'cli', why: "the api serves it as the Factory's `listAll` of `objects`' Api, calling this handler" },
  manual: FACTORY_MANUAL,
} as const satisfies CommandWords;

/** `nemia factory ls`: the same listing, by its name. */
export const FACTORY_LS_WORDS = {
  name: 'factory ls',
  served: [{ endpoint: 'factories.listAll' }],
  usage: '',
  help: ['the same, by its name'],
  spec: {
    positionals: [],
    flags: [],
    unknown: (arg) => `nemia factory ls takes nothing, and was given ${arg}: nemia factory ls lists every factory.`,
  },
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the api serves it as the Factory's `listAll` of `objects`' Api, calling this handler: ls is the command line's second name for it",
  },
} as const satisfies CommandWords;

/** `nemia factory add`'s spec: the factory's name, then `--volume` once per volume, none or several, and `--no-trust`. */
const ADD_SPEC: Spec = {
  positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
  flags: [VOLUMES, NO_TRUST],
  unknown: (arg) =>
    retiredRepo('add', arg) ??
    (arg === '--template' || arg.startsWith('--template=')
      ? `nemia factory add files a factory by hand and does not take --template: a factory made from a template is filed by nemia factory apply ${APPLY_USAGE}.`
      : arg.startsWith('-')
        ? `nemia factory add does not take ${arg}. It takes the factory's name, then --volume <path|url>:ro|:rw, once per volume, and --no-trust.`
        : `nemia factory add files one factory, and ${arg} is a second: nemia factory add <name> [--volume <path|url>:ro|:rw ...], once per factory.`),
  apart: () => VOLUMES.takes,
  missing:
    "nemia factory add takes the factory's name, first: nemia factory add <name> [--volume <path|url>:ro|:rw ...]. Nothing was filed.",
};

/** `nemia factory add`: one factory filed; then, unless `--no-trust`, each of its places trusted for the harnesses that keep a trust. */
export const FACTORY_ADD_WORDS = {
  name: 'factory add',
  served: [{ endpoint: 'factories.create' }],
  usage: '<name> [--volume <path|url>:ro|:rw ...] [--no-trust]',
  help: [
    'file a factory: a lowercase slug, with none or several volumes, each a folder or',
    'a git URL, cloned; each writable one trusted for its steps unless --no-trust',
  ],
  spec: ADD_SPEC,
  check: (args) => leftOut(ADD_SPEC, args),
  writes: true,
  class: 'ask',
  only: {
    side: 'cli',
    why: "the api serves it as the Factory's `create` of `objects`' Api, calling this handler: its places are directories of the machine the store runs on, which it names and checks, or git URLs that machine clones",
  },
} as const satisfies CommandWords;

/** `nemia factory trust`: the trust of one factory's places asked again, where the store runs. */
export const FACTORY_TRUST_WORDS = {
  name: 'factory trust',
  served: [{ endpoint: 'factories.trust' }],
  usage: '<name>',
  help: ["trust a factory's places for the harnesses its steps run on, so each", "place's own settings apply to them"],
  spec: {
    positionals: [{ key: 'factory', takes: 'required', kind: 'name' }],
    flags: [],
    unknown: (arg) =>
      `nemia factory trust trusts one factory's places, and ${arg} is a second: nemia factory trust <name>, once per factory.`,
    missing: 'nemia factory trust takes the name of the factory, as nemia factory ls lists it: nemia factory trust <name>.',
  },
  writes: true,
  class: 'ask',
} as const satisfies CommandWords;

/** What `factory commands` takes. */
const COMMANDS_USAGE = '<factory> [--json]';

/** `nemia factory commands <factory>`: the commands a factory's steps run, as the factory says them. */
export const FACTORY_COMMANDS_WORDS = {
  name: 'factory commands',
  served: [{ endpoint: 'factories.commands' }],
  usage: COMMANDS_USAGE,
  help: ["the commands a factory's steps run, its checks among them, as YAML;", '--json: as JSON'],
  spec: answerSpec('factory commands', COMMANDS_USAGE, ['factory']),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const FACTORY_WORDS = [
  FACTORY_LIST_WORDS,
  FACTORY_LS_WORDS,
  FACTORY_ADD_WORDS,
  FACTORY_APPLY_WORDS,
  FACTORY_ADOPT_WORDS,
  FACTORY_DIFF_WORDS,
  FACTORY_UPGRADE_WORDS,
  FACTORY_RESOLVE_WORDS,
  FACTORY_SERVER_SIGN_IN_WORDS,
  FACTORY_RULES_WORDS,
  FACTORY_COMMANDS_WORDS,
  FACTORY_INSTRUCTION_WORDS,
  FACTORY_INSTRUCT_WORDS,
  FACTORY_TRUST_WORDS,
  FACTORY_MOVE_WORDS,
  FACTORY_HOME_WORDS,
] as const satisfies readonly CommandWords[];
