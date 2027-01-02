/**
 * The keys of a factory's Secrets a step's file names, for its own process and for each of its checks: the one reading of it, which the
 * line a person approves, an upgrade's and an add-on's plan, the awaited list, a start's refusal and the wait of a step all take, so none
 * can name another set. A key is said as it is written, one whose name is an expression no load has filled included. Pure.
 */
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { readFrontmatter } from '../frontmatter/frontmatter.ts';
import { secretRefWritten, secretsNamed } from './reference.ts';

/** What names keys in a step: its `env:` and its `checks:`, as a file, a spec or a frozen step holds them. */
export type StepNaming = { readonly env?: unknown; readonly checks?: unknown };

/**
 * A key's value read where a spec or the loader keeps it as text, in JSON or in YAML flow; the value itself otherwise, and undefined for a
 * text that does not read.
 * @param key The key, which the text is read under.
 * @param value What the spec or the file holds at it.
 */
export const keyValueRead = (key: string, value: unknown) => {
  if (typeof value !== 'string') return value;
  try {
    const read: unknown = readFrontmatter(key, `${key}: ${value}`).entries[0]?.value;
    return read;
  } catch {
    return undefined;
  }
};

/** Whether a value is a map. */
const isMap = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Each key of a Secret the step `step` is given, then each its checks are, one turned off left out.
 * @param step The step's name as a use says it, `<workflow>/<step>`, which a check's follows.
 * @param keys The step's keys.
 */
export const stepUses = (step: string, keys: StepNaming) => {
  const own = secretsNamed(keyValueRead('env', keys.env), secretRefWritten).map(
    ({ name, key, as }) => ({ name, key, by: { kind: 'Step', name: step, as } }) satisfies SecretUse,
  );
  const checks = keyValueRead('checks', keys.checks);
  const theirs = (Array.isArray(checks) ? checks : []).flatMap((check: unknown) =>
    !isMap(check) || check.enabled === false || check.enabled === 'false'
      ? []
      : secretsNamed(check.env, secretRefWritten).map(
          ({ name, key, as }) => ({ name, key, by: { kind: 'Check', name: `${step}/${String(check.name)}`, as } }) satisfies SecretUse,
        ),
  );
  return [...own, ...theirs] satisfies SecretUse[] as readonly SecretUse[];
};

/**
 * A use of the step `step` as a person approves it: `<step>: secret <name>/<key> as <VARIABLE>`, a check's after its name.
 * @param step The step's name, as `stepUses` was handed it.
 * @param use One of its uses.
 */
export const useLine = (step: string, use: SecretUse) =>
  `${step}: ${use.by.kind === 'Check' ? `check ${use.by.name.slice(step.length + 1)}: ` : ''}secret ${use.name}/${use.key} as ${use.by.as}`;
