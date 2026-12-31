/**
 * The words of the factories' verbs: every `nemia factory …`. This file holds the factory's own — filed and its places trusted
 * again — and lists the group in help order, its other verbs
 * cut by concept into the files beside it (`commands-factories-<concept>.ts`). Pure.
 */
import { CLI, type CommandWords, type Flag, type Spec, type WordPort } from './command.ts';
import { answerSpec, DRY_RUN, leftOut, NO_TRUST } from './commands-flags.ts';
import { FACTORY_HOME_WORDS } from './commands-factories-home.ts';
import { FACTORY_MANUAL } from './commands-factories-manual.ts';
import { FACTORY_MOVE_WORDS } from './commands-factories-move.ts';
import { FACTORY_SERVER_SIGN_IN_WORDS } from './commands-factories-parts.ts';
import { FACTORY_SECRET_SET_WORDS, FACTORY_SECRET_UNSET_WORDS } from './commands-factories-secrets.ts';
import {
  FACTORY_ADOPT_WORDS,
  FACTORY_RESOLVE_WORDS,
  FACTORY_UPGRADE_WORDS,
  retiredRepo,
  SET,
  VOLUMES,
} from './commands-factories-templated.ts';
import { FACTORY_WORDS_WORDS } from './commands-factories-words.ts';

/**
 * `nemia factory add`'s spec: the factory's name, `--template`, then `--volume` once per volume, none or several, a `--set` per
 * setting and `--no-trust`.
 */
const ADD_SPEC: Spec = {
  positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
  flags: [
    {
      flag: '--template',
      kind: 'text',
      key: 'template',
      takes:
        "--template takes the name of a builtin template, a template's folder, the one that holds its nemia.yaml, an archive nemia template pack wrote, or a template a catalog lists: nemia factory add <name> --template <name|folder|archive|name@catalog>",
      twice: 'nemia factory add takes --template once: a factory is made from one template.',
    },
    VOLUMES,
    SET,
    NO_TRUST,
    {
      flag: '--plan',
      kind: 'text',
      key: 'plan',
      takes: '--plan takes the digest nemia factory add --dry-run printed: --plan sha256:<hex>',
      twice: 'take --plan once: a factory is made by the one plan it was previewed by.',
    },
    DRY_RUN,
  ],
  unknown: (arg) =>
    retiredRepo(arg) ??
    (arg.startsWith('-')
      ? `nemia factory add does not take ${arg}. It takes the factory's name, --template <name|folder|archive|name@catalog>, --volume <path|url>:ro|:rw once per volume, --set <key>=<value> once per setting, --no-trust, --plan <digest> and --dry-run.`
      : `nemia factory add files one factory, and ${arg} is a second: nemia factory add <name> [--template <name|folder|archive|name@catalog>] [--volume <path|url>:ro|:rw ...], once per factory.`),
  apart: () => VOLUMES.takes,
  missing:
    "nemia factory add takes the factory's name, first: nemia factory add <name> [--template <name|folder|archive|name@catalog>] [--volume <path|url>:ro|:rw ...]. Nothing was filed.",
};

/**
 * `nemia factory add`: one factory filed, from a template where `--template` names one; then, unless `--no-trust`, each of its places
 * trusted for the harnesses that keep a trust. Asked of the person every time: a templated make is as strict as the apply it replaced.
 */
export const FACTORY_ADD_WORDS = {
  name: 'factory add',
  served: [{ endpoint: 'factories.create' }],
  usage:
    '<name> [--template <name|folder|archive|name@catalog>] [--volume <path|url>:ro|:rw ...] [--set <key>=<value> ...] [--no-trust] [--dry-run | --plan <digest>]',
  help: [
    'file a factory: a lowercase slug, with none or several volumes, each a folder or',
    'a git URL, cloned; each writable one trusted for its steps unless --no-trust;',
    'with --template, made from a template that passes its check, its settings',
    'given with --set; the daemon renders its tree; a template a catalog',
    'lists, or one with a role that sets Secrets, is made only by the --plan',
    'its --dry-run printed',
  ],
  spec: ADD_SPEC,
  check: (args) => leftOut(ADD_SPEC, args),
  manual: FACTORY_MANUAL,
  writes: true,
  class: { bare: 'ask', readsUnder: '--dry-run' },
  asksAlways: true,
  only: {
    side: 'cli',
    why: "the api serves it as the Factory's `create` of `objects`' Api, calling this handler: its places are directories of the machine the store runs on, which it names and checks, or git URLs that machine clones",
  },
} as const satisfies CommandWords;

/** `<factory>` on the port, whose tools of a factory name it as every object is named. */
const FACTORY_NAMED = { keys: ['name'] } as const satisfies WordPort;

