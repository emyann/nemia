/**
 * The words of the verbs that put a template onto a factory, in the order `nemia`'s help lists them: take a hand-made one over by a
 * template (`adopt`), upgrade one, and resolve an upgrade's conflict (`resolve`); a factory is made from a template by `nemia factory
 * add --template`. `upgrade` and `adopt` preview themselves under `--dry-run`. A template travels to the api by a builtin's name or
 * packed, and a choice's file by its text. Pure.
 */
import { type CommandWords, type Flag, type Spec } from './command.ts';
import { DRY_RUN, leftOut } from './commands-flags.ts';

/** `--volume <path|url>:ro|:rw`, on `nemia factory add`, once per volume the factory is filed with: none or several. */
export const VOLUMES = {
  flag: '--volume',
  kind: 'text',
  key: 'volumes',
  many: true,
  takes:
    "--volume takes a folder's whole path or a git URL, marked :ro (read only) or :rw (worked on): --volume <path|url>:ro|:rw, once per volume",
} as const satisfies Flag;

/**
 * Whether `arg` is the retired `--repo` of `nemia factory add`, and, where it is, its refusal: a factory's repositories are its writable
 * volumes.
 * @param arg The argument as typed.
 */
export const retiredRepo = (arg: string) =>
  arg === '--repo' || arg.startsWith('--repo=')
    ? `nemia factory add does not take --repo: a repository a factory works on is a writable volume. Give it with --volume <path|url>:rw, or after with nemia apply -f volume.yaml -n <factory> (spec.path the repository, spec.readOnly false). Nothing was filed.`
    : undefined;

/** Why the command line takes a verb of a template by its arguments: the api serves it, a template traveling by its name or packed. */
const servedAs = (endpoints: string) =>
  ({
    side: 'cli',
    why: `the api serves it as the Factory's ${endpoints} of \`objects\`' Api, calling this handler: a template travels there packed, or by a builtin template's name`,
  }) satisfies { readonly side: 'cli'; readonly why: string };

/** `--set <key>=<value>`, once per setting of the template. */
export const SET: Flag = {
  flag: '--set',
  kind: 'text',
  key: 'sets',
  many: true,
  takes: '--set takes a setting of the template and its value: --set <key>=<value>',
};

/** `nemia factory adopt --help`: the takeover's manual. */
const ADOPT_HELP = `nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --dry-run
nemia factory adopt <name> --template <name|folder|archive> [--set <key>=<value> ...] --plan <digest>

nemia factory adopt takes a factory you made by hand over by a template, in place. With --dry-run it
previews the takeover and writes nothing: it prints the plan and the digest --plan takes. Then
nemia factory adopt <name> --template <name|folder|archive> [--set ...] --plan <digest> carries the
digest the preview printed, and a plan that changed since — the factory's file, the template, its version,
its settings or its render — is refused. It writes the render into factories/<name>/applied/
and tree/, then names the template in the factory's file: the tree's workflows, hires and
revisions policy are read from then on, the file's own left in it, unread. Its name,
repositories, schedules, instruction, cards, runs and stats stay, and so does each setting it holds
that the template or a workflow it will offer declares, --set winning: the preview names those it
drops. A run in flight keeps the workflow frozen on its record. The store's RULES.md is no longer read: the preview prints the
nemia factory words --rules line that writes it into the tree. Refused: a factory made from a template
already (upgrade it), a card filed and not started or a schedule naming a workflow the
template does not offer, and a base or tree already there that is not the render. The preview lists what the
template installs; one with a role that sets the factory's Secrets is taken over only by a person.
`;

/** `nemia factory adopt`'s spec: the factory, `--template`, a `--set` per setting, `--plan` and `--dry-run`. */
const ADOPT_SPEC: Spec = {
  positionals: [{ key: 'factory', takes: 'required', kind: 'name' }],
  flags: [
    {
      flag: '--template',
      kind: 'text',
      key: 'template',
      takes:
        "--template takes a builtin template's name, the template's folder, the one that holds its nemia.yaml, or an archive nemia template pack wrote",
      twice: 'take --template once: a factory is taken over by one template.',
    },
    SET,
    {
      flag: '--plan',
      kind: 'text',
      key: 'plan',
      takes: '--plan takes the digest nemia factory adopt --dry-run printed for the takeover: --plan sha256:<hex>',
      twice: 'take --plan once: a takeover carries the one plan it was previewed by.',
    },
    DRY_RUN,
  ],
  unknown: (arg) =>
    arg.startsWith('-')
      ? `nemia factory adopt does not take ${arg}. It takes the factory, --template <name|folder|archive>, --set <key>=<value> once per setting, --plan <digest> and --dry-run.`
      : `nemia factory adopt takes one factory over, and ${arg} is a second: nemia factory adopt <name> --template <name|folder|archive> --plan <digest>.`,
  missing:
    'nemia factory adopt takes the factory to take over: nemia factory adopt <name> --template <name|folder|archive> --dry-run previews it, then nemia factory adopt <name> --template <name|folder|archive> --plan <digest>.',
};

