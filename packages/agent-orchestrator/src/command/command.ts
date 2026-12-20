/**
 * A command of the orchestrator, said once as data: its name, the arguments it takes and how a command line spells them, the refusals of
 * its arguments in its own words, its help, and the side it is served on alone. Pure: the table that lists every command is
 * `commands.verb.ts`, each entry, with the handler it calls and what it prints, in its feature's folder; the CLI parses, refuses and
 * helps from a spec here, and the api calls an entry by its exported name, its body the endpoint's own Schema in objects' `Api`.
 */
import { Invalid } from '../refusal/refusal.ts';
import { FORMER_MODES } from '../retry/index.ts';
import {
  amountOf as amountOfObjects,
  COMMAND_WORDS,
  CommandRefused,
  FACTORY_COMMANDS_WORDS,
  FACTORY_PERMISSIONS_WORDS,
  FACTORY_SERVER_SIGN_IN_WORDS,
  RECORD_WORDS,
  APPLY_SPEC,
  STEP_WORDS,
  MACHINE_VERBS,
  SERVER_READ_WORDS,
  WORKFLOWS_KEYS_WORDS,
  RENAMED,
  REST_PROPOSAL_WORDS,
  STREAM_COMMANDS,
  parseArgv as parseArgvOf,
  toolsOf,
  type Args,
  type CommandWords,
  type Spec,
} from 'objects';

export { toolsOf } from 'objects';

/** A tool of the MCP port, as `objects`' `toolsOf` names it: the endpoint it calls, its name, its entry and its link's default query. */
export type LinkedTool = ReturnType<typeof toolsOf>[number];

export { CLI, commandLine, helpOf, leftOut, RENAMED, renamedIn, saidOf, type Args, type Flag, type Positional, type Spec } from 'objects';

/**
 * Each value renamed, by the command that takes it, the key that carries it and its former spelling: a retry's mode `nudge` is
 * `continue` (`FORMER_MODES`), as its flag `--nudge` is `--continue`. A body the api is sent that says a former value is read as the
 * value it became (`renamedValues`).
 */
const RENAMED_VALUES: ReadonlyMap<string, ReadonlyMap<string, Readonly<Record<string, string>>>> = new Map([
  ['retry', new Map([['mode', FORMER_MODES]])],
]);

/**
 * `body`, a request's body for `command`, each key's former value (`RENAMED_VALUES`) put to the value it became; with the hint naming what
 * to send now, or `body` as given and no hint. What is not an object is handed back as it is, for the body's schema to refuse.
 * @param command The command's name.
 * @param body The request's body, of any shape.
 */
export function renamedValues(command: string, body: unknown) {
  const keys = RENAMED_VALUES.get(command);
  if (keys === undefined || typeof body !== 'object' || body === null || Array.isArray(body)) return { body };
  const renamed = [...keys].flatMap(([key, values]) => {
    const was: unknown = Reflect.get(body, key);
    if (typeof was !== 'string' || !Object.hasOwn(values, was)) return [];
    const is = values[was];
    return is === undefined ? [] : [{ key, was, is }];
  });
  if (!renamed.length) return { body };
  const said = (value: (p: { key: string; was: string; is: string }) => string) =>
    renamed.map((p) => `"${p.key}": "${value(p)}"`).join(' and ');
  return {
    body: { ...body, ...Object.fromEntries(renamed.map((p) => [p.key, p.is])) },
    hint: `${said((p) => p.was)} ${renamed.length > 1 ? 'are' : 'is'} now ${said((p) => p.is)}: send that; the former spelling stays accepted until a later release removes it.`,
  };
}

/**
 * A command, as data: its words (`CommandWords`, `objects`' — the name, usage, help, spec, class, `check` and the rest, said there for a
 * command the client holds, `COMMAND_WORDS`), its `served` links the endpoints of `objects`' `Api` that serve it (`CommandLink`).
 */
export type CommandSpec = CommandWords;

/**
 * A command line's arguments after the command's name, read against `spec` (`objects`' `parseArgv`), its refusals `Invalid`, exit 2;
 * undefined where it is given too little to act on, for which the CLI prints its help.
 * @param spec The command's spec: its positionals and its flags.
 * @param argv The command line after the command's name.
 */
export function parseArgv(spec: Spec, argv: readonly string[]) {
  try {
    return parseArgvOf(spec, argv) satisfies Args | undefined;
  } catch (err) {
    throw asInvalid(err);
  }
}