/** `nemia factory trust`: the trust of one factory's places asked again, where the store runs. */
export const FACTORY_TRUST_WORDS = {
  name: 'factory trust',
  served: [{ endpoint: 'factories.trust' }],
  usage: '<name>',
  help: ["trust a factory's places for the harnesses its steps run on, so each", "place's own settings apply to them"],
  spec: {
    positionals: [{ key: 'factory', takes: 'required', kind: 'name', port: FACTORY_NAMED }],
    flags: [],
    unknown: (arg) =>
      `nemia factory trust trusts one factory's places, and ${arg} is a second: nemia factory trust <name>, once per factory.`,
    missing: 'nemia factory trust takes the name of the factory, as nemia get factories lists it: nemia factory trust <name>.',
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
  spec: answerSpec('factory commands', COMMANDS_USAGE, ['factory'], [], { factory: FACTORY_NAMED }),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** What `factory permissions` takes. */
const PERMISSIONS_USAGE = '<factory> [--json]';

/** `nemia factory permissions <factory>`: the permission rules of the factory's settings files, and what each of its steps can reach. */
export const FACTORY_PERMISSIONS_WORDS = {
  name: 'factory permissions',
  served: [{ endpoint: 'factories.permissions' }],
  usage: PERMISSIONS_USAGE,
  help: [
    "the permission rules of a factory's settings files, each with where it comes from",
    'and which sessions read it, and what each step of its workflows can reach, as YAML;',
    '--json: as JSON',
  ],
  spec: answerSpec('factory permissions', PERMISSIONS_USAGE, ['factory'], [], { factory: FACTORY_NAMED }),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** What `factory settings` takes. */
const SETTINGS_USAGE = '<factory> [--json]';

/** `nemia factory settings <factory>`: the settings the factory declares, their values, and who reads each. */
export const FACTORY_SETTINGS_WORDS = {
  name: 'factory settings',
  served: [{ endpoint: 'factories.get', tool: false }],
  port: { through: 'get' },
  usage: SETTINGS_USAGE,
  help: ['the settings a factory declares, each with its value, its default and what reads it,', 'as YAML;', '--json: as JSON'],
  spec: answerSpec('factory settings', SETTINGS_USAGE, ['factory'], [], { factory: FACTORY_NAMED }),
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** What `factory search` takes. */
const SEARCH_USAGE = '<factory> <pattern> [--fixed] [--ignore-case] [--kind <kind>] [--limit <n>] [--continue <token>]';

/** A text flag of `nemia factory search`, given once, under the key it names. */
const searchFlag = (flag: string, key: string, takes: string) =>
  ({
    flag,
    kind: 'text',
    key,
    takes: `${flag} takes ${takes}`,
    twice: `${CLI} factory search takes ${flag} once.`,
  }) as const satisfies Flag;

/** `nemia factory search`: the lines of a factory's own workflows, agents and skills that match. */
export const FACTORY_SEARCH_WORDS = {
  name: 'factory search',
  served: [{ endpoint: 'factories.search' }],
  usage: SEARCH_USAGE,
  help: [
    "the lines of a factory's own workflows, agents and skills that match <pattern>,",
    'each by its object, its step or file and its line, as an edit of nemia propose',
    "names them; the pattern is JavaScript's regular expression, or with --fixed the",
    'text itself; --ignore-case: any case; --kind Workflow|Agent|Skill: that kind alone',
  ],
  spec: {
    positionals: [
      { key: 'factory', takes: 'required', kind: 'name', port: FACTORY_NAMED },
      { key: 'pattern', takes: 'required', kind: 'text' },
    ],
    flags: [
      { flag: '--fixed', kind: 'switch', key: 'fixed' },
      { flag: '--ignore-case', kind: 'switch', key: 'ignoreCase' },
      searchFlag('--kind', 'kind', 'Workflow, Agent or Skill'),
      searchFlag('--limit', 'limit', 'the most lines to print, a whole number from 1'),
      searchFlag('--continue', 'continue', 'the token the page before ended with'),
    ],
    unknown: (arg) => `${CLI} factory search takes ${SEARCH_USAGE}: not ${arg}.`,
  },
  writes: false,
  class: 'read',
} as const satisfies CommandWords;

/** The group's words, in the order the help lists them. */
export const FACTORY_WORDS = [
  FACTORY_ADD_WORDS,
  FACTORY_ADOPT_WORDS,
  FACTORY_UPGRADE_WORDS,
  FACTORY_RESOLVE_WORDS,
  FACTORY_SERVER_SIGN_IN_WORDS,
  FACTORY_SECRET_SET_WORDS,
  FACTORY_SECRET_UNSET_WORDS,
  FACTORY_WORDS_WORDS,
  FACTORY_COMMANDS_WORDS,
  FACTORY_PERMISSIONS_WORDS,
  FACTORY_SETTINGS_WORDS,
  FACTORY_SEARCH_WORDS,
  FACTORY_TRUST_WORDS,
  FACTORY_MOVE_WORDS,
  FACTORY_HOME_WORDS,
] as const satisfies readonly CommandWords[];
