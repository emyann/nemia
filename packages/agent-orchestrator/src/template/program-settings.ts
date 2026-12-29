/**
 * The settings a program names to read as it runs (`settings:` of `programs/<name>/program.yaml`), and why one is refused, as the template
 * is checked (`programRefusals`, programs.ts): nothing declares it, so the program would find no value for it. Pure.
 */

/** One program's declaration as its document says it. */
type SettingsNamed = { readonly name: string; readonly settings: unknown };

/**
 * Why each setting a program names is refused, at its place in the program's spec.
 * @param declares Whether the template declares a setting of that name.
 */
export const settingsRefused = ({ name, settings }: SettingsNamed, declares: (setting: string) => boolean) =>
  (Array.isArray(settings) ? (settings as unknown[]) : []).flatMap((setting, i) =>
    typeof setting !== 'string' || declares(setting)
      ? []
      : [
          {
            at: ['settings', i] satisfies (string | number)[],
            message: `the program ${name} reads the setting ${setting}, which nemia.yaml's spec.settings does not declare: declare it there (its type, its description and a default), or remove it from \`settings:\`.`,
          },
        ],
  );
