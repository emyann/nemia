/**
 * The words of the general verbs on one object of a kind (`delete`, `label`, `copy`) and of the client's own verbs on proposals, a run's
 * decision and discovery (`propose`, `decide`, `explain`): each its usage, help, spec and `manual`, which the client parses, refuses and
 * helps by, with what each word is on the MCP port. `get`'s are `commands-general-get.ts`'s, `apply`'s `commands-apply.ts`'s. Pure.
 */
import type { Args, CommandWords, Spec } from './command.ts';
import { DRY_RUN } from './commands-flags.ts';
import { generalUnknown, namespaceFlags, objectRefusal, objectTyped, oneObjectRefusal, RESOURCE_WORD } from './commands-general-flags.ts';
import { PRODUCT_FATES } from './words-deletion.ts';

/** Why a verb on one object asks no `allNamespaces` at a shell. */
const ALL_NAMESPACES_OWN = 'the shell asks outside a namespace first where -n is left out, as the port does';

/** `nemia delete --help`. */
const DELETE_MANUAL = `nemia delete <resource>/<name> [<name>...] [-n <namespace>] [--products keep|delete] [--cancel-runs] [--delete-branches [--force-unmerged]]

Remove objects of a resource the api serves, by their names: a card dropped without starting it, a subscription taken away, a factory's
volume, schedule, trigger, hire or MCP server taken back, a library agent, skill or workflow removed, a factory removed with its
runs, instruction and rules, a run forgotten whole. \`nemia explain <resource>\` says what a resource takes.

  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name
  --products keep|delete       runs and factories: what becomes of the files the steps produced. Where it is left out, a run's go with
                               it and a factory's are kept; kept files stay listed: nemia get products --field-selector
                               status.owner=removed
  --cancel-runs                factories only: cancel its runs that are not finished first; without it, one refuses the delete
  --delete-branches            runs only: delete the run's branches merged into its base too
  --force-unmerged             runs only, beside --delete-branches: delete the unmerged ones too, with their work`;

/**
 * `nemia delete`'s spec: the resource and the objects' names, `-n`, what becomes of the files produced, a factory's `--cancel-runs`, and a
 * run's branch switches.
 */
const DELETE_SPEC: Spec = {
  positionals: [RESOURCE_WORD, { key: 'names', takes: 'many', kind: 'name', port: { keys: ['name'] } }],
  flags: [
    ...namespaceFlags('delete'),
    { flag: '--products', kind: 'text', key: 'products', takes: 'keep or delete' },
    { flag: '--cancel-runs', kind: 'switch', key: 'cancelRuns' },
    { flag: '--delete-branches', kind: 'switch', key: 'deleteBranches' },
    { flag: '--force-unmerged', kind: 'switch', key: 'forceUnmerged' },
  ],
  ...generalUnknown('delete'),
};

/** The refusal of a `nemia delete` whose `--products` says neither word. */
const productsRefusal = ({ products }: Args) =>
  products === undefined || PRODUCT_FATES.some((fate) => fate === products)
    ? null
    : 'nemia delete --products takes keep or delete: `nemia delete runs/<id> --products keep` keeps the files its steps produced';

/** `nemia delete`: objects of a resource the api serves removed, each by its name. */
export const DELETE_WORDS = {
  name: 'delete',
  usage: '<resource>[/<name>] [<name>] [-n <namespace>]',
  help: [
    'remove one object of a resource the api serves, by its name; a run is',
    "forgotten whole, with every step's tries (nemia delete --help)",
  ],
  manual: DELETE_MANUAL,
  spec: DELETE_SPEC,
  check: (args) => objectRefusal('delete', DELETE_SPEC, args) ?? productsRefusal(args),
  writes: true,
  class: 'ask',
  general: 'delete',
  port: { own: { allNamespaces: ALL_NAMESPACES_OWN } },
} as const satisfies CommandWords;

