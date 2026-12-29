/** The settings a hook is handed: those its program names, read off what the factory serves, each held to its type. Pure. */
import type { FactorySetting } from 'objects';
import type { Settings, SettingTypes } from './types.ts';

/**
 * The value of each setting a program names, the default where the factory holds none; or what is wrong with the first that has none, or
 * one of another type.
 * @param asked The settings the program names, each with its type.
 * @param served The settings the factory serves.
 */
export const settingsFor = (asked: SettingTypes, served: readonly FactorySetting[]) => {
  const values: Record<string, string | number | boolean> = {};
  for (const [name, type] of Object.entries(asked)) {
    const setting = served.find((one) => one.name === name);
    if (setting === undefined) return { wrong: `the factory declares no setting ${name}` } as const;
    const value = setting.value ?? setting.default;
    if (value === null) return { wrong: `the setting ${name} has no value and no default: set it in the factory's settings` } as const;
    if (typeof value !== type) return { wrong: `the setting ${name} is a ${typeof value}, and the program reads a ${type}` } as const;
    values[name] = value;
  }
  return { values: values as Settings<SettingTypes> } as const;
};
