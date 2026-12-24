/**
 * What a factory declares as settings (`declarationsOf`), and the folders of the workflows it offers (`offeredDirs`): what a proposal's
 * change of a setting is judged by (`settingsAsked`) and what the read of a factory's settings lists (`factorySettings`), said once.
 * Writes nothing.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { BUILTIN_WORKFLOWS, BUILTIN_WORKFLOW_NAMES, workflowSettings } from '../../folder/folder.store.ts';
import type { SettingDeclaration, SettingsDeclared } from '../../setting/setting.ts';
import { workedOn, type Factory } from '../factory.ts';
import { offered } from '../object/hire.verb.ts';

/** Where the settings of a factory are declared: by name, and the words that say, of a name that is not, where and what to do instead. */
export type Declarations = { readonly declared: SettingsDeclared; readonly undeclared: (key: string) => string };

/**
 * The folder of each workflow `factory` offers, the builtin ones it attaches among them, by name.
 * @param factory The factory, as filed.
 * @param home The store's root folder.
 */
export const offeredDirs = Effect.fn('offeredDirs')(function* (factory: Factory, home: string) {
  const { name, hires, workflows, tree } = factory;
  const dirs = new Map(yield* offered({ name, hires, workflows, tree, repo: workedOn(factory)[0] }, home));
  for (const builtin of BUILTIN_WORKFLOW_NAMES)
    if (workflows.includes(builtin) && !dirs.has(builtin)) dirs.set(builtin, path.join(BUILTIN_WORKFLOWS, builtin));
  return dirs satisfies ReadonlyMap<string, string>;
});

/** The names `declared` holds, as a refusal lists them. */
const namesSaid = (declared: SettingsDeclared) => {
  const names = Object.keys(declared).sort();
  return names.length > 0 ? `those it declares are ${names.join(', ')}` : 'it declares none';
};

/** The settings the pages of the workflows at `dirs` declare, by name, the first page's where two declare one. */
const pagesDeclare = (dirs: Iterable<string>) => {
  const declared: Record<string, SettingDeclaration> = {};
  for (const dir of dirs)
    for (const [name, setting] of Object.entries(workflowSettings(dir))) if (!Object.hasOwn(declared, name)) declared[name] = setting;
  return declared satisfies SettingsDeclared as SettingsDeclared;
};

/**
 * What `factory` declares: its template's settings, its add-ons' among them, where `render` is the template at the version the factory is
 * applied at; else those the workflows of its own tree declare, the rest known only once the factory is upgraded; and, made from no
 * template, those of the workflows it offers.
 * @param factory The factory, as filed.
 * @param render The template it is applied from, by its name and what it declares; undefined where it does not read at that version.
 * @param dirs The folder of each workflow the factory offers, by name (`offeredDirs`).
 */
export const declarationsOf = (
  factory: Factory,
  render: { readonly name: string; readonly declared: SettingsDeclared } | undefined,
  dirs: ReadonlyMap<string, string>,
) => {
  const { name, template, tree } = factory;
  if (template === undefined) {
    const declared = pagesDeclare(dirs.values());
    return {
      declared,
      undeclared: () =>
        `no workflow it offers declares it: ${namesSaid(declared)}. Name one of them, or declare it first under settings: in the WORKFLOW.md of the workflow that reads it`,
    } satisfies Declarations;
  }
  if (render !== undefined)
    return {
      declared: render.declared,
      undeclared: () => `the template ${render.name} declares no such setting: ${namesSaid(render.declared)}. Name one of them`,
    } satisfies Declarations;
  const declared = pagesDeclare(
    [...dirs.values()].filter((dir) => tree !== undefined && dir.startsWith(`${path.resolve(tree)}${path.sep}`)),
  );
  return {
    declared,
    undeclared: (key) =>
      `no workflow of its tree declares it, and its template does not render at ${template.version}, the version applied: upgrade it first, nemia factory upgrade ${name} --to <version> --set ${key}=<value> --dry-run`,
  } satisfies Declarations;
};