/**
 * An amount flag's value as a number (`objects`' `amountOf`), its refusal `Invalid`, exit 2.
 * @param text The flag's value as typed, or undefined where it was given none.
 * @param takes What the flag takes, said in its refusal.
 * @param form The command's form, which ends the refusal.
 * @param flag The flag's spelling, as the refusal names it: `--budget` where none is given.
 */
export function amountOf(text: string | undefined, takes: string, form: string, flag = '--budget') {
  try {
    return amountOfObjects(text, takes, form, flag);
  } catch (err) {
    throw asInvalid(err);
  }
}

/** `objects`' refusal of what was typed, as the package's own (`Invalid`); anything else as it is. */
const asInvalid = (err: unknown) =>
  err instanceof CommandRefused
    ? new Invalid({
        message: err.message,
        details: {
          causes: [err.field === undefined ? { reason: 'FieldValueInvalid' } : { reason: 'FieldValueNotSupported', field: err.field }],
        },
      })
    : err;

/**
 * The dollars under `key`, or undefined where none were given.
 * @param args The command line's arguments, as parsed.
 * @param key The key the dollars are under.
 */
export const amountIn = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'number' ? value : undefined;
};

/**
 * The verbs outside the table the api serves, each with its usage and help as `nemia`'s help prints them, its class, and the endpoint
 * that serves it: `nemia decide`, a read, which the client prints off the run's decision (`decisionRead`), served as data
 * (`runs.decision`); `nemia get`, `apply`, `delete`, `label` and `copy`, the client's own verbs over every kind discovery lists (each a
 * general verb, `general`: its tool finds the endpoint of the kind a call names, at call time, and links none of its own), `nemia
 * propose`, which asks the api to judge and file a proposal (`proposals.create`) or asks for its undo (`proposals.undo`), `nemia
 * proposals approve` and `decline`, which ask the api to judge a waiting one (`proposals.approve`, `proposals.decline`), and `nemia
 * explain`, which reads discovery (`discovery.resources`); and the reads whose words the client holds and whose answer the api reads
 * itself, with no handler here:
 * `nemia record`, the server's and the store's own reads (`SERVER_READ_WORDS`), `nemia factory commands`, `nemia factory
 * permissions`, `nemia factory server sign-in` and `nemia workflows keys`, each with its spec, by which her verbs skill spells each key at
 * a shell. Her fence, the MCP port and the roles read them beside the table. This CLI runs none of them, and answers each with its help.
 */
export const CLI_VERBS: readonly (Pick<CommandSpec, 'name' | 'usage' | 'help' | 'class' | 'served' | 'only' | 'general' | 'asksAlways'> & {
  readonly spec?: Spec;
})[] = [
  {
    name: 'decide',
    usage: '<runId> [--sensitive <globs>]',
    help: ['what the run produced, and the choice it leaves you (nemia decide --help)'],
    class: 'read',
    served: [{ endpoint: 'runs.decision', query: { diffs: '' } }],
  },
  {
    name: 'get',
    usage: '<resource>[/<name>] [<name>] [-n <namespace> | -A] [-l <selector>]... [-o json|yaml|name|wide] [--show-labels] [-L <key>]...',
    help: [
      'the objects of a resource the api serves, or one by its name; runs prints',
      "the runs' steps, what waits on you and the daemon, cards the cards in play (nemia get --help)",
    ],
    class: 'read',
    general: 'get',
  },
  {
    name: 'apply',
    usage: '-f <file|-> [-n <namespace>] [--no-trust] [--dry-run]',
    help: [
      'write the objects a file holds whole, each as the api serves its kind;',
      '--dry-run checks the file and writes nothing (nemia apply --help)',
    ],
    class: { bare: 'ask', readsUnder: '--dry-run' },
    asksAlways: true,
    general: 'apply',
    spec: APPLY_SPEC,
  },
  {
    name: 'delete',
    usage: '<resource>[/<name>] [<name>] [-n <namespace>]',
    help: ['remove one object of a resource the api serves, by its name (nemia delete --help)'],
    class: 'ask',
    general: 'delete',
  },
  {
    name: 'label',
    usage: '<resource>[/<name>] [<name>] <key=value|key->... [--overwrite] [-n <namespace>]',
    help: ["edit a run's or a card's labels: key=value sets a key, key- removes it (nemia label --help)"],
    class: 'act',
    general: 'label',
  },
  {
    name: 'copy',
    usage: '<resource>[/<name>] [<name>]',
    help: ["copy a builtin item into the person's library, by its name (nemia copy --help)"],
    class: 'act',
    general: 'copy',
  },
  {
    name: 'propose',
    usage: '-f <file> -n <factory> --title <line> [--body <text>] [--undo <name>]',
    help: ['propose the objects a file holds to a factory, for a person to approve (nemia propose --help)'],
    class: 'act',
    served: [{ endpoint: 'proposals.create' }, { endpoint: 'proposals.undo', as: 'propose_undo' }],
  },
  ...REST_PROPOSAL_WORDS,
  {
    name: 'explain',
    usage: '<resource>[.<field>]...',
    help: ['what a resource the api serves is, and each of its fields (nemia explain --help)'],
    class: 'read',
    served: [{ endpoint: 'discovery.resources' }],
  },
  RECORD_WORDS,
  STEP_WORDS,
  ...SERVER_READ_WORDS,
  FACTORY_COMMANDS_WORDS,
  FACTORY_PERMISSIONS_WORDS,
  FACTORY_SERVER_SIGN_IN_WORDS,
  WORKFLOWS_KEYS_WORDS,
];