/** `nemia label --help`. */
const LABEL_MANUAL = `nemia label <resource>/<name> <key=value|key->... [--overwrite] [-n <namespace>]

Edit the labels of a run or a card: key=value sets a key, key- removes it; changing a value takes --overwrite. \`nemia get -l\` selects by
them, and the run a card starts is created with them.

      --overwrite              change a value the label already has
  -n, --namespace <namespace>  the namespace (a factory) the object is in; where none is typed, the one it is read in by its name`;

/** `nemia label`'s spec: the resource, then the object's name and its edits, `-n` and `--overwrite`. */
const LABEL_SPEC: Spec = {
  positionals: [RESOURCE_WORD, { key: 'labels', takes: 'many', kind: 'text', port: { keys: ['labels', 'name'] } }],
  flags: [...namespaceFlags('label'), { flag: '--overwrite', kind: 'switch', key: 'overwrite' }],
  ...generalUnknown('label'),
};

/** The refusal of a `nemia label` that names an object and says no edit. */
const NO_EDITS =
  'nemia label takes the edits to make after the object: key=value to set a key, key- to remove one, `nemia label runs/<name> team=core`';

/** `nemia label`: a run's or a card's labels edited, as `kubectl label` spells it. */
export const LABEL_WORDS = {
  name: 'label',
  usage: '<resource>[/<name>] [<name>] <key=value|key->... [--overwrite] [-n <namespace>]',
  help: ["edit a run's or a card's labels: key=value sets a key, key- removes it (nemia label --help)"],
  manual: LABEL_MANUAL,
  spec: LABEL_SPEC,
  check: (args) => objectRefusal('label', LABEL_SPEC, args) ?? (objectTyped(args)?.rest.length ? null : NO_EDITS),
  writes: true,
  class: 'act',
  general: 'label',
  port: { own: { allNamespaces: ALL_NAMESPACES_OWN } },
} as const satisfies CommandWords;

/** `nemia copy --help`. */
const COPY_MANUAL = `nemia copy <resource>/<name> [--file <path> [--keep <file>...]]

Copy an item into your library, by the name it takes there: \`nemia copy skills/<name>\` copies a builtin skill, recording its digest so a
later change is flagged; \`nemia copy agents/<name> --file <path>\` copies an agent from a file on the daemon's machine (\`nemia agents sources\`
lists them), keeping each \`--keep <file>\` as it is. \`nemia explain <resource>\` says what a resource takes.

  -n, --namespace <namespace>  taken as every verb on one object takes it; a copy lands in your library, which is in no namespace`;

/** The command line that copies an agent from a file, which `--file`'s and `--keep`'s refusals end on. */
const COPY_FORM = 'nemia copy agents/<name> --file <path> [--keep <file>...]';

/** `nemia copy`'s spec: the resource and the item's name, and the file an agent is copied from with each file kept. */
const COPY_SPEC: Spec = {
  positionals: [RESOURCE_WORD, { key: 'name', takes: 'optional', kind: 'name' }],
  flags: [
    ...namespaceFlags('copy'),
    {
      flag: '--file',
      kind: 'text',
      key: 'file',
      takes: `nemia copy: --file takes the file to copy the agent from: ${COPY_FORM}`,
      twice: 'nemia copy takes --file once: an agent is copied from one file.',
    },
    { flag: '--keep', kind: 'text', key: 'keep', many: true, takes: `nemia copy: --keep takes a file to keep as it is: ${COPY_FORM}` },
  ],
  ...generalUnknown('copy'),
};

/** `nemia copy`: an item copied into the person's library, by the name it takes there. */
export const COPY_WORDS = {
  name: 'copy',
  usage: '<resource>[/<name>] [<name>]',
  help: ["copy a builtin item into the person's library, by its name (nemia copy --help)"],
  manual: COPY_MANUAL,
  spec: COPY_SPEC,
  check: (args) => oneObjectRefusal('copy', COPY_SPEC, args),
  writes: true,
  class: 'act',
  general: 'copy',
  port: { own: { allNamespaces: ALL_NAMESPACES_OWN } },
} as const satisfies CommandWords;

