/**
 * A script a step names in the folders its run froze that is not there: which files a shell line names (`scriptsNamed`), the sentence that
 * says one is missing (`scriptGoneWords`), and the line that says it when it fails (`sayingOnFailure`), so a person reads which script,
 * which add-on and why, and not a program's stack trace alone. Pure: `script-gone.verb.ts` looks at the disk.
 */
import { shellArg } from '../command/command.ts';
import { CARRIED_FILES, WORKFLOW_FILES } from '../filed/filed.ts';

/** A file named in one of a step's two frozen folders: the variable the folder is told in, and the file's path in it. */
export type ScriptNamed = { readonly variable: typeof WORKFLOW_FILES | typeof CARRIED_FILES; readonly file: string };

/** A path under one of the two variables, spelled `$NAME/…`, `${NAME}/…` or `${NAME:?words}/…`, a quote closed before the slash or not. */
const NAMED = new RegExp(
  `\\$(?:(${WORKFLOW_FILES}|${CARRIED_FILES})|\\{(${WORKFLOW_FILES}|${CARRIED_FILES})(?::?[-?=+][^}]*)?\\})"?/([^\\s"'\`;|&<>()]+)`,
  'g',
);

/** A path as it is written on disk: one that holds a variable, a wildcard or a substitution names no one file. */
const PLAIN = /^[\w.@+-]+(?:\/[\w.@+-]+)*$/;

/** What stands before a path its line tests for: `-f` or `-e`, and the quote it opens. */
const TESTED = /(?:^|\s)-[fe]\s+"?$/;

/**
 * The files a shell line names in the two folders its run froze, each once, less those the line tests for with `-f` or `-e`, whose
 * absence it answers for itself. Read by pattern: a path built any other way is not seen.
 * @param line The shell line, as the workflow wrote it.
 */
export const scriptsNamed = (line: string) => {
  const found = [...line.matchAll(NAMED)].flatMap((match) => {
    const variable = (match[1] ?? match[2]) === WORKFLOW_FILES ? WORKFLOW_FILES : CARRIED_FILES;
    const file = match[3] ?? '';
    return PLAIN.test(file) ? [{ variable, file, tested: TESTED.test(line.slice(0, match.index)) } as const] : [];
  });
  const is = (a: ScriptNamed, b: ScriptNamed) => a.variable === b.variable && a.file === b.file;
  return found
    .filter((one, at) => found.findIndex((other) => is(other, one)) === at && !found.some((other) => other.tested && is(other, one)))
    .map(({ variable, file }) => ({ variable, file }) satisfies ScriptNamed);
};

/** What each folder is, as a person knows it. */
const FOLDER = { [WORKFLOW_FILES]: "the workflow's files", [CARRIED_FILES]: 'the carried files' } as const;

/**
 * The one line said of a step whose scripts are missing: the step, each script and the folder it is not in, the add-on that brings the
 * step, and what to do.
 * @param step The step's name.
 * @param missing The scripts it names that are not there.
 * @param addOn The name of the add-on attached now that inserts the step, or undefined where none does.
 */
export const scriptGoneWords = (step: string, missing: readonly ScriptNamed[], addOn: string | undefined) => {
  const scripts = missing.map(({ variable, file }) => `${file} (${FOLDER[variable]}, $${variable})`).join(' and ');
  const why =
    addOn === undefined
      ? 'No add-on of the factory brings this step now, so one that did was detached or changed'
      : `The add-on ${addOn} brings this step without it`;
  const them = addOn === undefined ? 'Put the script back where the step reads it' : `Move ${addOn} to a version that carries it`;
  return `[nemia] the step ${step} runs ${scripts}, which this run does not have. ${why}. ${them}, then start the run again.`;
};

/**
 * `line` with `sentence` printed last on its stderr where it fails, and its own exit code kept; a line that ends well says nothing.
 * @param line The shell line, run by `sh -c`.
 * @param sentence What it says when it fails.
 */
export const sayingOnFailure = (line: string, sentence: string) =>
  `trap ${shellArg(`code=$?; [ "$code" -eq 0 ] || printf '%s\\n' ${shellArg(sentence)} >&2; exit "$code"`)} EXIT\n${line}`;

/**
 * The shell line that stands in for a program that is not there: it prints `sentence` on stderr and exits 1.
 * @param sentence What it says.
 */
export const failingWith = (sentence: string) => `printf '%s\\n' ${shellArg(sentence)} >&2; exit 1`;
