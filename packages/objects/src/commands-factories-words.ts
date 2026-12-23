/**
 * The words of what a factory says in words, read bare and written one part at a time: its rules, told to every agent hired into it, the
 * text the store keeps for its instruction, and where its instruction is kept (`nemia factory words`). Pure.
 */
import { type Args, type CommandWords, type Flag, type Spec } from './command.ts';
import { leftOut } from './commands-flags.ts';

/** The text under `key`, or undefined where none was given. */
const textOf = (args: Args, key: string) => {
  const value = args[key];
  return typeof value === 'string' ? value : undefined;
};

/** The tool each flag that writes picks: bare, the verb is the read. */
const PUT = 'factory_words_put';

/** What each flag that says where the instruction is kept is on the port. */
const PLACE = { tool: PUT, keys: ['place'] } as const;

/** `flag`, the words of one part to write from a file the command line reads, or `-` for stdin. */
const fileFlag = (flag: '--rules' | '--instruction', key: 'rulesFile' | 'instructionFile', part: string) =>
  ({
    flag,
    kind: 'text',
    key,
    takes: `${flag} takes the file whose words to write as ${part}, or - to read them from stdin: nemia factory words <name> ${flag} <path>`,
    twice: `nemia factory words takes ${flag} once: a factory keeps one ${part}.`,
    port: { tool: PUT, keys: [flag === '--rules' ? 'rules' : 'instruction'] },
  }) satisfies Flag;

const RULES = fileFlag('--rules', 'rulesFile', 'file of rules');
const INSTRUCTION = fileFlag('--instruction', 'instructionFile', 'instruction');

/** `--path <p>`: the file in the factory's first folder its instruction is read from. */
const PATH = {
  flag: '--path',
  kind: 'text',
  key: 'path',
  port: PLACE,
  takes: "--path takes a file's path from the factory's first folder: nemia factory words <name> --path docs/NEMIA.md",
  twice: 'nemia factory words takes --path once: a factory reads one instruction.',
} satisfies Flag;

/** What `nemia factory words` takes to write, each flag for one part. */
const FLAGS = ['--rules', '--clear-rules', '--instruction', '--clear-instruction', '--path', '--store', '--clear-place'] as const;

/** `nemia factory words`'s spec: the factory's name, then at most one flag, each writing one part. */
const WORDS_SPEC: Spec = {
  positionals: [{ key: 'factory', takes: 'required', kind: 'name', port: { keys: ['name'] } }],
  flags: [
    RULES,
    { flag: '--clear-rules', kind: 'switch', key: 'clearRules', port: { tool: PUT, keys: ['rules'] } },
    INSTRUCTION,
    { flag: '--clear-instruction', kind: 'switch', key: 'clearInstruction', port: { tool: PUT, keys: ['instruction'] } },
    PATH,
    { flag: '--store', kind: 'switch', key: 'store', port: PLACE },
    { flag: '--clear-place', kind: 'switch', key: 'clearPlace', port: PLACE },
  ],
  unknown: (arg) =>
    `nemia factory words takes one factory's name, then at most one of ${FLAGS.join(', ')}, not ${arg}: nemia factory words <name> [--rules <path>|- | --clear-rules | --instruction <path>|- | --clear-instruction | --path <path> | --store | --clear-place].`,
  apart: () => `${RULES.takes} (the same for --instruction)`,
  missing:
    "nemia factory words takes the factory's name: nemia factory words <name> [--rules <path>|- | --clear-rules | --instruction <path>|- | --clear-instruction | --path <path> | --store | --clear-place].",
};

/** How many of `--path`, `--store` and `--clear-place` were given: where the instruction is kept is one part, set one way. */
const placedCount = (args: Args) =>
  [textOf(args, 'path') !== undefined, args.store === true, args.clearPlace === true].filter(Boolean).length;

/**
 * Why `nemia factory words`'s arguments are refused before anything is read, or null: more than one part named (two flags, or an api
 * body's two keys, which the api hands on as flags), and a put the api routes (`put` fixed true) that names none. A call writes one
 * part, so a refused
 * call never writes half of a combined one.
 */
function wordsCheck(args: Args) {
  const given = [
    args.rules !== undefined || args.rulesFile !== undefined,
    args.clearRules === true,
    args.instruction !== undefined || args.instructionFile !== undefined,
    args.clearInstruction === true,
    placedCount(args) > 0,
  ].filter(Boolean).length;
  if (given > 1 || placedCount(args) > 1)
    return 'nemia factory words writes one part at a time: the rules (--rules, --clear-rules), the instruction (--instruction, --clear-instruction) or where it is kept (--path, --store, --clear-place). Nothing was changed.';
  if (args.put === true && given === 0)
    return 'a factory\'s words are put one part at a time: `{ "rules": "<words>" }`, `{ "instruction": "<words>" }` or `{ "place": { "path": "<path>" } }`, and null clears a part. Nothing was changed.';
  return leftOut(WORDS_SPEC, args);
}

/** `nemia factory words`: a factory's rules and instruction — read bare, written or cleared one part at a time by a flag each. */
export const FACTORY_WORDS_WORDS = {
  name: 'factory words',
  served: [{ endpoint: 'factories.words' }, { endpoint: 'factories.putWords', as: 'factory_words_put' }],
  usage:
    '<name> [--rules <path>|- | --clear-rules | --instruction <path>|- | --clear-instruction | --path <path> | --store | --clear-place]',
  help: [
    "a factory's rules and instruction. Bare, prints both. The rules are",
    'words told to every agent hired into the factory, after its custom',
    "instructions and before the step's own note: --rules writes them (- for",
    'stdin), --clear-rules removes them; words only, a frontmatter block is',
    'refused, and a run keeps the rules it was started with. The instruction',
    'is what Nemia is to know of the factory and no step is told:',
    '--instruction writes the text the store keeps for it (- for stdin),',
    '--clear-instruction removes that text; --path reads it from a file in',
    "the factory's first folder, --store keeps it in the store,",
    '--clear-place reads NEMIA.md in the first folder again. One part a call',
  ],
  spec: WORDS_SPEC,
  check: wordsCheck,
  writes: true,
  class: { bare: 'read', sets: 'ask', setsBy: [...FLAGS] },
  only: {
    side: 'cli',
    why: "the command line's alone in the table, which routes none of it: `objects`' Api declares the Factory's `words` and `putWords`, whose handlers call this one by its `input`",
  },
} as const satisfies CommandWords;
