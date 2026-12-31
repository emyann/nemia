/**
 * The variables a step, a command node, a check, a command asked in a run's folder or a program is given (`env:`): a map by name, each a
 * plain text or a key of a Secret, read here and refused where one is not taken (`variableRefusal`); and which workflow folders may name a
 * Secret at all (`namesSecrets`). Both are proved by `contracts/step-variable.contract.ts`. Pure.
 */
import path from 'node:path';
import { DEFAULT_HARNESS, HARNESS_KNOBS, passRefusal } from 'agent-runtime/vocabulary';
import type { NamesSecrets, VariableRefusal, VariableRefused } from '../../contracts/step-variable.contract.ts';
import { readFrontmatter } from '../frontmatter/frontmatter.ts';
import { secretRefOf, secretRefWritten, type EnvNamed } from '../secret/index.ts';
import { refuse } from '../step/step.ts';

/**
 * Why a variable is not taken where it is written, or null where it is.
 * @param asked The variable as it is written, and what else gives the process one of its name.
 * @public
 */
export const variableRefusal: VariableRefused = (asked) => {
  if (!asked.named) return 'NotAName';
  if (asked.name.startsWith('WF_') || asked.name.startsWith('NEMIA_')) return 'Reserved';
  if (asked.owned) return 'Owned';
  if (asked.beside) return 'Twice';
  return asked.value === 'other' ? 'NotAValue' : null;
};

/**
 * Whether the workflow in a folder may name a Secret: it is kept where only an approved write changes it.
 * @param dir The workflow's folder, absolute and resolved.
 * @param kept The folders of workflows only an approved write changes, each absolute and resolved, with no slash at its end.
 */
export const namesSecrets: NamesSecrets = (dir, kept) => kept.some((folder) => dir.startsWith(folder + '/'));

/** A variable's name as a shell and `env` take one. */
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * The variables that send what npm and other tools keep between two commands into `cache`: a walled command's home is memory.
 * @param cache The folder of the store it may write.
 */
export const cacheEnv = (cache: string) => ({ npm_config_cache: path.join(cache, 'npm'), XDG_CACHE_HOME: path.join(cache, 'xdg') });

/** The variables Nemia sets itself on a check, a command node or a command asked in a run's folder, besides its own `WF_…`. */
const COMMAND_VARIABLES: readonly string[] = Object.keys(cacheEnv('/'));

/**
 * Why a variable the system's loader reads is never taken: it loads code into whatever starts the process, the program that builds a
 * step's wall first of all, before the wall stands. Undefined for any other.
 */
const loaderOwned = (name: string) =>
  /^(LD|DYLD)_/.test(name) ? "The system's loader reads it as the process starts, before any wall stands. Delete the line" : undefined;

/** What else gives the process of an `env:` a variable. */
export type VariablesBeside = {
  /** Why what runs the process sets the variable `name` itself, with what to do; undefined where it does not. */
  readonly owned: (name: string) => string | undefined;
  /** The variables the harness's own block gives the process. */
  readonly beside: readonly string[];
};

/** What gives a variable to a check, a command node or a command asked in a run's folder: Nemia alone, and no harness's block. */
export const COMMAND_BESIDE: VariablesBeside = {
  owned: (name) =>
    COMMAND_VARIABLES.includes(name)
      ? 'Nemia sets it on every command, to the cache the command may write. Delete the line'
      : loaderOwned(name),
  beside: [],
};

/** The variables Nemia sets itself on a program's process, besides its own `WF_…` and `NEMIA_…`. */
const PROGRAM_VARIABLES: readonly string[] = ['PATH', 'STATE_DIRECTORY', 'RUNTIME_DIRECTORY'];

/** What gives a variable to the process of a factory's program: Nemia alone. */
export const PROGRAM_BESIDE: VariablesBeside = {
  owned: (name) =>
    PROGRAM_VARIABLES.includes(name)
      ? 'Nemia sets it on every program: its commands, and the folders it keeps its files in. Delete the line'
      : loaderOwned(name),
  beside: [],
};

/**
 * What else gives a variable to the process of a node: for a session, its harness itself (`passRefusal`) and its harness's block, the
 * step's or its agent's; for a command node, what any command is given.
 * @param step The node: its kind, its harness, and the variables its harness's block passes.
 */
