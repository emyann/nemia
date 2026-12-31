/**
 * A step's `checks:` as the loader reads it (`checksOf`): a list of named checks, each a shell line (`run:`) and the checks it waits on
 * (`after:`), resolved into the plan the pass files by (`CheckSpec`), or the condition it waits on
 * (`condition:`, which runs nothing). A check that names no `after:` waits on the
 * enabled check above it, `after: []` on none; a check turned off (`enabled: false`) is taken out, and the checks that waited on it wait
 * on what it waited on. A command's `memoryRequest:` is what it asks of the machine, in place of its step's `checkMemory:`, and its
 * `env:` the variables it is given, its own and never its step's. `check: <line>` is the one-check shorthand, read beside it by
 * `stepChecks` (`src/step/step.ts`). The words follow GitHub Actions, whose step's `run:` is a shell line and whose jobs wait by name.
 */
import { readFrontmatter, type FrontmatterValue } from '../frontmatter/frontmatter.ts';
import { memoryQuantityRefusal } from 'agent-runtime/vocabulary';
import { oneSettingOf } from '../setting/setting.ts';
import { refuse, type CheckSpec } from '../step/step.ts';
import type { EnvNamed } from '../secret/reference.ts';
import { COMMAND_BESIDE, envRead } from '../variables/variable.ts';

/** What a check's name is: a word of lower-case letters, digits and dashes, opening on a letter, as a task id carries it. */
const CHECK_NAME = /^[a-z][a-z0-9-]*$/;

const ENTRY_KEYS = ['name', 'run', 'condition', 'after', 'enabled', 'memoryRequest', 'env'] as const;

const EXAMPLE =
  '`checks: [ { name: types, run: npm run typecheck }, { name: lint, run: npm run lint, after: [] }, { name: ready, condition: ready } ]`';

/** A check as written, before the plan is resolved: its name, its line, its waits as written (absent: the one above), on or off. */
type Written = {
  name: string;
  after: readonly string[] | undefined;
  enabled: boolean;
} & (
  | { run: string; memoryRequest?: string; env?: EnvNamed; condition?: undefined }
  | { condition: string; run?: undefined; memoryRequest?: undefined; env?: undefined }
);

/** Whether a value is a map of YAML. */
const isMap = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A check's `memoryRequest:` as written, refused where the runtime reads no quantity off it; none where it names none. In a draft, one
 * setting's expression is kept as written: the load fills it, and refuses there a value that is no quantity.
 */
function requestOf(step: string, name: string, request: unknown, draft: boolean) {
  if (request === undefined) return {};
  if (draft && typeof request === 'string' && oneSettingOf(request) !== undefined) return { memoryRequest: request };
  const why = typeof request === 'string' ? memoryQuantityRefusal(request) : 'it is not text.';
  if (typeof request === 'string' && why === undefined) return { memoryRequest: request };
  return refuse({
    reason: 'FieldValueInvalid',
    field: `checks.${name}.memoryRequest`,
    message: `${step}: the check \`${name}\`'s \`memoryRequest: ${typeof request === 'string' ? request : JSON.stringify(request)}\` is not a memory request: ${why ?? ''} It is the memory the check asks of the machine, a container's request, as a Kubernetes quantity — for example \`memoryRequest: 256Mi\`.`,
  });
}