/**
 * `nemia factory adopt`: a hand-made factory taken over in place by the template whose takeover `--dry-run` previewed; with it, the
 * preview.
 */
export const FACTORY_ADOPT_WORDS = {
  name: 'factory adopt',
  served: [{ endpoint: 'factories.adopt' }],
  usage: '<name> --template <name|folder|archive> [--set <key>=<value> ...] (--dry-run | --plan <digest>)',
  help: [
    'take a hand-made factory over by a template, in place: its name, cards,',
    'runs and stats stay; --dry-run previews it, prints the plan and its',
    'digest, and writes nothing',
  ],
  spec: ADOPT_SPEC,
  manual: ADOPT_HELP,
  check: (args) => leftOut(ADOPT_SPEC, args),
  writes: true,
  class: { bare: 'ask', readsUnder: '--dry-run' },
  asksAlways: true,
  only: servedAs('`adopt`'),
} as const satisfies CommandWords;

/** Why the command line takes an upgrade and a choice by their arguments, a choice's file sent by its text. */
const UPGRADE_HERE = {
  side: 'cli',
  why: "the api serves it as the Factory's upgrade or resolve of `objects`' Api, calling this handler: a template travels there packed, or by a builtin template's name, and a file by its text",
} as const;

/** `--to`, the version an upgrade is to. */
const TO: Flag = {
  flag: '--to',
  kind: 'text',
  key: 'to',
  takes: '--to takes the version to upgrade to, three numbers: --to <x.y.z>',
  twice: 'take --to once: a factory is upgraded to one version.',
};

/** `--template`, where the template is at another place than the one the factory names. */
const FROM_TEMPLATE: Flag = {
  flag: '--template',
  kind: 'text',
  key: 'template',
  takes:
    "--template takes the name of a builtin template, a template's folder, the one that holds its nemia.yaml, an archive nemia template pack wrote, or a template a catalog lists, <name>@<catalog>",
  twice: 'take --template once: a factory is made from one template.',
};

/** `--add-on`, once per add-on to attach or to move to the version read. */
const ADD_ON: Flag = {
  flag: '--add-on',
  kind: 'text',
  key: 'addOns',
  many: true,
  takes:
    "--add-on takes the name of a builtin add-on, <name>@<catalog> for one a catalog lists, an add-on's folder, the one that holds its nemia.yaml, or an archive of one",
};

/** `--block`, once per workflow, agent or skill a catalog lists, taken alone, to attach or to move to the commit the catalog read. */
const BLOCK: Flag = {
  flag: '--block',
  kind: 'text',
  key: 'blocks',
  many: true,
  port: { keys: ['addOns'] },
  takes:
    '--block takes a block a catalog lists, by its kind, its name and the catalog: --block agent/writer@alice, and workflow/ or skill/ alike',
};

/** `--detach`, once per add-on to take off. */
const DETACH: Flag = {
  flag: '--detach',
  kind: 'text',
  key: 'detach',
  many: true,
  takes: '--detach takes the name of an add-on the factory has, or of a block it took alone, as agent-writer: --detach <name>',
};

/** `--rename`, once per workflow block to give another name in the factory: `<block>=<name>`. */
const RENAME: Flag = {
  flag: '--rename',
  kind: 'text',
  key: 'renames',
  many: true,
  takes: '--rename takes a workflow block and the name it takes in the factory: --rename workflow/notes@alice=weekly',
};

/** `--accept`, once per suggested start to take up with the workflow. */
const ACCEPT: Flag = {
  flag: '--accept',
  kind: 'text',
  key: 'accept',
  many: true,
  takes: '--accept takes the name nemia factory upgrade --dry-run gives a suggested start: --accept <name>',
};

/** `--decline`, once per suggested start to leave out, or to take back after it was accepted. */
const DECLINE: Flag = {
  flag: '--decline',
  kind: 'text',
  key: 'decline',
  many: true,
  takes: '--decline takes the name of a suggested start: --decline <name>',
};

/**
 * `nemia factory upgrade`'s spec: the factory, `--to`, `--template`, an `--add-on` or a `--detach` per add-on, a `--block` per block, a
 * `--set` per setting,
 * `--plan`, `--downgrade` and `--dry-run`.
 */
const UPGRADE_SPEC: Spec = {
  positionals: [{ key: 'factory', takes: 'required', kind: 'name' }],
  flags: [
    TO,
    FROM_TEMPLATE,
    ADD_ON,
    BLOCK,
    RENAME,
    ACCEPT,
    DECLINE,
    DETACH,
    SET,
    {
      flag: '--plan',
      kind: 'text',
      key: 'plan',
      takes: '--plan takes the digest nemia factory upgrade --dry-run printed for this upgrade: --plan sha256:<hex>',
      twice: 'take --plan once: an upgrade files one plan.',
    },
    { flag: '--downgrade', kind: 'switch', key: 'downgrade' },
    DRY_RUN,
  ],
  unknown: (arg) =>
    arg.startsWith('-')
      ? `nemia factory upgrade does not take ${arg}. It takes the factory, --to <x.y.z>, --template <name|folder|archive|name@catalog>, --add-on <name|folder|archive> and --detach <name> once per add-on, --block <kind>/<name>@<catalog> and --rename <block>=<name> once per block, --accept <name> and --decline <name> once per suggested start, --set <key>=<value> once per setting, --plan <digest>, --downgrade and --dry-run.`
      : `nemia factory upgrade upgrades one factory, and ${arg} is a second: nemia factory upgrade <name> --to <x.y.z>.`,
  missing:
    'nemia factory upgrade takes the factory to upgrade: nemia factory upgrade <name> --to <x.y.z> [--template <name|folder|archive|name@catalog>] [--dry-run], or --set <key>=<value> in place of --to to change a setting alone.',
};

