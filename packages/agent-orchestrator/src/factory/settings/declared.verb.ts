/**
 * What a factory declares as settings (`declarationsOf`), the folders of the workflows it offers (`offeredDirs`) and the settings those
 * declare beside its template's own (`offeredSettings`): what a render of its template takes besides the template's settings
 * (`renderedAt`), what a change of a setting is judged by (`settingsJudged`) and what the read of a factory's settings lists
 * (`factorySettings`), said once. Writes nothing.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { fileReads } from '../../file-reads/file-reads.store.ts';
import { BUILTIN_WORKFLOWS, BUILTIN_WORKFLOW_NAMES, workflowSettings } from '../../folder/folder.store.ts';
import type { SettingDeclaration, SettingsDeclared } from '../../setting/setting.ts';
import { appliedDir } from '../applied/applied.store.ts';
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
  return names.length > 0 ? `those declared are ${names.join(', ')}` : 'none is declared';
};

/** The settings `pages` declare, by name, the first page's where two declare one. */
const firstDeclared = (pages: readonly SettingsDeclared[]) => {
  const declared: Record<string, SettingDeclaration> = {};
  for (const page of pages)
    for (const [name, setting] of Object.entries(page)) if (!Object.hasOwn(declared, name)) declared[name] = setting;
  return declared satisfies SettingsDeclared as SettingsDeclared;
};

/** The settings the pages of the builtin workflows declare, by name: what every render of a template lists beside the template's own. */
export const builtinSettings = () =>
  firstDeclared(BUILTIN_WORKFLOW_NAMES.map((name) => workflowSettings(path.join(BUILTIN_WORKFLOWS, name))));

/**
 * The settings the workflows `factory` offers declare beside its template's own, by name. A page of its tree counts for what the base's
 * page of that workflow does not declare: the rest came with the template last applied, which another version may have taken away. A
 * factory whose template is not rendered yet has no tree to offer from, and offers the builtin workflows its first render will list.
 * @param factory The factory, as filed.
 * @param home The store's root folder.
 */
export const offeredSettings = Effect.fn('offeredSettings')(function* (factory: Factory, home: string) {
  const { name, template, tree } = factory;
  if (template !== undefined && (tree === undefined || !fileReads.existsSync(tree))) return builtinSettings();
  const base = path.join(appliedDir(home, name), 'workflows');
  const pages = [...(yield* offeredDirs(factory, home))].map(([workflow, dir]) => {
    const page: SettingsDeclared = workflowSettings(dir);
    if (tree === undefined || !dir.startsWith(`${path.resolve(tree)}${path.sep}`)) return page;
    const brought = workflowSettings(path.join(base, workflow));
    return Object.fromEntries(Object.entries(page).filter(([key]) => !Object.hasOwn(brought, key))) satisfies SettingsDeclared;
  });
  return firstDeclared(pages);
});

/**
 * What `factory` declares: its template's settings, its add-ons' among them, and those the workflows it offers beside them declare, the
 * template's first, where `render` is the template at the version the factory is applied at; else, its template not reading at that
 * version or none at all, those the workflows it offers declare, the template's own known only once the factory is upgraded.
 * @param factory The factory, as filed.
 * @param render The template it is applied from, by its name, what it declares and what the workflows offered beside it do
 * (`offeredSettings`); undefined where it does not read at that version.
 * @param dirs The folder of each workflow the factory offers, by name (`offeredDirs`).
 */
export const declarationsOf = (
  factory: Factory,
  render: { readonly name: string; readonly declared: SettingsDeclared; readonly offered: SettingsDeclared } | undefined,
  dirs: ReadonlyMap<string, string>,
) => {
  const { name, template } = factory;
  if (template !== undefined && render !== undefined) {
    const declared = firstDeclared([render.declared, render.offered]);
    return {
      declared,
      undeclared: () =>
        `neither the template ${render.name} nor a workflow it offers declares such a setting: ${namesSaid(declared)}. Name one of them`,
    } satisfies Declarations;
  }
  const declared = firstDeclared([...dirs.values()].map(workflowSettings));
  return {
    declared,
    undeclared: (key) =>
      template === undefined
        ? `no workflow it offers declares it: ${namesSaid(declared)}. Name one of them, or declare it first under settings: in the WORKFLOW.md of the workflow that reads it`
        : `no workflow it offers declares it, and its template does not render at ${template.version}, the version applied: upgrade it first, nemia factory upgrade ${name} --to <version> --set ${key}=<value> --dry-run`,
  } satisfies Declarations;
};