/** What a check is, as written: its `run:` line, with the memory it asks, or its `condition:` name, one of the two. */
function whatOf(step: string, name: string, entry: Record<string, unknown>, draft: boolean) {
  if (entry.run !== undefined && entry.condition !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: `checks.${name}.run`,
      message: `${step}: the check \`${name}\` has both \`run:\` and \`condition:\`. Keep \`run: <command>\` to run a command, or \`condition: <name>\` to wait on a condition a program or a person writes.`,
    });
  if (entry.condition === undefined) {
    const env = envRead(`${step}: the check \`${name}\`'s`, `checks.${name}.env`, entry.env, COMMAND_BESIDE, draft);
    return {
      run: runOf(step, name, entry.run),
      ...requestOf(step, name, entry.memoryRequest, draft),
      ...(env === undefined ? {} : { env }),
    };
  }
  if (entry.memoryRequest !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: `checks.${name}.memoryRequest`,
      message: `${step}: the check \`${name}\` waits on a condition, which runs nothing and asks no memory. Delete its \`memoryRequest:\`.`,
    });
  if (entry.env !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: `checks.${name}.env`,
      message: `${step}: the check \`${name}\` waits on a condition, which runs nothing and is given no variable. Delete its \`env:\`.`,
    });
  if (typeof entry.condition !== 'string' || !CHECK_NAME.test(entry.condition))
    refuse({
      reason: 'FieldValueInvalid',
      field: `checks.${name}.condition`,
      message: `${step}: the check \`${name}\`'s \`condition:\` is a name of lower-case letters, digits and dashes, opening on a letter (${JSON.stringify(entry.condition)} is not): \`condition: ready\`.`,
    });
  return { condition: entry.condition };
}

/** A check's `run:` as written, refused when empty or `none`, which the shell would run as a command it cannot find. */
function runOf(step: string, name: string, run: unknown) {
  if (typeof run !== 'string' || ['', 'none', '""', "''"].includes(run.trim()))
    refuse({
      reason: 'FieldValueRequired',
      field: `checks.${name}.run`,
      message: `${step}: the check \`${name}\` has no \`run:\` line, the shell command it executes, nor a \`condition:\` it waits on. Write one: \`- name: ${name}\` and \`run: <command>\`.`,
    });
  return run;
}

/** A check's `after:` as written: a list of names, a comma string, or absent. */
function afterOf(step: string, name: string, after: unknown) {
  if (after === undefined) return undefined;
  if (typeof after === 'string')
    return after
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  if (Array.isArray(after) && after.every((n) => typeof n === 'string')) return after.map((n) => n.trim()).filter(Boolean);
  return refuse({
    reason: 'FieldValueInvalid',
    field: `checks.${name}.after`,
    message: `${step}: the check \`${name}\`'s \`after:\` is a list of the checks it waits on, by name: \`after: [types]\`, or \`after: []\` for none.`,
  });
}

/** A check's `enabled:` as written: `true` or `false`, a YAML word read as text or as a boolean; absent, on. */
function enabledOf(step: string, name: string, enabled: unknown) {
  if (enabled === undefined || enabled === true || enabled === 'true') return true;
  if (enabled === false || enabled === 'false') return false;
  return refuse({
    reason: 'FieldValueInvalid',
    field: `checks.${name}.enabled`,
    message: `${step}: the check \`${name}\`'s \`enabled:\` is \`true\` or \`false\`: \`enabled: false\` turns it off.`,
  });
}

