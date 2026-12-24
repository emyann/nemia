/**
 * A proposal's change of a factory's settings, judged against the factory as it is (`settingsAsked`), where it is proposed and again
 * before it is written: each name one the factory declares, its value of the declared type (`settingChange`); the template rendered with
 * the settings as they will be, as the factory controller renders it; and every workflow the factory offers that loads with the settings
 * it holds loading with them too. Answers the settings the factory will hold and what the change does to access, read from the files
 * filled both ways (`settingsPairs`). Writes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { settingsMerged } from 'objects';
import type { SettingValue } from '../../contracts/setting-value.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { programsOf } from '../factory/applied/applied.store.ts';
import { renderedAt, renderedOrNot, setsOf, type RenderedAt } from '../factory/applied/applied.verb.ts';
import { filedFactory } from '../factory/door/factories.store.ts';
import { workedOn, type Factory } from '../factory/factory.ts';
import { offered } from '../factory/object/hire.verb.ts';
import { stepFiles, stepFilled } from '../folder/folder.ts';
import { BUILTIN_WORKFLOWS, BUILTIN_WORKFLOW_NAMES, workflowDirAt, workflowNeedsRead, workflowSettings } from '../folder/folder.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { settingChange, type SettingDeclaration, type SettingsDeclared, type SettingsHeld } from '../setting/setting.ts';
import { WorkflowError } from '../step/step.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { factoryDraftIn } from '../workflows/workflows.verb.ts';
import { settingsPairs, type SettingsFilled } from './settings-access.ts';

/** The settings a proposal of a Factory names: each its value, or null to take the held one off, so its default is read again. */
export type SettingsSent = Readonly<Record<string, SettingValue | null>>;

/** Where the settings of a factory are declared: by name, and the words that say, of a name that is not, where and what to do instead. */
type Declarations = { readonly declared: SettingsDeclared; readonly undeclared: (key: string) => string };