/**
 * `nemia factory upgrade`: the version wanted written into the factory's file, the daemon merging it; with `--dry-run`, the merge
 * previewed.
 */
export const FACTORY_UPGRADE_WORDS = {
  name: 'factory upgrade',
  served: [{ endpoint: 'factories.upgrade' }],
  usage:
    '<name> [--to <x.y.z>] [--template <name|folder|archive|name@catalog>] [--add-on <name|folder|archive> ...] [--block <kind>/<name>@<catalog> ...] [--rename <block>=<name> ...] [--accept <name> ...] [--decline <name> ...] [--detach <name> ...] [--set <key>=<value> ...] [--plan <digest>] [--downgrade] [--dry-run]',
  help: [
    'upgrade a templated factory: its file wants --to, and the daemon merges',
    "the template's change into its tree once each conflict is resolved;",
    'with --set and no --to, a change of its settings alone, at the',
    'version applied; --add-on attaches an add-on, or moves it to the',
    'version read, and --detach takes one off, with no --to either; each',
    'is filed with the --plan --dry-run printed for it; --rename',
    'gives a workflow block another name, --accept and --decline take up',
    'or leave out a start a workflow suggests; a factory',
    'made from no template takes add-ons the same way; --dry-run',
    'previews the merge, each conflict with its sides, and writes nothing',
  ],
  spec: UPGRADE_SPEC,
  check: (args) => leftOut(UPGRADE_SPEC, args),
  writes: true,
  ticks: true,
  class: { bare: 'ask', readsUnder: '--dry-run' },
  asksAlways: true,
  only: UPGRADE_HERE,
} as const satisfies CommandWords;

/** `nemia factory resolve`'s spec: the factory, the conflict's address, and one of `--ours`, `--theirs`, `--both` and `--file`. */
const RESOLVE_SPEC: Spec = {
  positionals: [
    { key: 'factory', takes: 'required', kind: 'name' },
    { key: 'conflict', takes: 'required', kind: 'name' },
  ],
  flags: [
    { flag: '--ours', kind: 'switch', key: 'ours', way: true },
    { flag: '--theirs', kind: 'switch', key: 'theirs', way: true },
    { flag: '--both', kind: 'switch', key: 'both', way: true },
    {
      flag: '--file',
      kind: 'text',
      key: 'file',
      way: true,
      port: { keys: ['text'] },
      takes: '--file takes the file that holds what the conflict becomes: nemia factory resolve <name> <conflict> --file <path>',
    },
  ],
  unknown: (arg) =>
    `nemia factory resolve does not take ${arg}. It takes the factory, the conflict as nemia factory upgrade --dry-run names it, and one of --ours, --theirs, --both and --file <path>.`,
  oneWay:
    'nemia factory resolve takes one choice: --ours keeps your tree, --theirs takes the template, --both takes both where the preview offers it, --file <path> gives the text.',
  missing:
    'nemia factory resolve takes the factory and the conflict, as nemia factory upgrade --dry-run names it: nemia factory resolve <name> <conflict> --ours|--theirs|--both|--file <path>.',
};

/** `nemia factory resolve`: the person's choice for one conflict of an upgrade; an owner proposed once each of its conflicts has one. */
export const FACTORY_RESOLVE_WORDS = {
  name: 'factory resolve',
  served: [{ endpoint: 'factories.resolve' }],
  usage: '<name> <conflict> --ours|--theirs|--both|--file <path>',
  help: [
    "choose for one conflict of a templated factory's upgrade or switch: your",
    'tree, the template (none: drop the file), both where the preview offers',
    'it (the rewording inside the side that kept it), or the text of a file; once',
    'each conflict of a workflow, an agent, a skill, a hire or the rules and',
    'instruction has one, that object is proposed as they compose it, to',
    'approve (nemia proposals approve <p> -n <name>); a carried file stays',
    'a choice; the daemon merges once each has one and each proposal applied',
  ],
  spec: RESOLVE_SPEC,
  check: (args) =>
    leftOut(RESOLVE_SPEC, args) ??
    (args.ours === true || args.theirs === true || args.both === true || args.file !== undefined ? null : (RESOLVE_SPEC.oneWay ?? null)),
  writes: true,
  ticks: true,
  class: 'ask',
  asksAlways: true,
  only: UPGRADE_HERE,
} as const satisfies CommandWords;
