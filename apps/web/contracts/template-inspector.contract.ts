/**
 * What the Template tab of a factory's settings works out of the template the factory applied (apps/web, src/lib/templateInspector.ts):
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

/** Where the template first names the group `group`. */
const firstNamed = (settings: readonly SettingRead[], group: string | null) => settings.findIndex((s) => s.group === group);

/** Where the setting `name` stands in the template's order. */
const placeOf = (settings: readonly SettingRead[], name: string) => settings.findIndex((s) => s.name === name);

const settingsShownSpec = spec<(settings: readonly SettingRead[], show: SettingsShow) => SettingsShownList>({
  requires: ({ input: [settings] }) => settings.every((s, i) => placeOf(settings, s.name) === i),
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
      condition: ({ output }) => output.groups.every((g, i) => output.groups.findIndex((h) => h.group === g.group) === i),
    },
    groupsInFirstNamedOrder: {
      description: 'The groups come in the order the template first names each',
      condition: ({ input: [settings], output }) =>
        output.groups.every((g, i) => {
          const before = output.groups.at(i - 1);
          return i === 0 || before === undefined || g.group === null || firstNamed(settings, before.group) < firstNamed(settings, g.group);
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
            return i === 0 || before === undefined || placeOf(settings, before) < placeOf(settings, n);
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

/** Where the step `at` stands in `hires`, -1 where it is not there. */
const placeIn = (hires: readonly HireRead[], at: string) => hires.findIndex((h) => h.at === at);

const hiresOfSpec = spec<(template: readonly HireRead[], factory: readonly HireRead[]) => readonly HireRow[]>({
  requires: ({ input: [template, factory] }) =>
    template.every((h, i) => placeIn(template, h.at) === i) && factory.every((h, i) => placeIn(factory, h.at) === i),
  ensures: {
    everyStepOnce: {
      description: 'Every step either the template or the factory hires into is one row',
      condition: ({ input: [template, factory], output }) =>
        [...template, ...factory].every((h) => output.filter((r) => r.at === h.at).length === 1),
    },
    noOtherStep: {
      description: 'A row is a step the template or the factory hires into',
      condition: ({ input: [template, factory], output }) => output.every((r) => placeIn(template, r.at) >= 0 || placeIn(factory, r.at) >= 0),
    },
    theFactoryDoesIt: {
      description: "The factory's hire does the step where it names one, the template's otherwise",
      condition: ({ input: [template, factory], output }) =>
        output.every((r) => r.agent === (agentIn(factory, r.at) ?? agentIn(template, r.at))),
    },
    theTemplatesHireKept: {
      description: "Each row keeps the agent the template hires, null where it hires none",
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
          const was = placeIn(template, before.at);
          const now = placeIn(template, r.at);
          if (now >= 0) return was >= 0 && was < now;
          return was >= 0 || placeIn(factory, before.at) < placeIn(factory, r.at);
        }),
    },
  },
});

/** `hiresOf`'s type, which src/lib/templateInspector.ts takes. */
export type HiresOf = Implementation<typeof hiresOfSpec>;