/** An entry of a table as `commandBreaks` reads it: whether it has a handler and an `input`, its spec, and its links. */
type Entry = Pick<CommandSpec, 'name' | 'only' | 'ticks' | 'served' | 'general'> & {
  readonly spec?: Spec;
  readonly handler?: unknown;
  readonly writes?: boolean;
  readonly input?: unknown;
};

/**
 * Where one entry breaks the rules of how it runs: an entry with no handler that is not served on the CLI alone, which the api could not
 * run; one served on the CLI alone with neither a handler nor a runner of the CLI (`runners`); and one that ticks and writes nothing,
 * whose next pass would have nothing to do.
 */
function runBreaks(c: Entry, runners: readonly string[]) {
  const breaks: string[] = [];
  if (c.ticks === true && c.writes !== true)
    breaks.push(
      `${c.name} ticks and writes nothing: a command whose work waits on the next pass files it, so give it writes: true, or take ticks out`,
    );
  const cliOnly = c.only?.side === 'cli';
  if (c.handler === undefined && !cliOnly)
    breaks.push(`${c.name} has no handler and is served on the api: give it a handler, or serve it on the CLI alone and run it there`);
  if (c.handler === undefined && cliOnly && !runners.includes(c.name))
    breaks.push(`${c.name} has no handler and no runner: give it a handler, or a runner in the CLI's RUNS`);
  return breaks;
}

/**
 * Where an entry's words for its sides break the rules: a why left empty, of the side that serves it alone or of a flag the CLI alone
 * takes.
 */
function sideBreaks(c: Entry) {
  const breaks: string[] = [];
  if (c.only !== undefined && !c.only.why.trim()) breaks.push(`${c.name} is served on the ${c.only.side} alone and says no why: say why`);
  for (const f of c.spec?.flags ?? [])
    if (f.only !== undefined && !f.only.why.trim())
      breaks.push(`${c.name}'s ${f.flag} is taken on the ${f.only.side} alone and says no why: say why`);
  return breaks;
}

/** Whether `name` is a command the client holds (`COMMAND_WORDS`) that answers once, no stream (`STREAM_COMMANDS`). */
const heldOnce = (name: string) => COMMAND_WORDS.some((w) => w.name === name) && !(STREAM_COMMANDS as readonly string[]).includes(name);

/**
 * Where an entry's links break the rules: an entry the command line does not serve alone that links no endpoint, which the api would
 * serve with no tool on the port; a command the client holds (`COMMAND_WORDS`) that links none, a stream aside (`STREAM_COMMANDS`),
 * since the MCP port has a tool for every store verb the command line has, made of its links (`toolsOf`); and a link after the first
 * that names no tool (`as`), which only the first takes from the verb.
 */
function linkBreaks(c: Entry) {
  const breaks: string[] = [];
  if (c.served !== undefined && c.general !== undefined)
    breaks.push(
      `${c.name} links endpoints and is a general verb: a general verb calls the endpoint of the kind it is given, so take served out`,
    );
  if (c.served === undefined && c.general === undefined && c.only?.side !== 'cli')
    breaks.push(
      `${c.name} links no endpoint and is not the command line's alone: give it served, the endpoint of objects' Api whose handler calls it, or only: { side: 'cli', why } where no endpoint serves it`,
    );
  else if (c.served === undefined && c.general === undefined && heldOnce(c.name))
    breaks.push(
      `${c.name} is a command the client holds and links no endpoint, so the MCP port has no tool for it: give it served, the endpoint its runner in apps/cli calls`,
    );
  for (const link of (c.served ?? []).filter((one) => one.tool !== false).slice(1))
    if (link.as === undefined)
      breaks.push(
        `${c.name}'s link to ${link.endpoint} names no tool: give it as, the tool's name on the port, as only the first link takes the verb's`,
      );
  return breaks;
}