export const variablesBeside = (step: {
  readonly kind?: string | undefined;
  readonly harness?: string | undefined;
  readonly passed?: { readonly env?: Readonly<Record<string, string>> } | undefined;
}) => {
  if (step.kind === 'command') return COMMAND_BESIDE;
  const harness = step.harness ?? DEFAULT_HARNESS;
  const knobs = Object.hasOwn(HARNESS_KNOBS, harness) ? HARNESS_KNOBS[harness] : undefined;
  return {
    owned: (name) => loaderOwned(name) ?? (knobs === undefined ? undefined : passRefusal(knobs, 'env', name)?.message),
    beside: Object.keys(step.passed?.env ?? {}),
  } satisfies VariablesBeside;
};

/** What is said of a variable that is not taken, after which it is. */
const refusedWords = (refused: VariableRefusal, owned: string | undefined) => {
  if (refused === 'NotAName')
    return "is no variable's name: a letter or an underscore, then letters, digits and underscores. Correct the name.";
  if (refused === 'Reserved')
    return 'is a variable Nemia sets itself (`WF_…`, `NEMIA_…`): the run, its folders and its token. Delete the line, or name it otherwise.';
  if (refused === 'Owned') return `is refused. ${owned ?? 'What runs the process sets it itself'}.`;
  if (refused === 'Twice')
    return "is given by the harness's own block too, the step's or its agent's. Keep one of the two: this one, or the block's `env`.";
  return 'is neither a text nor a key of a Secret. Give its value as text, or name the key alone: `{ valueFrom: { secretKeyRef: { name: github, key: token } } }`.';
};

/**
 * Why the variable `name` is not taken, in the words that follow it in a refusal, or undefined where it is.
 * @param name The variable's name as written.
 * @param value Its value as written, of any shape.
 * @param by What else gives the process a variable.
 * @param draft Whether the value is a draft's, whose setting expressions no load has filled yet.
 */
export const variableWhy = (name: string, value: unknown, by: VariablesBeside, draft = false) => {
  const owned = by.owned(name);
  const reference = (draft ? secretRefWritten : secretRefOf)(value) !== undefined;
  const refused = variableRefusal({
    name,
    named: VARIABLE_NAME.test(name),
    value: typeof value === 'string' && !value.includes('\0') ? 'text' : reference ? 'reference' : 'other',
    beside: by.beside.includes(name),
    owned: owned !== undefined,
  });
  return refused === null ? undefined : refusedWords(refused, owned);
};

/** Whether a value is a map. */
const isMap = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * An `env:` as written, refused where it is no map or where a variable of it is not taken; undefined for none, and for an empty map.
 * @param whose Whose it is, as a refusal opens: the step, or the check of a step.
 * @param field The field a refusal names.
 * @param written The map as written; undefined for none.
 * @param by What else gives the process a variable.
 * @param draft Whether it is a draft's, whose setting expressions no load has filled yet.
 */
export function envRead(whose: string, field: string, written: unknown, by: VariablesBeside, draft = false) {
  if (written === undefined) return undefined;
  if (!isMap(written))
    return refuse({
      reason: 'FieldValueInvalid',
      field,
      message: `${whose} \`env:\` is a map of variables, each on a line of its own, indented under it: \`LOG_LEVEL: info\`, or \`GITHUB_TOKEN: { valueFrom: { secretKeyRef: { name: github, key: token } } }\`.`,
    });
  for (const [name, value] of Object.entries(written)) {
    const why = variableWhy(name, value, by, draft);
    if (why !== undefined)
      refuse({ reason: 'FieldValueInvalid', field: `${field}.${name}`, message: `${whose} \`env: { ${name}: … }\` ${why}` });
  }
  return Object.keys(written).length === 0 ? undefined : (written as EnvNamed);
}

/**
 * The map an `env:` line's text holds, in JSON as the frontmatter's reader keeps it or in YAML flow; the text itself where it holds none,
 * which `envRead` refuses.
 * @param text The text of the line; undefined where there is none.
 */
export const envWritten = (text: string | undefined) => {
  if (text === undefined) return undefined;
  try {
    const read: unknown = readFrontmatter('env', `env: ${text}`).entries[0]?.value;
    return read;
  } catch {
    return text;
  }
};