/** One entry of `checks:`, refused unless it is a map of the keys a check takes with a name of its own. */
function writtenOf(step: string, entry: unknown, draft: boolean) {
  if (!isMap(entry))
    return refuse({
      reason: 'FieldValueInvalid',
      field: 'checks',
      message: `${step}: each item of \`checks:\` is a map with a name and a line: ${EXAMPLE}.`,
    });
  const name = entry.name;
  if (typeof name !== 'string' || !CHECK_NAME.test(name))
    refuse({
      reason: 'FieldValueInvalid',
      field: 'checks',
      message: `${step}: a check's \`name:\` is a word of lower-case letters, digits and dashes, opening on a letter (${JSON.stringify(name ?? null)} is not): \`name: types\`.`,
    });
  const unknown = Object.keys(entry).filter((key) => !(ENTRY_KEYS as readonly string[]).includes(key));
  if (unknown.length)
    refuse({
      reason: 'FieldValueNotSupported',
      field: 'checks',
      message: `${step}: the check \`${name}\` has \`${unknown.join('`, `')}\`, which a check does not take: it takes ${ENTRY_KEYS.map((k) => `\`${k}:\``).join(', ')}.`,
    });
  return {
    name,
    ...whatOf(step, name, entry, draft),
    after: afterOf(step, name, entry.after),
    enabled: enabledOf(step, name, entry.enabled),
  } satisfies Written;
}

/**
 * The value of the JSON text the reader keeps of `checks:`, read as the frontmatter reads a line, which JSON is; the text itself where
 * it is neither.
 * @param step The step's name, which the reader's refusal starts with.
 * @param text The text of the step's `checks:`.
 */
function listOf(step: string, text: string) {
  try {
    const read: unknown = readFrontmatter(step, `checks: ${text}`).entries[0]?.value;
    return read;
  } catch {
    return text;
  }
}

/** The checks as written with each `after:` given: absent, the check above it as written, none for the first. */
const explicitWaits = (written: readonly Written[]) =>
  written.map((c, i) => ({ ...c, after: c.after ?? (i === 0 ? [] : [written[i - 1]?.name ?? '']).filter(Boolean) }));

/** Refused: a wait on a check the step does not have, on itself, or a cycle of waits. */
function waitsRefusal(step: string, checks: readonly { name: string; after: readonly string[] }[]) {
  for (const c of checks) {
    for (const name of c.after) {
      if (name === c.name)
        refuse({
          reason: 'FieldValueInvalid',
          field: `checks.${c.name}.after`,
          message: `${step}: the check \`${c.name}\` waits on itself. Delete \`${name}\` from its \`after:\`.`,
        });
      if (!checks.some((d) => d.name === name))
        refuse({
          reason: 'FieldValueNotFound',
          field: `checks.${c.name}.after`,
          message: `${step}: the check \`${c.name}\` waits on \`${name}\`, which is no check of this step. Name one of its checks in \`after:\`, or delete it.`,
        });
    }
  }
  cycleRefusal(step, checks);
}

/** Refused: checks that wait on each other in a cycle, so none could start. */
function cycleRefusal(step: string, checks: readonly { name: string; after: readonly string[] }[]) {
  const settled = new Set<string>();
  let moved = true;
  while (moved) {
    moved = false;
    for (const c of checks) {
      if (settled.has(c.name) || !c.after.every((name) => settled.has(name))) continue;
      settled.add(c.name);
      moved = true;
    }
  }
  const looped = checks.filter((c) => !settled.has(c.name)).map((c) => c.name);
  if (looped.length)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'checks',
      message: `${step}: the checks \`${looped.join('`, `')}\` wait on each other in a cycle, so none could start. Take one wait out of their \`after:\`.`,
    });
}

/** The waits of the enabled checks, each wait on a check turned off replaced by that check's own waits, in order and once each. */
function throughDisabled(checks: readonly (Written & { after: readonly string[] })[]) {
  const named = new Map(checks.map((c) => [c.name, c]));
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- resolve calls itself, so its type cannot be inferred
  const resolve = (names: readonly string[], seen: ReadonlySet<string>): string[] =>
    names.flatMap((name) => {
      const c = named.get(name);
      if (c === undefined || seen.has(name)) return [];
      return c.enabled ? [name] : resolve(c.after, new Set([...seen, name]));
    });
  return checks
    .filter((c) => c.enabled)
    .map(
      (c) =>
        ({
          name: c.name,
          ...(c.condition === undefined
            ? {
                run: c.run,
                ...(c.memoryRequest === undefined ? {} : { memoryRequest: c.memoryRequest }),
                ...(c.env === undefined ? {} : { env: c.env }),
              }
            : { condition: c.condition }),
          after: [...new Set(resolve(c.after, new Set([c.name])))],
        }) satisfies CheckSpec,
    );
}

/**
 * A step's checks resolved from its `checks:` (the JSON text the reader keeps of its list), refused in `step`'s words: both `check:` and
 * `checks:` on one step, an item that is no map, a name outside `CHECK_NAME` or written twice, a key a check does not take, an empty
 * `run:`, an `enabled:` that is not a boolean, an `after:` naming no check of the step or the check itself, and a
 * cycle of waits. A check with no `after:` waits on the check above it; a check turned off is taken out, its waits handed to the checks
 * that waited on it. Undefined where the step has no `checks:`; refused where every check is turned off, which reads as checks to a person
 * and runs none.
 * @param step The step's name, which a refusal starts with.
 * @param check The step's `check:` line, refused beside `checks:`.
 * @param text The JSON text of the step's `checks:` list, or undefined where it has none.
 * @param draft Whether the list is a draft's, whose setting expressions no load has filled yet; false, a file's as the load filled it.
 */
