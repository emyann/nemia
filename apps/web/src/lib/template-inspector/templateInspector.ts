/**
 * What the Template tab of a factory's settings works out of the template the factory applied: its settings as the Settings view lists
 * them (`settingsShown`) and who does each step (`hiresOf`), both proved by `contracts/template-inspector.contract.ts`.
 * Pure: the drawing is components/factory/template/.
 */
import type { HiresOf, OwnRows, SettingRead, SettingsShown, TemplateRows } from '../../../contracts/template-inspector.contract.ts';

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
  const firsts = settings.flatMap((s, i) => (s.group !== null && settings.every((t, j) => j >= i || t.group !== s.group) ? [s.group] : []));
  const groups = [...firsts, null].flatMap((group) => {
    const names = settings.flatMap((s) => (s.group === group && (everyOne || isChanged(s)) ? [s.name] : []));
    const atDefault = settings.flatMap((s) => (s.group === group && !isChanged(s) ? [s] : [])).length;
    return names.length > 0 ? [{ group, names, atDefault }] : [];
  });
  return { total: settings.length, changed: settings.filter(isChanged).length, groups };
};

/**
 * The rows of the steps the template hires into, in its order, the factory's hire done where it names one.
 * @param template The hires the template makes.
 * @param factory The hires the factory makes.
 * @public tsverify proves it through this export.
 */
export const templateRows: TemplateRows = (template, factory) =>
  template.map((h) => {
    const own = factory.find((f) => f.at === h.at);
    return { at: h.at, agent: own?.agent ?? h.agent, template: h.agent, yours: own !== undefined && own.agent !== h.agent };
  });

/**
 * The rows of the steps only the factory hires into, in its order.
 * @param template The hires the template makes.
 * @param factory The hires the factory makes.
 * @public tsverify proves it through this export.
 */
export const ownRows: OwnRows = (template, factory) =>
  factory.filter((f) => !template.some((h) => h.at === f.at)).map((f) => ({ at: f.at, agent: f.agent, template: null, yours: true }));

/**
 * Who does each step: the template's steps in its order, then the factory's own, the factory's hire done where it names one.
 * @param template The hires the template makes.
 * @param factory The hires the factory makes.
 * @public tsverify proves it through this export.
 */
export const hiresOf: HiresOf = (template, factory) => [...templateRows(template, factory), ...ownRows(template, factory)];
