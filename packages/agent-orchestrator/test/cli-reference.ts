/**
 * The CLI's verbs, described: the two tables `nemia --help` is printed from (`TABLE` and `CLI_VERBS`) rendered as `docs/cli.md`, a
 * section for each verb with one line on what it does, its flags and its help. Run from the repository's root,
 * `node packages/agent-orchestrator/test/cli-reference.ts` writes it; `test/cli-reference.test.ts` refuses a committed copy that differs.
 * Tooling, not product code: nothing in `src` reads it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CLI_VERBS, TABLE } from '../src/runner.ts';

/** A verb as the reference reads it: its words, and the flags of its spec where it has one. */
export type Verb = {
  readonly name: string;
  readonly usage: string;
  readonly help: readonly string[];
  readonly manual?: string;
  readonly spec?: { readonly flags: readonly { readonly flag: string; readonly key?: string }[] };
};

/** A flag the reference leaves out: the verb that takes it, its spelling, and why a reader is not told it. */
export type LeftOut = { readonly verb: string; readonly flag: string; readonly why: string };

/** The file the document is written to, by absolute path. */
export const CLI_DOC = path.join(import.meta.dirname, '..', 'docs', 'cli.md');

/** The command that writes the document, typed from the repository's root. */
export const CLI_COMMAND = 'node packages/agent-orchestrator/test/cli-reference.ts';

/** The document's path from the repository's root, as a refusal names it. */
const DOC_FROM_ROOT = 'packages/agent-orchestrator/docs/cli.md';

/** Where a verb's words are written, as a refusal names it. */
const WORDS_AT = 'its entry in packages/objects/src/commands-*.ts, or in its feature of packages/agent-orchestrator/src';

/** Every verb a person types: the store's, then this machine's, less those the api alone serves. */
export const VERBS: readonly Verb[] = [...TABLE, ...CLI_VERBS].filter((verb) => verb.only?.side !== 'api');

/** The flags no reader is told, each with why. */
const LEFT_OUT: readonly LeftOut[] = [
  { verb: 'say', flag: '--as', why: 'retired: the caller is who its token says, and the flag is taken only to refuse it' },
  { verb: 'template export', flag: '--factory-parts', why: 'the client hands it to the command it spawns; no person types it' },
];

/** A line of help that opens with a flag and a colon: it says that flag, not what the verb does. */
const FLAG_LINE = /^--?[a-z][\w-]*(?: \S+)?:/i;

/** The place of the first `;`, `:` or `.` of `text` outside parentheses that a space or the end follows, or the text's length. */
const clauseEnd = (text: string) => {
  let depth = 0;
  for (let at = 0; at < text.length; at += 1) {
    const char = text.charAt(at);
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (depth === 0 && ';:.'.includes(char) && /^\s?$/.test(text.charAt(at + 1))) return at;
  }
  return text.length;
};

/** A flag as a text says it, no part of a longer word. */
const FLAG = /(?<![\w-])--?[a-z][\w-]*/gi;

