/**
 * The runner of what a factory says in words: its rules and instruction (`nemia factory words`). A `--rules` or `--instruction` file is
 * read here, `-` from stdin, and its text sent: the api is never sent a path of this machine. `--path` names a file in the factory's
 * first folder, which the daemon reads, sent as typed. It prints, word for word as the three commands before it did, what the api answers.
 */
import fs from 'node:fs';
import type { Args, FactoryInstruction, FactoryRules, FactoryWords, FactoryWordsWrite } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { textOf as fileText } from '../files.ts';
import { said, switchArg, textArg } from '../requests.ts';
import { textOf } from './lines.ts';

/**
 * The words `--file` names for `command`: the file's text, or stdin's for `-`; refused, naming it, where it cannot be read.
 * @param file The path of the file to read, or `-` for stdin.
 * @param command The command's name, said in a refusal.
 */
function wordsOf(file: string, command: string) {
  if (file !== '-') return fileText(file, command);
  try {
    return fs.readFileSync(0, 'utf8');
  } catch (err) {
    throw new Refused(
      `nemia ${command} cannot read stdin: ${err instanceof Error ? err.message : String(err)}. Name a file that is there.`,
    );
  }
}

/** What a run already started does with the rules, said after a write. */
const KEPT = 'a run already started keeps the rules it was started with';

/**
 * What `nemia factory words` prints of what it read, wrote (`wrote`) or removed.
 * @param data The factory's rules as the api answers them: its file, its words, why they cannot be told, or whether they were removed.
 * @param wrote Whether the command wrote the rules.
 */
function rulesLines(data: FactoryRules, wrote: boolean) {
  const { name } = data;
  if (data.removed !== undefined)
    return [data.removed ? `${name}: rules removed, ${data.file} — ${KEPT}` : `${name} has no rules to remove`];
  if (wrote) return [`${name}: rules written to ${data.file}, told to every agent hired into it in every run started from now — ${KEPT}`];
  if (data.error !== null) return [`${name}: rules kept in ${data.file}`, `they cannot be told: ${data.error}`];
  if (data.words === null)
    return [`${name} has no rules. Write them with nemia factory words ${name} --rules <path>, or --rules - for stdin.`];
  return [`${name}: rules kept in ${data.file}`, '', data.words];
}

/** Where a factory's instruction is kept, as its lines say it. */
const keptLine = (data: FactoryInstruction) =>
  data.store ? `kept in the store: ${data.file}` : `read from ${data.file}, in the factory's first folder`;

/**
 * What `nemia factory words` prints of the instruction: where it is kept, then the words, or why there are none.
 * @param data The factory's instruction as the api answers it: where it is kept, its words, or why it does not read.
 */
function instructionLines(data: FactoryInstruction) {
  const where = `${data.name}: ${keptLine(data)}`;
  if (data.error !== null) return [where, `it does not read: ${data.error}`];
  if (data.words === null)
    return [
      where,
      data.store
        ? `no instruction there yet: write one with nemia factory words ${data.name} --instruction <path>`
        : 'no file there yet: write it in the folder, or keep the instruction in the store',
    ];
  return [where, '', data.words];
}

/**
 * The one part `args` write, as the api takes it (`PUT …/words`), or undefined for a read: the rules or the instruction's text from
 * the file a flag names (`-` for stdin), either cleared, or where the instruction is kept.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
function writeOf(args: Args) {
  const rules = textArg(args, 'rulesFile');
  const instruction = textArg(args, 'instructionFile');
  const at = textArg(args, 'path');
  if (rules !== undefined) return { rules: wordsOf(rules, 'factory words') } satisfies FactoryWordsWrite;
  if (switchArg(args, 'clearRules')) return { rules: null } satisfies FactoryWordsWrite;
  if (instruction !== undefined) return { instruction: wordsOf(instruction, 'factory words') } satisfies FactoryWordsWrite;
  if (switchArg(args, 'clearInstruction')) return { instruction: null } satisfies FactoryWordsWrite;
  if (at !== undefined) return { place: { path: at } } satisfies FactoryWordsWrite;
  if (switchArg(args, 'store')) return { place: { store: true } } satisfies FactoryWordsWrite;
  if (switchArg(args, 'clearPlace')) return { place: null } satisfies FactoryWordsWrite;
  return undefined;
}

/**
 * What `nemia factory words` prints of what it wrote: the part's own line, as the api answers it.
 * @param data The factory's rules and instruction as the api answers them after the write.
 * @param wrote The part written.
 */
function wroteLines(data: FactoryWords, wrote: FactoryWordsWrite) {
  if ('rules' in wrote) return rulesLines(data.rules, true);
  if ('instruction' in wrote)
    return data.instruction.removed !== undefined
      ? [
          data.instruction.removed
            ? `${data.name}: instruction removed, ${data.instruction.file}`
            : `${data.name} has no instruction in the store to remove`,
        ]
      : [`${data.name}: instruction written to ${data.instruction.file}`];
  return [`${data.name}: instruction ${keptLine(data.instruction)}`];
}

/**
 * `nemia factory words`: a factory's rules and instruction, read bare, or one part written or cleared by the flag that names it.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function factoryWords(args: Args) {
  const name = textOf(args, 'factory');
  const write = writeOf(args);
  const data = await asked('factory words', (c) =>
    write === undefined ? c.factories.words({ params: { name } }) : c.factories.putWords({ params: { name }, payload: write }),
  );
  said(write === undefined ? [...rulesLines(data.rules, false), '', ...instructionLines(data.instruction)] : wroteLines(data, write));
  return 0;
}