/** Whether `name` is a verb about this machine (`objects`' `MACHINE_VERBS`, by its first word), which this CLI runs. */
const ofTheMachine = (name: string) => (MACHINE_VERBS as readonly string[]).includes(name.split(' ')[0] ?? '');

/**
 * Where an entry the command line serves is a store verb this CLI still holds: one whose words are not the client's (`COMMAND_WORDS`),
 * that is no verb about this machine (`MACHINE_VERBS`), and that `kept` does not name, each of whose names says why beside it. Every
 * store verb is parsed, worded and printed by the client and reaches the store through the api; an entry served on the api alone is none
 * of the command line's.
 */
function heldBreaks(c: Entry, kept: readonly string[]) {
  if (c.only?.side === 'api' || ofTheMachine(c.name) || kept.includes(c.name) || COMMAND_WORDS.some((w) => w.name === c.name)) return [];
  return [
    `${c.name} is a store verb this CLI still serves: move its words into objects' COMMAND_WORDS and its runner into apps/cli, which asks the api, or serve it on the api alone`,
  ];
}

/** Each tool name that two links give (`toolsOf`), of `entries`: a sentence naming the tool, the entries that give it, and the fix. */
function toolBreaks(entries: readonly Pick<CommandSpec, 'name' | 'served'>[]) {
  const first = new Map<string, string>();
  const breaks: string[] = [];
  for (const { tool, entry } of entries.flatMap(toolsOf)) {
    const before = first.get(tool);
    if (before === undefined) first.set(tool, entry);
    else breaks.push(`${tool} is the tool of ${before} and of ${entry}: give one of the links another as, so each tool calls one endpoint`);
  }
  return breaks;
}

/**
 * Where a table of commands breaks its rules, a sentence each: a name defined twice; an entry served on both sides — said to be served
 * on neither alone (`only`) — that is not typed (`input`), which the api would have no keys to call it by, so a gap between the CLI and
 * the api is never left unsaid; a name that is a former one (`RENAMED`), which no line reaches; how an entry runs (`runBreaks`); its
 * words for its sides (`sideBreaks`); its links to the api (`linkBreaks`); a runner of the CLI (`runners`) that runs no entry the CLI
 * serves; and a tool name two links give, of the table and of the CLI's own verbs the api
 * serves (`linked`, `CLI_VERBS`), which the port could not tell apart (`toolBreaks`); and, where `kept` is given, a store verb this
 * CLI still serves, which is the client's (`heldBreaks`).
 * @param table The table's entries.
 * @param runners The commands the CLI runs by a hand of its own: none where none is given.
 * @param linked The CLI's own verbs the api serves, by their names and links: none where none is given.
 * @param kept The store verbs this CLI keeps on purpose, or undefined where none is judged.
 */
export function commandBreaks(
  table: readonly Entry[],
  runners: readonly string[] = [],
  linked: readonly Pick<CommandSpec, 'name' | 'served'>[] = [],
  kept?: readonly string[],
) {
  const breaks: string[] = [];
  const seen = new Set<string>();
  for (const c of table) {
    if (seen.has(c.name)) breaks.push(`${c.name} is defined twice: a command is one entry of the table`);
    seen.add(c.name);
    if (!c.only && c.input === undefined)
      breaks.push(
        `${c.name} has no input and no only: give it its input, which the api calls it by, or say which side alone serves it, and why`,
      );
    const renamed = RENAMED.get(c.name);
    if (renamed) breaks.push(`${c.name} is a former name in RENAMED, which runs a line that says it as ${renamed.to}: name the entry anew`);
    breaks.push(...runBreaks(c, runners), ...sideBreaks(c), ...linkBreaks(c), ...(kept === undefined ? [] : heldBreaks(c, kept)));
  }
  for (const name of runners.filter((r) => !table.some((c) => c.name === r && c.only?.side !== 'api')))
    breaks.push(`${name} has a runner and no entry the CLI serves: give it its entry in the table, or take it out of RUNS`);
  breaks.push(...toolBreaks([...table, ...linked]));
  return breaks;
}