/** `text` as markdown shows it: its flags as code, so no dash of theirs is drawn as punctuation, and its marks escaped. */
const asMarkdown = (text: string) => text.replace(/[\\`*_[\]<>#|&~]/g, (mark) => `\\${mark}`).replace(FLAG, (flag) => `\`${flag}\``);

/**
 * What a verb does, in one line of markdown: the opening clause of its help. Throws, naming the verb, where its help has none.
 * @param verb The verb, by its name and its help.
 */
export const lineOf = (verb: Verb) => {
  const flagged = verb.help.findIndex((line, i) => i > 0 && FLAG_LINE.test(line));
  const said = verb.help
    .slice(0, flagged < 0 ? undefined : flagged)
    .join(' ')
    .replace(/\s*\(nemia [^()]*--help\)\s*$/, '')
    .trim();
  const clause = said.slice(0, clauseEnd(said));
  if (clause === '') throw new Error(`nemia ${verb.name} has no help to say what it does: write its first line in ${WORDS_AT}`);
  return `${asMarkdown(clause.charAt(0).toUpperCase() + clause.slice(1))}.`;
};

/** The flags a text says, each once, `--help` aside. */
const flagsSaid = (text: string) => [...new Set(text.match(FLAG) ?? [])].filter((flag) => flag !== '--help');

/** A verb's flags, the spellings of one together: its spec's less those left out, or where it has none those its usage and manual say. */
const flagsOf = (verb: Verb, leftOut: readonly LeftOut[]) => {
  if (verb.spec === undefined) return flagsSaid(`${verb.usage}\n${verb.manual ?? ''}`).map((flag) => [flag]);
  const taken = verb.spec.flags.filter(({ flag }) => !leftOut.some((row) => row.verb === verb.name && row.flag === flag));
  const keyed = (flag: { readonly flag: string; readonly key?: string }) => flag.key ?? flag.flag;
  return [...new Set(taken.map(keyed))].map((key) => taken.filter((flag) => keyed(flag) === key).map(({ flag }) => flag));
};

/** The section of one verb: its line, its flags and its help. `shared` says whether another verb has its manual too. */
const sectionOf = (verb: Verb, shared: boolean, leftOut: readonly LeftOut[]) => {
  const block =
    verb.manual !== undefined && !shared
      ? verb.manual
      : [`nemia ${verb.name} ${verb.usage}`.trim(), ...verb.help.map((line) => `  ${line}`)].join('\n');
  const flags = flagsOf(verb, leftOut);
  const said = flagsSaid(block);
  const unsaid = flags.filter((spellings) => !spellings.some((flag) => said.includes(flag)));
  if (unsaid.length > 0)
    throw new Error(
      `nemia ${verb.name} takes ${unsaid.map((spellings) => spellings.join(' or ')).join(', ')}, which its help never says: say what it does in ${WORDS_AT}`,
    );
  return [
    `## nemia ${verb.name}`,
    lineOf(verb),
    ...(flags.length === 0 ? [] : [`Flags: ${flags.map((spellings) => spellings.map((flag) => `\`${flag}\``).join(' or ')).join(', ')}`]),
    `\`\`\`text wrap\n${block}\n\`\`\``,
    ...(shared ? [`\`nemia ${verb.name} --help\` says more.`] : []),
  ].join('\n\n');
};

/**
 * The reference in markdown, a section for each verb in the order of their names. Throws, naming the verb, for one with no help and for a
 * flag its help never says, and for a flag left out that no verb takes.
 * @param verbs The verbs to list: every one a person types by default.
 * @param leftOut The flags no reader is told, each with why.
 */
export const cliDocument = (verbs: readonly Verb[] = VERBS, leftOut: readonly LeftOut[] = LEFT_OUT) => {
  const gone = leftOut.filter(
    (row) => !verbs.some(({ name, spec }) => name === row.verb && spec?.flags.some(({ flag }) => flag === row.flag)),
  );
  if (gone.length > 0)
    throw new Error(
      `LEFT_OUT (packages/agent-orchestrator/test/cli-reference.ts) names ${gone.map((row) => `${row.flag} of nemia ${row.verb}`).join(', ')}, which no verb takes: remove it`,
    );
  const sections = [...verbs]
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((verb) => sectionOf(verb, verb.manual !== undefined && verbs.filter(({ manual }) => manual === verb.manual).length > 1, leftOut));
  return (
    [
      '# Commands',
      `<!-- Generated from the CLI's help by \`${CLI_COMMAND}\`. Do not edit by hand: change a verb's help, then run the command. -->`,
      ...sections,
    ].join('\n\n') + '\n'
  );
};

/**
 * The faults of a committed document against the one the CLI's help gives: none when they are equal, otherwise one naming the document
 * and the command that writes it.
 * @param committed The text of the committed document.
 * @param generated The text the CLI's help gives.
 */
export const staleness = (committed: string, generated: string) =>
  committed === generated
    ? []
    : [
        `${DOC_FROM_ROOT} is not what the CLI's help gives: write it again with \`${CLI_COMMAND}\` from the repository's root, and commit it`,
      ];

if (import.meta.main) {
  fs.writeFileSync(CLI_DOC, cliDocument());
  console.log(`wrote ${DOC_FROM_ROOT}`);
}
