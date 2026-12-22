/**
 * The words of the agents' verbs the client holds but the general `apply` (`commands-writers.ts`): one agent's
 * card (the agents are listed by `nemia get agents`), where agent
 * files are and one copied into the person's library, a person's custom instructions for one, and one of the library's removed and tried.
 * Listed by `commands-definitions.ts`. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag, type Positional, type Spec, type WordPort } from './command.ts';
import { leftOut } from './commands-flags.ts';
import { writerSpec } from './commands-writers.ts';

/** The text `args` holds under `key`, or undefined where none was given. */
const textIn = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/** The refusal of a value left out of each of `nemia agents card`'s two flags, saying what it takes. */
const AGENTS_TAKES = {
  '--repo': '--repo takes the repository whose workflows/agents to read: nemia agents card <name> --repo <r>',
  '--from': '--from takes which place the agent is in: nemia agents card <name> --from repo|user|builtin',
} as const;

/** `--repo <r>` once, and `--from repo|user|builtin` once. */
const AGENTS_FLAGS = (['--repo', '--from'] as const).map(
  (flag) =>
    ({
      flag,
      kind: 'text',
      key: flag.slice(2),
      takes: AGENTS_TAKES[flag],
      twice: `${CLI} agents card takes ${flag} once: an agent is read from one ${flag === '--repo' ? 'repository' : 'place'}.`,
      ...(flag === '--from' ? { port: { keys: ['origin'] as const } } : {}),
    }) satisfies Flag,
);

/** `nemia agents card`'s spec: its flags, and an argument it does not take in its own words. */
const agentsSpec = (positionals: readonly Positional[]) =>
  ({
    positionals,
    flags: AGENTS_FLAGS,
    unknown: (arg) =>
      arg.startsWith('-')
        ? `${CLI} agents does not take ${arg}. It takes the name of a card, --repo <r> and --from repo|user|builtin: nemia agents card <name>; the agents are listed by nemia get agents.`
        : `${CLI} agents takes no argument but card <name>, custom <name>, sources, copy <file>, or write, remove and try on the library's (user): nemia agents card ${arg}, or nemia agents custom ${arg}; the agents are listed by nemia get agents.`,
    apart: (_value, flag) => AGENTS_TAKES[flag as keyof typeof AGENTS_TAKES],
  }) satisfies Spec;

/** Refused of `nemia agents card`'s flags: a value empty or starting `--`, which reads as the value left out, and a place but repo or
 * user. */
function agentsRefusal(args: Args) {
  for (const flag of ['--repo', '--from'] as const) {
    const value = textIn(args, flag.slice(2));
    if (value !== undefined && (!value || value.startsWith('--'))) return AGENTS_TAKES[flag];
  }
  const from = textIn(args, 'from');
  if (from === undefined || from === 'repo' || from === 'user' || from === 'builtin') return null;
  return `${CLI} agents card --from takes repo, user or builtin, not ${from}: repo is <repo>/workflows/agents, user is the store's library, builtin is what Nemia comes with.`;
}

