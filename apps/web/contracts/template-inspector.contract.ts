/**
 * What the Template tab of a factory's settings works out of the template the factory applied (apps/web,
 * src/lib/template-inspector/templateInspector.ts):
 * its settings as the Settings view lists them (`settingsShown`), and who does each step, the factory's hire beside the template's
 * (`hiresOf`). The owner's canvas of 11 Dec ("Nemia Factory Settings", boards 2 to 2d): "N of M changed", a Changed/All switch that is
 * gone when nothing changed, the settings under the groups the template names in the order it first names them, the ungrouped after, a
 * template with no groups read as a flat list; and a YOURS mark where the factory hires another agent than the template does.
 * Nothing here knows a template's names: a group is the word the template wrote.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A setting as the view reads it, in the order the template declares it: its name, the group the template names for it (null for
 * none), the factory's value as text (null where the factory holds none, so the default holds) and the default as text (null where the
 * template declares none).
 */
export type SettingRead = {
  readonly name: string;
  readonly group: string | null;
  readonly value: string | null;
  readonly fallback: string | null;
};

/** Which settings the switch asks for: the changed ones, or all. */
export type SettingsShow = 'changed' | 'all';

/**
 * One heading of the list: the group's word (null for the settings of no group), the names shown under it, and how many of its settings
 * are at their default.
 */
export type SettingsGroup = { readonly group: string | null; readonly names: readonly string[]; readonly atDefault: number };

/** The list: how many settings the template declares, how many the factory changed, and the groups shown, in order. */
export type SettingsShownList = { readonly total: number; readonly changed: number; readonly groups: readonly SettingsGroup[] };

/** Whether the factory changed `s`: it holds a value, and the value is not the default. */
const isChanged = (s: SettingRead) => s.value !== null && s.value !== s.fallback;

/** Whether the setting `s` is shown, under its own group. */
const shownIn = (out: SettingsShownList, s: SettingRead) => out.groups.some((g) => g.group === s.group && g.names.includes(s.name));

/** Whether no setting before the place `i` in `settings` has the name `name`: the setting at `i` is the first of that name. */
const firstNamed = (settings: readonly SettingRead[], i: number, name: string) => settings.every((t, j) => j >= i || t.name !== name);

/** Whether the template names the group `group` for some setting. */
const named = (settings: readonly SettingRead[], group: string | null) => settings.some((s) => s.group === group);

/**
 * Whether the template first names the group `a` before it first names `b`, the place a missing group has (-1) coming first: `b` is
 * named, and `a` is not, or a setting of `a` stands before every setting of `b`.
 */
const groupFirstBefore = (settings: readonly SettingRead[], a: string | null, b: string | null) =>
  named(settings, b) && (!named(settings, a) || settings.some((s, j) => s.group === a && settings.every((t, k) => t.group !== b || j < k)));

/**
 * Whether the setting called `a` stands before the one called `b` in the template's order, a missing name's place (-1) coming first:
 * `b` is there, and `a` is not, or a setting called `a` stands before one called `b`.
 */
const settingBefore = (settings: readonly SettingRead[], a: string, b: string) =>
  settings.some((s) => s.name === b) &&
  (!settings.some((s) => s.name === a) || settings.some((s, j) => s.name === a && settings.some((t, k) => t.name === b && j < k)));

