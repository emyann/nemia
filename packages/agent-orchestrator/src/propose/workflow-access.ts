/**
 * What a Workflow proposal changes of the code its workflow runs, read from its spec as its folder holds it against the spec as it will be
 * written: each command of a step (`run`, `check`, `checks`, a condition's script), each machine need's check and fixes, and each script
 * beside the steps (`scriptsChanged`). Each is a pair of its own, as a settings change's are (`settingsPairs`), and a command is written by
 * the lines both share, so one change reads the same by either door. A command that reads a setting is compared with the default the page
 * declares for it too, whether or not the factory holds a value, which a later change may take off. Pure.
 */
import path from 'node:path';
import type { WorkflowFile } from 'objects';
import type { Access } from '../../contracts/proposal-access.contract.ts';
import type { ScriptsChangedOf } from '../../contracts/scripts-changed.contract.ts';
import { WorkflowError } from '../step/step.ts';
import { isMap } from '../template/index.ts';
import { NO_ACCESS } from './access.ts';
import { commandLines, lineAccess, needAccess, type AccessPair } from './settings-access.ts';
import { workflowSpecOf } from './workflow-spec.ts';

/**
 * The scripts beside a workflow's steps a proposal adds or rewrites, by name: every file but those the steps name as data, whatever its
 * name ends in, since a command may run it or a script read it.
 * @public tsverify proves it through this export.
 * @param before The other text files of the workflow's folder as it stands.
 * @param after The same as the proposal leaves them.
 * @param named The files the steps name as their result schema or a view, once the proposal is applied.
 */
export const scriptsChanged: ScriptsChangedOf = (before, after, named) =>
  after
    .filter((file) => !named.includes(file.path) && !before.some((one) => one.path === file.path && one.text === file.text))
    .map((file) => file.path);

/** The step keys that name a file beside the step read as data: its result schema and its two views. */
const DATA_KEYS = ['output', 'view', 'gateView'] as const;

/** The maps of the list `value`; none where it is no list. */
const mapsOf = (value: unknown) => (Array.isArray(value) ? value.filter(isMap) : []);

/** The keys of the step `name` its whole file `text` holds, none where its frontmatter does not read. */
const keysInFile = (name: string, text: string) => {
  try {
    return workflowSpecOf([{ name: `${name}.md`, text }]).nodes[0]?.keys ?? {};
  } catch (err) {
    if (err instanceof WorkflowError) return {};
    throw err;
  }
};

/** The keys of each step of `spec`, by its name: one sent as its whole file read out of it. */
const stepsOf = (spec: Readonly<Record<string, unknown>>) =>
  new Map(
    mapsOf(spec.nodes).map((step) => {
      const name = String(step.name);
      if (typeof step.file === 'string') return [name, keysInFile(name, step.file)] as const;
      return [name, isMap(step.keys) ? step.keys : {}] as const;
    }),
  );

/** Each expression of a setting in a command's line, its name read: a plain one, a `case` or a block's if. */
const SETTING_READ = /\$\{\{[^}]*?settings\.(\w+)/g;

/** What writes a command's line of `spec` with the default its page declares for each setting the line reads; the line as it is for none. */
const defaultsOf = (spec: Readonly<Record<string, unknown>>) => {
  const defaults = new Map(mapsOf(spec.settings).map(({ name, default: given }) => [String(name), given]));
  return (line: string) => {
    const read = [...new Set([...line.matchAll(SETTING_READ)].map((match) => match[1] ?? ''))];
    return read.length === 0 ? line : `${line} ${JSON.stringify(read.map((name) => [name, defaults.get(name) ?? null]))}`;
  };
};

/** The access of each machine need of `spec`, by its name. */
const needsOf = (spec: Readonly<Record<string, unknown>>) => {
  const filled = defaultsOf(spec);
  return new Map(
    mapsOf(spec.needs).map((need) => {
      const fixes = mapsOf(need.fixes).map(({ command, kind }) => ({
        command: String(command),
        ...(typeof kind === 'string' && { kind }),
      }));
      const access = needAccess(String(need.name), { check: String(need.check), fixes });
      return [String(need.name), { ...access, allows: access.allows.map(filled) } satisfies Access] as const;
    }),
  );
};

/** The other text files of `spec`. */
const filesOf = (spec: Readonly<Record<string, unknown>>) =>
  mapsOf(spec.files).map(({ path: name, text }) => ({ path: String(name), text: String(text) }) satisfies WorkflowFile);

/** The pair of each step `after` holds: a command it stood without is written too, so one taken away reads as changed. */
const stepPairs = (before: Readonly<Record<string, unknown>>, after: Readonly<Record<string, unknown>>) => {
  const stood = stepsOf(before);
  const [filledBefore, filledAfter] = [defaultsOf(before), defaultsOf(after)];
  return [...stepsOf(after)].map(([name, keys]) => {
    const was = stood.get(name);
    return {
      before: was === undefined ? NO_ACCESS : { ...NO_ACCESS, allows: commandLines(name, was, true).map(filledBefore) },
      after: { ...NO_ACCESS, allows: commandLines(name, keys, was !== undefined).map(filledAfter) },
    } satisfies AccessPair;
  });
};

/**
 * The access of each command and script of a workflow a proposal leaves there, before the change and after it; none for a step, a need or
 * a file it takes away, nor for a workflow removed.
 * @param before The workflow's spec as its folder holds it; undefined or null where it is not there.
 * @param after The spec as it will be written; null where the workflow is removed.
 */
export const workflowPairs = (before: unknown, after: unknown) => {
  if (!isMap(after)) return [];
  const was = isMap(before) ? before : {};
  const needs = needsOf(was);
  const named = [...stepsOf(after).values()].flatMap((keys) =>
    DATA_KEYS.flatMap((key) => {
      const file = keys[key];
      return typeof file === 'string' ? [path.posix.normalize(file)] : [];
    }),
  );
  return [
    ...stepPairs(was, after),
    ...[...needsOf(after)].map(([name, access]) => ({ before: needs.get(name) ?? NO_ACCESS, after: access })),
    ...scriptsChanged(filesOf(was), filesOf(after), named).map((file) => ({
      before: NO_ACCESS,
      after: lineAccess(`script ${file} changes`),
    })),
  ] satisfies AccessPair[];
};
