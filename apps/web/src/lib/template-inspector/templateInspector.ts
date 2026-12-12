/**
 * What the Template tab of a factory's settings works out of the template the factory applied: its settings as the Settings view lists
 * them (`settingsShown`) and who does each step (`hiresOf`), both proved by `contracts/template-inspector.contract.ts`.
 * Pure: the drawing is components/factory/template/.
 */
import type { HiresOf, SettingRead, SettingsShown } from '../../../contracts/template-inspector.contract.ts';
import { groupPlace } from './placesIn.ts';

export type { HireRead, HireRow, SettingRead, SettingsShow } from '../../../contracts/template-inspector.contract.ts';

/** Whether the factory changed `s`: it holds a value, and the value is not the default. */
const isChanged = (s: SettingRead) => s.value !== null && s.value !== s.fallback;

/**
 * The settings shown under their headings: the groups in the order the template first names them, the settings of no group last, each
 * heading with the settings it shows in the template's order and how many of its settings are at their default.
 * @param settings The settings, in the order the template declares them.
 * @param show Which settings the switch asks for: the changed ones, or all.
 * @public tsverify proves it through this export.
 */
export const settingsShown: SettingsShown = (settings, show) => {
  const everyOne = show === 'all' || !settings.some(isChanged);
  const named = settings.filter((s, i) => s.group !== null && groupPlace(settings, s.group) === i).map((s) => s.group);
  const groups = [...named, null].map((group) => ({
    group,
    names: settings.filter((s) => s.group === group && (everyOne || isChanged(s))).map((s) => s.name),
    atDefault: settings.filter((s) => s.group === group && !isChanged(s)).length,
  }));
  return { total: settings.length, changed: settings.filter(isChanged).length, groups: groups.filter((g) => g.names.length > 0) };
};

/**
 * Who does each step: the template's steps in its order, then the factory's own, the factory's hire done where it names one.
 * @param template The hires the template makes.
 * @param factory The hires the factory makes.
 * @public tsverify proves it through this export.
 */
export const hiresOf: HiresOf = (template, factory) => [
  ...template.map((h) => {
    const own = factory.find((f) => f.at === h.at);
    return { at: h.at, agent: own?.agent ?? h.agent, template: h.agent, yours: own !== undefined && own.agent !== h.agent };
  }),
  ...factory.filter((f) => !template.some((h) => h.at === f.at)).map((f) => ({ at: f.at, agent: f.agent, template: null, yours: true })),
];