const settingsShownSpec = spec<(settings: readonly SettingRead[], show: SettingsShow) => SettingsShownList>({
  requires: ({ input: [settings] }) => settings.every((s, i) => firstNamed(settings, i, s.name)),
  ensures: {
    totalIsEveryDeclared: {
      description: 'M is every setting the template declares',
      condition: ({ input: [settings], output }) => output.total === settings.length,
    },
    changedIsCounted: {
      description: 'N is every setting the factory holds a value for that is not its default',
      condition: ({ input: [settings], output }) => output.changed === settings.filter(isChanged).length,
    },
    changedShowsTheChanged: {
      description: 'Asked for the changed, where some setting changed, exactly the changed settings are shown',
      condition: ({ input: [settings, show], output }) =>
        show === 'changed' && settings.some(isChanged) ? settings.every((s) => shownIn(output, s) === isChanged(s)) : true,
    },
    allShowsEvery: {
      description: 'Asked for all, or where nothing changed (the switch is gone), every setting is shown',
      condition: ({ input: [settings, show], output }) =>
        show === 'all' || !settings.some(isChanged) ? settings.every((s) => shownIn(output, s)) : true,
    },
    eachUnderItsGroup: {
      description: 'A name shown under a heading is a setting the template puts in that group',
      condition: ({ input: [settings], output }) =>
        output.groups.every((g) => g.names.every((n) => settings.some((s) => s.name === n && s.group === g.group))),
    },
    noEmptyHeading: {
      description: 'A heading shows at least one setting',
      condition: ({ output }) => output.groups.every((g) => g.names.length > 0),
    },
    eachHeadingOnce: {
      description: 'A group is one heading',
      condition: ({ output }) => output.groups.every((g, i) => output.groups.every((h, j) => h.group !== g.group || j >= i)),
    },
    groupsInFirstNamedOrder: {
      description: 'The groups come in the order the template first names each',
      condition: ({ input: [settings], output }) =>
        output.groups.every((g, i) => {
          const before = output.groups.at(i - 1);
          return i === 0 || before === undefined || g.group === null || groupFirstBefore(settings, before.group, g.group);
        }),
    },
    ungroupedLast: {
      description: 'The settings of no group come after every group',
      condition: ({ output }) => output.groups.every((g, i) => g.group !== null || i === output.groups.length - 1),
    },
    namesInTemplateOrder: {
      description: "Under a heading, the settings come in the template's order",
      condition: ({ input: [settings], output }) =>
        output.groups.every((g) =>
          g.names.every((n, i) => {
            const before = g.names.at(i - 1);
            return i === 0 || before === undefined || settingBefore(settings, before, n);
          }),
        ),
    },
    atDefaultCounted: {
      description: "A heading's count at default is every setting of its group the factory left at its default",
      condition: ({ input: [settings], output }) =>
        output.groups.every((g) => g.atDefault === settings.filter((s) => s.group === g.group && !isChanged(s)).length),
    },
    flatWithoutGroups: {
      description: 'A template that names no group reads as one flat list, under no heading',
      condition: ({ input: [settings], output }) =>
        settings.every((s) => s.group === null) ? output.groups.every((g) => g.group === null) && output.groups.length <= 1 : true,
    },
  },
});

/** `settingsShown`'s type, which src/lib/templateInspector.ts takes. */
export type SettingsShown = Implementation<typeof settingsShownSpec>;

/** A hire: the step, as `<workflow>/<step>`, and the agent that does it. */
export type HireRead = { readonly at: string; readonly agent: string };

/**
 * Who does a step: the agent that does it, the one the template hires (null where it hires none), and whether the factory's own hire
 * differs.
 */
export type HireRow = { readonly at: string; readonly agent: string; readonly template: string | null; readonly yours: boolean };

/** The agent `hires` names for the step `at`, null where it names none. */
const agentIn = (hires: readonly HireRead[], at: string) => hires.find((h) => h.at === at)?.agent ?? null;

/** Whether `hires` hires into the step `at`. */
const hiresInto = (hires: readonly HireRead[], at: string) => hires.some((h) => h.at === at);

/** Whether no hire before the place `i` in `hires` is of the step `at`: the hire at `i` is the first of that step. */
const firstHire = (hires: readonly HireRead[], i: number, at: string) => hires.every((g, j) => j >= i || g.at !== at);

/**
 * Whether the step `a` stands before the step `b` in `hires`, a missing step's place (-1) coming first: `b` is there, and `a` is
 * not, or a hire of `a` stands before one of `b`.
 */
const hireBefore = (hires: readonly HireRead[], a: string, b: string) =>
  hiresInto(hires, b) && (!hiresInto(hires, a) || hires.some((g, j) => g.at === a && hires.some((h, k) => h.at === b && j < k)));

const hiresOfSpec = spec<(template: readonly HireRead[], factory: readonly HireRead[]) => readonly HireRow[]>({
  requires: ({ input: [template, factory] }) =>
    template.every((h, i) => firstHire(template, i, h.at)) && factory.every((h, i) => firstHire(factory, i, h.at)),
  ensures: {
    everyStepOnce: {
      description: 'Every step either the template or the factory hires into is one row',
      condition: ({ input: [template, factory], output }) =>
        [...template, ...factory].every((h) => output.some((r) => r.at === h.at)) &&
        output.every((r, i) => output.every((q, j) => i === j || q.at !== r.at)),
    },
    noOtherStep: {
      description: 'A row is a step the template or the factory hires into',
      condition: ({ input: [template, factory], output }) => output.every((r) => hiresInto(template, r.at) || hiresInto(factory, r.at)),
    },
    theFactoryDoesIt: {
      description: "The factory's hire does the step where it names one, the template's otherwise",
      condition: ({ input: [template, factory], output }) =>
        output.every((r) => r.agent === (agentIn(factory, r.at) ?? agentIn(template, r.at))),
    },
    theTemplatesHireKept: {
      description: 'Each row keeps the agent the template hires, null where it hires none',
      condition: ({ input: [template], output }) => output.every((r) => r.template === agentIn(template, r.at)),
    },
    yoursExactlyWhereItDiffers: {
      description: 'A row is yours exactly where the factory hires another agent than the template does',
      condition: ({ input: [, factory], output }) =>
        output.every((r) => r.yours === (agentIn(factory, r.at) !== null && agentIn(factory, r.at) !== r.template)),
    },
    templateOrderFirst: {
      description: "The template's steps come first, in its order, then the factory's own, in its order",
      condition: ({ input: [template, factory], output }) =>
        output.every((r, i) => {
          const before = output.at(i - 1);
          if (i === 0 || before === undefined) return true;
          if (hiresInto(template, r.at)) return hiresInto(template, before.at) && hireBefore(template, before.at, r.at);
          return hiresInto(template, before.at) || hireBefore(factory, before.at, r.at);
        }),
    },
  },
});

