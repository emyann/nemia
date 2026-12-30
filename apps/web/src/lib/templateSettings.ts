/**
 * What the form that creates a factory asks of a template's settings, off `Template.spec.settings` as the api serves it: where each is
 * drawn (`settingFieldOf`), the `--set` word each field sends (`setWordOf`) and the value such a word gives a field (`wordGivenOf`),
 * proved by `contracts/template-settings.contract.ts`; each of a template's settings as the form reads it (`settingReadsOf`), the words a
 * form sends (`setsOf`), and what a way out's words do to it: the fields once they are laid over them (`valuesWith`), and those no field
 * can hold (`fieldlessOf`). Pure: the drawing is components/factory/TemplateSettings.tsx.
 */
import type { TemplateSetting } from 'objects';
import type { SettingFieldOf, TemplateSettingRead, SetWordOf, WordGivenOf } from '../../contracts/template-settings.contract.ts';

export type { TemplateSettingRead } from '../../contracts/template-settings.contract.ts';

/**
 * Where a setting is drawn: nowhere where a volume sets it, open where the template asks it or it has no default, else folded.
 * @param setting The setting as the form reads it.
 */
export const settingFieldOf: SettingFieldOf = (setting) => {
  if (setting.follows) return 'none';
  return setting.ask || setting.defaultWord === null ? 'asked' : 'more';
};

/**
 * The `--set` word a field sends: none where a volume sets it, it is blank or at its default, else `<name>=<value>`.
 * @param setting The setting as the form reads it.
 * @param given The field's value as text, a switch's `true` or `false`.
 */
export const setWordOf: SetWordOf = (setting, given) => {
  if (setting.follows || given === '' || given === setting.defaultWord) return null;
  return setting.name + '=' + given;
};

/**
 * The setting `name` as the form reads it: whether the template asks it, whether a volume sets it, and its default as a field writes it.
 * @param name The setting's name.
 * @param setting The setting as the template declares it.
 */
const settingReadOf = (name: string, setting: TemplateSetting) =>
  ({
    name,
    type: setting.type,
    ask: setting.ask === true,
    follows: setting.whenOrigin !== undefined,
    defaultWord: setting.default === undefined ? null : String(setting.default),
  }) satisfies TemplateSettingRead;

/**
 * Each of a template's settings as the form reads it, in the order the template declares them.
 * @param settings The template's settings, by name.
 */
export const settingReadsOf = (settings: Readonly<Record<string, TemplateSetting>>) =>
  Object.entries(settings).map(([name, setting]) => settingReadOf(name, setting));

/**
 * The value a field starts at: its default as a field writes it, else `false` for a switch and nothing for any other field.
 * @param read The setting as the form reads it.
 */
export const startWordOf = (read: TemplateSettingRead) => read.defaultWord ?? (read.type === 'boolean' ? 'false' : '');

/**
 * The `--set` words a form sends, in the order the template declares its settings: the word `setWordOf` gives each declared
 * setting's field, a field not given taken at its start; a key no setting declares never sends one.
 * @param reads The template's settings as the form reads them.
 * @param given Each field's value as text, by the setting's name.
 */
export const setsOf = (reads: readonly TemplateSettingRead[], given: Readonly<Record<string, string>>) =>
  reads.flatMap((read) => {
    const word = setWordOf(read, given[read.name] ?? startWordOf(read));
    return word === null ? [] : [word];
  });

/**
 * The value the `--set` word `set` gives the setting `name`: all that follows its first `=`; null where it is another setting's or gives
 * none.
 * @param name The setting's name.
 * @param set A `--set` word, `<name>=<value>`.
 * @public tsverify proves it through this export.
 */
export const wordGivenOf: WordGivenOf = (name, set) => (set.startsWith(name + '=') ? set.slice(name.length + 1) : null);

/**
 * The fields' values with the `--set` words `sets` laid over them, the last word of a setting winning; a word of no declared setting is
 * left out.
 * @param reads The template's settings as the form reads them.
 * @param values Each field's value as text, by the setting's name.
 * @param sets The `--set` words, as a way out of a refusal gives them.
 */
export const valuesWith = (reads: readonly TemplateSettingRead[], values: Readonly<Record<string, string>>, sets: readonly string[]) => ({
  ...values,
  ...Object.fromEntries(
    reads.flatMap(({ name }) =>
      sets.flatMap((set) => {
        const word = wordGivenOf(name, set);
        return word === null ? [] : [[name, word] as const];
      }),
    ),
  ),
});

/**
 * The `--set` words no field of the form holds, as they were given: of a setting drawn nowhere, or of one the template does not declare.
 * @param reads The template's settings as the form reads them.
 * @param sets The `--set` words, as a way out of a refusal gives them.
 */
export const fieldlessOf = (reads: readonly TemplateSettingRead[], sets: readonly string[]) =>
  sets.filter((set) => !reads.some((read) => settingFieldOf(read) !== 'none' && wordGivenOf(read.name, set) !== null));