/** `nemia agents card`: one agent in the shape of an A2A Agent Card, from the place it is in. */
export const AGENTS_CARD_WORDS = {
  name: 'agents card',
  port: { own: { namespace: "the shell reads an agent in the default namespace alone, and a factory's own card is read on the port" } },
  served: [{ endpoint: 'agents.card' }],
  usage: '<name> [--repo .] [--from repo|user|builtin]',
  help: [
    'that agent in the shape of an A2A Agent Card, JSON on stdout and',
    'nothing else — every field the protocol marks REQUIRED but',
    'supportedInterfaces, which is left out because nothing here serves an',
    'agent over A2A. The card describes; it is not an address',
  ],
  spec: agentsSpec([{ key: 'name', takes: 'required', kind: 'name' }]),
  check: agentsRefusal,
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the api serves it as the Agent's `card` verb of `objects`' Api (`/api/namespaces/:namespace/agents`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** `nemia agents sources`: every agent file the store knows of, to copy into the store's library, and the folder named with `--path`. */
export const AGENTS_SOURCES_WORDS = {
  name: 'agents sources',
  served: [{ endpoint: 'agents.sources' }],
  usage: '[--path <folder>]',
  help: [
    "the agent files the store knows of, to copy into the store's library:",
    "each repository's, the library's, and those of a --path <folder>",
  ],
  spec: {
    positionals: [],
    flags: [
      {
        flag: '--path',
        kind: 'text',
        key: 'path',
        takes: '--path takes a folder of agent files: nemia agents sources --path <folder>',
        twice: `${CLI} agents sources takes --path once.`,
      },
    ],
    unknown: (arg) => `${CLI} agents sources takes no ${arg}: ${CLI} agents sources [--path <folder>]`,
  },
  writes: false,
  class: 'read',
  only: {
    side: 'cli',
    why: "the api serves it as the Agent's `sources` verb of `objects`' Api (`GET /api/agent-sources`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** The refusal of a value flag of `nemia agents custom` given twice. */
const customTwice = (flag: string) => `${CLI} agents custom takes ${flag} once: one agent's words are one file.`;

/** What the flags that write an agent's custom instructions are on the port: bare, the verb is the read. */
const CUSTOM_PUT = { tool: 'agents_custom_put', keys: ['words'] } as const satisfies WordPort;

/** `--file <path>`, or `-` for stdin: the words to write, read by the command line's runner. */
const CUSTOM_FILE = {
  flag: '--file',
  kind: 'text',
  key: 'file',
  takes: '--file takes the file whose words to write, or - to read them from stdin: nemia agents custom <name> --file <path>',
  twice: customTwice('--file'),
  port: CUSTOM_PUT,
} as const satisfies Flag;

/** `--repo <r>`: the repository whose agents a name is looked for in. */
const CUSTOM_REPO = {
  flag: '--repo',
  kind: 'text',
  key: 'repo',
  takes: '--repo takes the repository whose agents to look in: nemia agents custom <name> --repo <r>',
  twice: customTwice('--repo'),
  port: { keys: ['repo'], on: ['agents_custom', 'agents_custom_put'] },
} as const satisfies Flag;

/** `nemia agents custom`'s spec: the agent's name, then `--file`, `--clear` or `--repo`. */
const CUSTOM_SPEC: Spec = {
  positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
  flags: [CUSTOM_FILE, CUSTOM_REPO, { flag: '--clear', kind: 'switch', key: 'clear', port: CUSTOM_PUT }],
  unknown: (arg) =>
    `${CLI} agents custom takes one agent's name, then --file <path> (or --file - for stdin), --clear or --repo <r>, not ${arg}.`,
  apart: (_value, flag) => (flag === '--repo' ? CUSTOM_REPO.takes : CUSTOM_FILE.takes),
};

/** `nemia agents custom`: a person's custom instructions for one agent, read bare, written from `--file`, removed with `--clear`. */
export const AGENTS_CUSTOM_WORDS = {
  name: 'agents custom',
  served: [{ endpoint: 'agents.instructions' }, { endpoint: 'agents.putInstructions', as: 'agents_custom_put' }],
  usage: '<name> [--file <path>|-] [--clear] [--repo .]',
  help: [
    'your custom instructions for that agent: words you add to it without',
    'rewriting it, kept in <store>/custom-instructions/<name>.md and told',
    'after its instructions. Bare, prints them; --file writes them (- for',
    'stdin); --clear removes them. Words only: a frontmatter block is',
    'refused. A run keeps the words it was started with; nemia, the',
    "store's own agent, is told them in her open session",
  ],
  spec: CUSTOM_SPEC,
  check: (args) =>
    args.clear === true && args.file !== undefined
      ? `${CLI} agents custom takes --file or --clear, not both: --file writes the words, --clear removes them.`
      : leftOut(CUSTOM_SPEC, args),
  writes: true,
  class: { bare: 'read', sets: 'ask', setsBy: ['--file', '--clear'], readsBy: ['--repo'] },
  only: {
    side: 'cli',
    why: "the api serves it as the Agent's `instructions` and `putInstructions` verbs of `objects`' Api, read and written (null clears) at `/api/agents/:name/instructions`, Nemia's too, since hers is the agent `nemia`'s, each calling this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** The place an agent is named on, and its name. */
const PLACE_AND_NAME: readonly Positional[] = [
  { key: 'from', takes: 'required', kind: 'name', port: { off: 'it says `user`, the one library an agent is tried from' } },
  { key: 'name', takes: 'required', kind: 'name' },
];

/** What a try of an agent is capped at, in dollars: the orchestrator's `TRY_BUDGET`, which a try's run is started with. */
const TRY_CAP = 1;

/** `nemia agents run user <name> --brief <words>`: an agent of the person's library tried on a short brief, in a folder of its own. */
export const AGENTS_RUN_WORDS = {
  name: 'agents run',
  served: [{ endpoint: 'agents.tryLibrary' }],
  usage: 'user <name> --brief <words>',
  help: ['an agent of the user library tried on a short brief, in a folder of its own,', `capped at $${TRY_CAP}`],
  spec: writerSpec('agents run', 'user <name> --brief <words>', PLACE_AND_NAME, [
    {
      flag: '--brief',
      kind: 'text',
      key: 'brief',
      takes: '--brief takes what the agent is asked to do, a sentence is enough: nemia agents run user <name> --brief "<words>"',
      twice: `${CLI} agents run takes --brief once: a try is one brief.`,
    },
  ]),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Agent's `tryLibrary` verb of `objects`' Api (`/api/agents/:name/try`, the store's library), which calls this entry's handler: no route of its own",
  },
  ticks: true,
} as const satisfies CommandWords;