/** `hiresOf`'s type, which src/lib/templateInspector.ts takes. */
export type HiresOf = Implementation<typeof hiresOfSpec>;

/**
 * Whether the row `r` names who does its step as `template` and `factory` hire: the factory's hire, the template's, and yours where
 * they differ.
 */
const rowHolds = (template: readonly HireRead[], factory: readonly HireRead[], r: HireRow) =>
  r.agent === (agentIn(factory, r.at) ?? agentIn(template, r.at)) &&
  r.template === agentIn(template, r.at) &&
  r.yours === (agentIn(factory, r.at) !== null && agentIn(factory, r.at) !== r.template);

/** Whether `template` and `factory` each hire into a step once. */
const hiredOnce = (template: readonly HireRead[], factory: readonly HireRead[]) =>
  template.every((h, i) => firstHire(template, i, h.at)) && factory.every((h, i) => firstHire(factory, i, h.at));

const templateRowsSpec = spec<(template: readonly HireRead[], factory: readonly HireRead[]) => readonly HireRow[]>({
  requires: ({ input: [template, factory] }) => hiredOnce(template, factory),
  ensures: {
    everyTemplateStep: {
      description: 'Every step the template hires into is a row',
      condition: ({ input: [template], output }) => template.every((h) => output.some((r) => r.at === h.at)),
    },
    onlyTemplateSteps: {
      description: 'A row is a step the template hires into',
      condition: ({ input: [template], output }) => output.every((r) => hiresInto(template, r.at)),
    },
    eachOnce: {
      description: 'A step is one row',
      condition: ({ output }) => output.every((r, i) => output.every((q, j) => i === j || q.at !== r.at)),
    },
    inTheTemplatesOrder: {
      description: "The rows come in the template's order",
      condition: ({ input: [template], output }) =>
        output.every((r, i) => {
          const before = output.at(i - 1);
          return i === 0 || before === undefined || hireBefore(template, before.at, r.at);
        }),
    },
    eachRowHolds: {
      description: 'Each row names who does its step as the template and the factory hire',
      condition: ({ input: [template, factory], output }) => output.every((r) => rowHolds(template, factory, r)),
    },
  },
});

/** The rows of the steps the template hires into, which `hiresOf` puts first: its own part, proved apart so its laws stay small. */
export type TemplateRows = Implementation<typeof templateRowsSpec>;

const ownRowsSpec = spec<(template: readonly HireRead[], factory: readonly HireRead[]) => readonly HireRow[]>({
  requires: ({ input: [template, factory] }) => hiredOnce(template, factory),
  ensures: {
    everyOwnStep: {
      description: 'Every step the factory hires into and the template does not is a row',
      condition: ({ input: [template, factory], output }) =>
        factory.every((f) => hiresInto(template, f.at) || output.some((r) => r.at === f.at)),
    },
    onlyOwnSteps: {
      description: 'A row is a step the factory hires into and the template does not',
      condition: ({ input: [template, factory], output }) => output.every((r) => hiresInto(factory, r.at) && !hiresInto(template, r.at)),
    },
    eachOnce: {
      description: 'A step is one row',
      condition: ({ output }) => output.every((r, i) => output.every((q, j) => i === j || q.at !== r.at)),
    },
    inTheFactorysOrder: {
      description: "The rows come in the factory's order",
      condition: ({ input: [, factory], output }) =>
        output.every((r, i) => {
          const before = output.at(i - 1);
          return i === 0 || before === undefined || hireBefore(factory, before.at, r.at);
        }),
    },
    eachRowHolds: {
      description: 'Each row names who does its step as the template and the factory hire',
      condition: ({ input: [template, factory], output }) => output.every((r) => rowHolds(template, factory, r)),
    },
  },
});

/** The rows of the steps only the factory hires into, which `hiresOf` puts last: its own part, proved apart so its laws stay small. */
export type OwnRows = Implementation<typeof ownRowsSpec>;