/** `nemia propose --help`. */
const PROPOSE_MANUAL = `nemia propose -f <file|-> --title <line> [-n <factory>] [--at approval|run-end] [--body <text>] [--dry-run]
nemia propose --objects '<json>' --title <line> [-n <factory>] [--at approval|run-end] [--body <text>] [--dry-run]
nemia propose --undo <proposal> [-n <factory>] [--title <line>] [--body <text>]

Propose a change of a factory's definitions — workflows, agents, skills, hires, MCP servers, the factory — for the person (or an agent
whose roles let it) to approve. The file is read as nemia apply -f reads it; each object is sent at the resourceVersion served
now where the file says none, and made where none is served. To change a few lines of a workflow, an agent or a skill, an object may
carry edits in place of its spec: each names a step or a file (neither: the definition's page), the old text, which must stand there
once, and the new; nemia factory search finds the lines. With --undo, propose the objects back as they stood before the proposal
named applied, and the removal of each it made. Prints the proposal's name, its phase, whether it widens access, and the line that approves it.

  -f, --filename <file|->      the file to read, - for stdin
  -n, --namespace <factory>    the factory proposed in; else the one the file names; default where neither does
      --at <when>              approval (the default): applied once approved; run-end: once the proposing run has succeeded
      --title <line>           what the proposal changes, in one line of 120 characters at most (needed, but with --undo)
      --body <text>            why, in your words, as Markdown, shown beside the change
      --objects '<json>'       the objects themselves, as JSON or YAML on one line, for a session that writes no file
      --undo <proposal>        propose undoing a proposal that applied
      --dry-run                check the proposal as filing it would, and file nothing; not with --undo

    kind: Workflow
    metadata: { name: build }
    edits:
      - { step: review, old: 'skills: look', new: 'skills: look, shadcn' }`;

/** A value flag of `nemia propose`, once: its value is the word after it, whatever it starts with. */
const proposeFlag = (flag: string, key: string) => ({
  flag,
  kind: 'text' as const,
  key,
  takes: `nemia propose: ${flag} takes a value after it; see \`nemia propose --help\``,
  twice: `nemia propose takes ${flag} once; see \`nemia propose --help\``,
});

/** The two tools of `nemia propose`, both of which take what the proposal says. */
const PROPOSE_TOOLS = ['propose', 'propose_undo'] as const;

/** `nemia propose`'s spec: the file, the objects themselves or the proposal to undo, and what the proposal says. */
const PROPOSE_SPEC: Spec = {
  positionals: [],
  flags: [
    { ...proposeFlag('-f', 'file'), port: { keys: ['objects'] } },
    { ...proposeFlag('--filename', 'file'), port: { keys: ['objects'] } },
    { ...proposeFlag('-n', 'namespace'), port: { keys: ['namespace'], on: PROPOSE_TOOLS } },
    { ...proposeFlag('--namespace', 'namespace'), port: { keys: ['namespace'], on: PROPOSE_TOOLS } },
    proposeFlag('--at', 'applyAt'),
    { ...proposeFlag('--title', 'title'), port: { keys: ['title'], on: PROPOSE_TOOLS } },
    { ...proposeFlag('--body', 'body'), port: { keys: ['body'], on: PROPOSE_TOOLS } },
    proposeFlag('--objects', 'objects'),
    { ...proposeFlag('--undo', 'undo'), port: { tool: 'propose_undo', keys: ['name'] } },
    DRY_RUN,
  ],
  unknown: (arg) => `nemia propose: ${arg} is no option of propose; see \`nemia propose --help\``,
};

/** `nemia propose`: a change of a factory's definitions asked for a person to approve, or the undo of one that applied. */
export const PROPOSE_WORDS = {
  name: 'propose',
  usage: '-f <file> -n <factory> --title <line> [--body <text>] [--dry-run] [--undo <name>]',
  help: ['propose the objects a file holds to a factory, for a person to approve (nemia propose --help)'],
  manual: PROPOSE_MANUAL,
  spec: PROPOSE_SPEC,
  check: ({ undo, dryRun }) =>
    undo !== undefined && dryRun !== undefined
      ? 'nemia propose: an undo takes no --dry-run: drop it, `nemia propose --undo <proposal>`; it waits to be approved before it changes anything'
      : null,
  writes: true,
  class: 'act',
  served: [{ endpoint: 'proposals.create' }, { endpoint: 'proposals.undo', as: 'propose_undo' }],
} as const satisfies CommandWords;