/** The refusal of a change of the settings of the factory `name`, at the setting `key` where one is at fault. */
const refused = (
  name: string,
  message: string,
  key?: string,
  reason: 'FieldValueNotFound' | 'FieldValueInvalid' | 'FieldValueRequired' = 'FieldValueInvalid',
) =>
  new Invalid({
    message: `Factory ${name}: ${message}`,
    details: {
      kind: 'Proposal',
      causes: [{ reason, field: `spec.objects[Factory/${name}].spec.settings${key === undefined ? '' : `.${key}`}` }],
    },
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
 */
const declarationsOf = (factory: Factory, render: RenderedAt | undefined, dirs: ReadonlyMap<string, string>) => {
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

/** Each setting `asked` judged by its declaration (`settingChange`), the first refused naming its fix. */
const eachJudged = (name: string, { declared, undeclared }: Declarations, asked: SettingsSent) => {
  for (const [key, value] of Object.entries(asked)) {
    const own = Object.hasOwn(declared, key) ? declared[key] : undefined;
    const change = settingChange(own, value);
    if (change.kind !== 'refused') continue;
    if (change.reason === 'undeclared')
      return Effect.fail(refused(name, `${key} is no setting of it: ${undeclared(key)}.`, key, 'FieldValueNotFound'));
    if (change.reason === 'mistyped')
      return Effect.fail(
        refused(name, `${key} is declared as a ${own?.type}, and ${JSON.stringify(value)} is a ${typeof value}: give a ${own?.type}.`, key),
      );
    return Effect.fail(
      refused(
        name,
        `${key} has no default, so its value cannot be taken off: give it a ${own?.type}, or declare a default for it first.`,
        key,
        'FieldValueRequired',
      ),
    );
  }
  return Effect.void;
};

/** The template of `factory` rendered with `settings`, as the controller renders it, or why it does not. */
const renderWith = (template: NonNullable<Factory['template']>, settings: SettingsHeld) =>
  renderedOrNot(renderedAt(template, setsOf(settings), undefined, template.addOns));

/**
 * The step files of the workflow `workflow` in `dir`, each filled with `settings`, by `<workflow>/<step>`; one that does not fill left
 * out.
 */
const stepsFilled = (workflow: string, dir: string, settings: SettingsHeld, repository: boolean) => {
  const declared = workflowSettings(dir);
  return stepFiles(fs.readdirSync(dir)).flatMap((file) => {
    const step = path.basename(file, '.md');
    try {
      const text = stepFilled(step, fs.readFileSync(path.join(dir, file), 'utf8'), declared, settings, { repository });
      return [[`${workflow}/${step}`, text] as const];
    } catch (err) {
      if (err instanceof WorkflowError) return [];
      throw err;
    }
  });
};

/** The command that checks each machine need the page of the workflow `workflow` in `dir` declares, by `<workflow>/<need>`. */
const needsFilled = (workflow: string, dir: string, settings: SettingsHeld) =>
  workflowNeedsRead(dir, settings).needs.map(({ name, check }) => [`${workflow}/${name}`, check] as const);

/** A render as `settingsPairs` reads it. */
const renderOf = (render: RenderedAt) => ({ entries: render.entries, programs: programsOf(render.entries), hires: render.hires });

/**
 * The change `asked` of the settings of the factory `name`, judged against the factory as it is: the settings it will hold, each name
 * asked set or taken off and every other kept, and the access of each step and file they fill otherwise. Refused `Invalid`, its cause the
 * setting at fault: a name the factory does not declare, a value of another type, a value taken off a setting with no default, settings
 * the template does not render with, and settings a workflow that loads now would not load with.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param asked The settings the proposal names, each with its value or null.
 */
export const settingsAsked = Effect.fn('settingsAsked')(
  function* (home: string, name: string, asked: SettingsSent) {
    const factory = yield* filedFactory(name, 'upgrade');
    const { template } = factory;
    const held = factory.settings ?? {};
    const keys = Object.keys(asked);
    const only = keys.length === 1 ? keys[0] : undefined;
    const repo = workedOn(factory)[0];
    const dirs = new Map(yield* offered({ name, hires: factory.hires, workflows: factory.workflows, tree: factory.tree, repo }, home));
    for (const builtin of BUILTIN_WORKFLOW_NAMES)
      if (factory.workflows.includes(builtin) && !dirs.has(builtin)) dirs.set(builtin, path.join(BUILTIN_WORKFLOWS, builtin));

    const now = template === undefined ? undefined : yield* renderWith(template, held);
    const render = now === undefined || 'problems' in now || now.version !== template?.version ? undefined : now;
    yield* eachJudged(name, declarationsOf(factory, render, dirs), asked);
    const settings: SettingsHeld = settingsMerged(held, asked);

    const then = template === undefined || render === undefined ? undefined : yield* renderWith(template, settings);
    if (then !== undefined && 'problems' in then)
      return yield* Effect.fail(
        refused(name, `its template does not render with the settings asked, so give others:\n${then.problems.join('\n')}`, only),
      );

    const { workflows } = yield* WorkflowDoor;
    for (const [workflow, dir] of dirs) {
      const { places, fills } = factoryDraftIn(home, factory, workflow, repo);
      const loads = (values: SettingsHeld) => Effect.result(workflows.read(workflowDirAt(dir), places, { ...fills, settings: values }));
      const after = yield* loads(settings);
      if (after._tag === 'Failure' && (yield* loads(held))._tag === 'Success')
        return yield* Effect.fail(
          refused(name, `the workflow ${workflow} would not load with the settings asked, so give others: ${after.failure.message}`, only),
        );
    }

    const repository = repo !== undefined;
    const filled = (values: SettingsHeld, rendered: RenderedAt | undefined) =>
      ({
        steps: new Map([...dirs].flatMap(([workflow, dir]) => stepsFilled(workflow, dir, values, repository))),
        needs: new Map([...dirs].flatMap(([workflow, dir]) => needsFilled(workflow, dir, values))),
        render: rendered === undefined ? undefined : renderOf(rendered),
      }) satisfies SettingsFilled;
    return { settings, access: settingsPairs(filled(held, render), filled(settings, then)) };
  },
  (judged, home) => Effect.provideService(judged, StoreRoot, home),
);