export function checksOf(step: string, check: string | undefined, text: string | undefined, draft = false) {
  if (text === undefined) return undefined;
  if (check !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'check',
      message: `${step}: \`check:\` and \`checks:\` both say what judges the step. Keep one: \`check: <line>\` is one check named \`check\`, the same as \`checks: [ { name: check, run: <line> } ]\`.`,
    });
  const list = listOf(step, text);
  if (!Array.isArray(list) || list.length === 0)
    return refuse({ reason: 'FieldValueInvalid', field: 'checks', message: `${step}: \`checks:\` is a list of named checks: ${EXAMPLE}.` });
  const written = list.map((entry) => writtenOf(step, entry, draft));
  const twice = written.find((c, i) => written.findIndex((d) => d.name === c.name) !== i);
  if (twice)
    refuse({
      reason: 'FieldValueDuplicate',
      field: 'checks',
      message: `${step}: two checks are named \`${twice.name}\`, and a wait names one check. Rename one of them.`,
    });
  const waits = explicitWaits(written);
  waitsRefusal(step, waits);
  const plan = throughDisabled(waits);
  if (plan.length === 0)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'checks',
      message: `${step}: every check of \`checks:\` is turned off (\`enabled: false\`), so the step would run none. Turn one on, or delete \`checks:\`.`,
    });
  return plan satisfies readonly CheckSpec[];
}

/**
 * A step's resolved checks as the map its file writes them back as (`checks:`), each `after:` written: the plan, read again, is itself.
 * @param checks The step's resolved checks.
 */
export const checksWritten = (checks: readonly CheckSpec[]) =>
  checks.map((c) => {
    const entry: Record<string, FrontmatterValue> =
      c.condition === undefined
        ? {
            name: c.name,
            run: c.run,
            after: [...c.after],
            ...(c.memoryRequest === undefined ? {} : { memoryRequest: c.memoryRequest }),
            ...(c.env === undefined ? {} : { env: c.env }),
          }
        : { name: c.name, condition: c.condition, after: [...c.after] };
    return entry;
  });

/**
 * A wait node's conditions (`waitsFor:`, its names as the list reader gives them) laid as the condition checks every reader of a step's
 * checks reads: one per name, each waiting on none, so all are asked at once. Refused: an empty list, a name outside `CHECK_NAME` and a
 * name written twice. Undefined where the step has no `waitsFor:`.
 * @param step The step's name, which a refusal starts with.
 * @param names The names of the step's `waitsFor:` list, or undefined where it has none.
 */
export function waitChecksOf(step: string, names: readonly string[] | undefined) {
  if (names === undefined) return undefined;
  if (names.length === 0)
    return refuse({
      reason: 'FieldValueRequired',
      field: 'waitsFor',
      message: `${step}: \`waitsFor:\` names no condition, so the step would wait on nothing. Name one: \`waitsFor: [ready]\`, or delete the line.`,
    });
  const bad = names.find((n) => !CHECK_NAME.test(n));
  if (bad !== undefined)
    refuse({
      reason: 'FieldValueInvalid',
      field: 'waitsFor',
      message: `${step}: \`waitsFor:\` names conditions by words of lower-case letters, digits and dashes, opening on a letter (${JSON.stringify(bad)} is not): \`waitsFor: [ready]\`.`,
    });
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined)
    refuse({
      reason: 'FieldValueDuplicate',
      field: 'waitsFor',
      message: `${step}: \`waitsFor:\` names \`${twice}\` twice, and a condition is waited on once. Delete one.`,
    });
  return names.map((name) => ({ name, condition: name, after: [] }) satisfies CheckSpec);
}