/** `nemia decide --help`. */
const DECIDE_MANUAL = `nemia decide <runId> [--sensitive <globs>]

What the run produced, and the choice it leaves you, as the api reads it (GET /api/runs/<runId>/decision):
what it waits on, or the branches it touched, the lesson, the check-affecting diffs in full, what each
step consumed, the skills its sessions loaded and the skills the brief names that none did, where each branch stands against the base, the collisions with other runs, the
questions each step waiting on you asks, numbered as --answer <n>=<letter> names them, and the
commands left to you, numbered. At a terminal it asks which to run: a nemia command runs as you would
type it, its placeholders asked first; a git command is printed and never run.

--sensitive <globs>: the files whose diffs are shown in full, comma-separated globs, in place of those its factory names.

A step's closeout is \`nemia step <runId> <step>\`; its steps and waits, \`nemia get runs <runId>\`.`;

/** The refusal of `--sensitive` with no glob. */
const SENSITIVE_TAKES = 'nemia decide --sensitive takes its globs, comma-separated: nemia decide <runId> --sensitive "src/**,*.json"';

/** The refusal of `nemia decide` given no run, or a word past it. */
const DECIDE_TAKES = 'nemia decide takes the run alone, and --sensitive <globs>: nemia decide <runId> (nemia decide --help)';

/** Whether `--sensitive` was given and names no glob: only commas and blanks, or a word that starts as a flag. */
const globless = ({ sensitive }: Args) =>
  typeof sensitive === 'string' && (sensitive.startsWith('-') || sensitive.split(',').every((glob) => glob.trim() === ''));

/** `nemia decide`: what a run produced, and the choice it leaves the person. */
export const DECIDE_WORDS = {
  name: 'decide',
  usage: '<runId> [--sensitive <globs>]',
  help: ['what the run produced, and the choice it leaves you (nemia decide --help)'],
  manual: DECIDE_MANUAL,
  spec: {
    positionals: [{ key: 'runId', takes: 'required', kind: 'name' }],
    flags: [
      {
        flag: '--sensitive',
        kind: 'text',
        key: 'sensitive',
        takes: SENSITIVE_TAKES,
        twice: 'nemia decide takes --sensitive once: give every glob in it, comma-separated',
      },
    ],
    unknown: () => DECIDE_TAKES,
    missing: DECIDE_TAKES,
  },
  check: (args) => (globless(args) ? SENSITIVE_TAKES : null),
  writes: false,
  class: 'read',
  served: [{ endpoint: 'runs.decision', query: { diffs: '' } }],
  port: { own: { diffs: 'the shell prints every diff whole' } },
} as const satisfies CommandWords;

/** `nemia explain --help`. */
const EXPLAIN_MANUAL = `nemia explain <resource>[.<field>]...

Say what a resource the api serves is: its kind, version, scope and verbs, and its fields, each with its type and what it means; or
one field and the fields under it (nemia explain card.spec.from). The resources are those discovery lists (GET /api).`;

/** The refusal of `nemia explain` given no resource, or a word past it. */
const EXPLAIN_TAKES = 'nemia explain: name one resource, and a field of it where you ask one: `nemia explain <resource>[.<field>]...`';

/** `nemia explain`: what a resource the api serves is, and each of its fields. */
export const EXPLAIN_WORDS = {
  name: 'explain',
  usage: '<resource>[.<field>]...',
  help: ['what a resource the api serves is, and each of its fields (nemia explain --help)'],
  manual: EXPLAIN_MANUAL,
  spec: {
    positionals: [{ key: 'resource', takes: 'required', kind: 'name' }],
    flags: [],
    unknown: () => EXPLAIN_TAKES,
    missing: EXPLAIN_TAKES,
  },
  writes: false,
  class: 'read',
  served: [{ endpoint: 'discovery.resources' }],
} as const satisfies CommandWords;
