/**
 * A template's settings given values: each `--set <key>=<value>` read against the settings the template declares (its manifest's and its
 * workflows' pages') and those the workflows a factory offers beside it do, the template's first (`settingRendered`), typed as declared, a
 * default of the template's filling a value not given (`resolveSettings`); and each `${{ settings.<name> }}` inside a string of a
 * document the manifest names written with its value (`substitute`). A shell's `$VAR` and `${VAR}` are no expression, and stay as they
 * are. Pure.
 */
import { isMap } from '../../template/index.ts';
import { listedWords, settingsWritten, settingValue, type SettingDeclaration, type SettingsDeclared } from '../../setting/setting.ts';
import type { SettingRenderedOf } from '../../../contracts/setting-render.contract.ts';
import type { SettingFollowedOf } from '../../../contracts/add-on-renames.contract.ts';

/** A setting's value: a string, a number or a boolean, as its declaration types it. */
type SettingValue = string | number | boolean;

/** Every declared setting, by name, with its value. */
export type Settings = Readonly<Record<string, SettingValue>>;

/**
 * What a render makes of one setting, proved by contracts/setting-render.contract.ts.
 * @param template What the template declares of it, where it does.
 * @param offered What a workflow the factory offers beside the template's own declares of it, where one does.
 * @param given How a value reached the render: asked for by name, carried over as the factory holds it, or none.
 */
export const settingRendered: SettingRenderedOf = (template, offered, given) => {
  if (given === 'none') {
    if (template === undefined) return { kind: 'left' };
    return template.default === undefined ? { kind: 'refused', reason: 'unset' } : { kind: 'default', value: template.default };
  }
  const declared = template ?? offered;
  if (declared !== undefined) return { kind: 'typed', type: declared.type };
  return given === 'set' ? { kind: 'refused', reason: 'undeclared' } : { kind: 'dropped' };
};

/**
 * What an upgrade does of a setting that gave way to another: whether the rename is followed, and the value the new one is then held at.
 * @param held What the factory holds of the settings the rename names, each null where it holds none.
 * @param heldMajor The major of the add-on's version the factory holds.
 * @param rename The rename, as the add-on's new version declares it.
 */
export const settingFollowed: SettingFollowedOf = (held, heldMajor, rename) => {
  if (held.from === null || !(rename.major > heldMajor)) return { followed: false, gives: null };
  if (held.to !== null || (rename.whenValue !== null && held.from !== rename.whenValue)) return { followed: true, gives: null };
  return { followed: true, gives: rename.valueOf === null ? held.from : held.valueOf };
};

/**
 * A setting refused, as facts: its key, why, its type and description where it is declared, the values it lists where it lists any, the
 * word that gave it where one did (`<key>=<value>`), the settings declared where it is none of them, what is wrong with it (`message`), and
 * what to do of it in words, for a reader that is offered no fix (`way`).
 */
export type SettingRefused = {
  readonly key: string;
  readonly why: 'Unset' | 'Mistyped' | 'Unlisted' | 'Undeclared' | 'Malformed';
  readonly type?: SettingDeclaration['type'];
  readonly values?: readonly string[];
  readonly description?: string;
  readonly word?: string;
  readonly declared?: readonly string[];
  readonly message: string;
  readonly way: string;
};

/**
 * What is wrong with a setting and what to do of it, in words alone.
 * @param refused The setting refused.
 */
export const settingWords = (refused: SettingRefused) => (refused.way === '' ? refused.message : `${refused.message} ${refused.way}`);

/** The cause each refusal of a setting is refused as, by why. */
const SETTING_CAUSES = {
  Unset: 'FieldValueRequired',
  Mistyped: 'FieldValueInvalid',
  Unlisted: 'FieldValueNotSupported',
  Undeclared: 'FieldValueNotFound',
  Malformed: 'FieldValueInvalid',
} as const satisfies Record<SettingRefused['why'], string>;

/**
 * The causes of a write refused for its settings, one each, at the setting's own key.
 * @param refused The settings refused.
 */
export const settingCauses = (refused: readonly SettingRefused[]) =>
  refused.map(({ key, why, message }) => ({ reason: SETTING_CAUSES[why], field: key === '' ? 'settings' : `settings.${key}`, message }));

/** The value `given` as the setting `name`, declared as `declared`, takes it, or why it does not read as one. */
function typed(name: string, declared: SettingDeclaration, given: string) {
  const { type, oneOf } = declared;
  const word = `${name}=${given}`;
  const mistyped = (message: string, way: string) =>
    ({ refused: { key: name, why: 'Mistyped', type, word, message: `${word}: ${message}`, way } }) satisfies { refused: SettingRefused };
  if (type === 'number') {
    const n = Number(given);
    if (given.trim() === '' || !Number.isFinite(n))
      return mistyped(`${name} is a number, and ${given || 'nothing'} is none.`, `Give a number: --set ${name}=<number>.`);
    return { value: n };
  }
  if (type === 'boolean') {
    if (given === 'true' || given === 'false') return { value: given === 'true' };
    return mistyped(
      `${name} is a boolean, true or false, and ${given || 'nothing'} is neither.`,
      `Give --set ${name}=true or --set ${name}=false.`,
    );
  }
  const read = settingValue(declared, given);
  if (oneOf === undefined || read.kind === 'value') return { value: given };
  const values = oneOf.map((choice) => choice.const);
  return {
    refused: {
      key: name,
      why: 'Unlisted',
      type,
      values,
      word,
      message: `${word}: ${name} is ${listedWords(oneOf)}, and ${given || 'nothing'} is none of them.`,
      way: `Give one: --set ${name}=${values[0]}.`,
    } satisfies SettingRefused,
  };
}

/** What the template and the workflows offered beside it each declare of a setting: what `settingRendered` decides by. */
type Sources = { readonly declared: SettingsDeclared; readonly offered: SettingsDeclared };

/** What the render makes of the setting `name`, a value of it having reached the render as `given`. */
const renderedOf = ({ declared, offered }: Sources, name: string, given: Parameters<SettingRenderedOf>[2]) =>
  settingRendered(
    Object.hasOwn(declared, name) ? declared[name] : undefined,
    Object.hasOwn(offered, name) ? offered[name] : undefined,
    given,
  );

/** The names of the settings `sources` declare, in order. */
const declaredNames = ({ declared, offered }: Sources) => [...new Set([...Object.keys(declared), ...Object.keys(offered)])].sort();

/** A setting neither the template nor a workflow offered declares, refused: told as gone where the template lists it in `removed`. */
const undeclared = (sources: Sources, key: string, word: string, removed: readonly string[]) => {
  const names = declaredNames(sources);
  const off = `take ${key} off the factory's settings`;
  if (removed.includes(key))
    return {
      key,
      why: 'Undeclared',
      word,
      declared: names,
      message: `${word}: the setting ${key} is gone, removed by the template, and nothing reads it.`,
      way: `Leave --set ${key} out, or ${off}.`,
    } satisfies SettingRefused;
  return {
    key,
    why: 'Undeclared',
    word,
    declared: names,
    message: `${word}: neither the template nor a workflow the factory offers declares a setting ${key}; ${names.length ? `those declared are ${names.join(', ')}` : 'none is declared'}.`,
    way: names.length ? `Name one of them, or ${off}.` : `So ${off}.`,
  } satisfies SettingRefused;
};

/**
 * The value each `--set <key>=<value>` of `sets` gives a key `sources` declare, the last winning; a `--set` refused into `refusals`, one
 * the template lists in `removed` told so.
 */
function givenOf(sources: Sources, sets: readonly string[], removed: readonly string[], refusals: SettingRefused[]) {
  const given = new Map<string, string>();
  for (const set of sets) {
    const at = set.indexOf('=');
    const key = set.slice(0, at);
    if (at <= 0) refusals.push({ key: '', why: 'Malformed', word: set, message: `${set}: a setting is given as <key>=<value>.`, way: '' });
    else if (renderedOf(sources, key, 'set').kind === 'refused') refusals.push(undeclared(sources, key, set, removed));
    else given.set(key, set.slice(at + 1));
  }
  return given;
}

/** The refusal of the setting `name`, declared as `own` with no default, which nothing gives a value. */
function unset(name: string, own: SettingDeclaration | undefined) {
  const { type, description = '' } = own ?? {};
  return {
    key: name,
    why: 'Unset',
    ...(type === undefined ? {} : { type }),
    description,
    message: `${name} has no default, and no value is given (${description}).`,
    way: `Add --set ${name}=<${type}>.`,
  } satisfies SettingRefused;
}

/**
 * The value of every setting `declared`, from `sets` (each `<key>=<value>`, the last of a key winning) or its default, and of each one
 * `offered` alone that `sets` gives: one of those nobody gives is absent, the workflow's to default. Refused, each by name, every one at
 * once: a `--set` with no `=`, a key neither declares, a number or a boolean that does not read as one, a value none of those the setting
 * lists, and a setting of the template with no default that no `--set` gives.
 * @param declared The settings the template declares, by name.
 * @param sets The `--set` words given, each `<key>=<value>`.
 * @param offered The settings the workflows the factory offers beside the template's own declare, by name.
 * @param removed The settings the template says it removed (`spec.upgrade.removedSettings`): a `--set` of one is told it is gone.
 */
export function resolveSettings(
  declared: SettingsDeclared,
  sets: readonly string[],
  offered: SettingsDeclared,
  removed: readonly string[] = [],
) {
  const refusals: SettingRefused[] = [];
  const sources = { declared, offered } satisfies Sources;
  const given = givenOf(sources, sets, removed, refusals);
  const resolved: Record<string, SettingValue> = {};
  for (const name of [...new Set([...Object.keys(declared), ...given.keys()])].sort((a, b) => a.localeCompare(b))) {
    const written = given.get(name);
    const made = renderedOf(sources, name, written === undefined ? 'none' : 'set');
    if (made.kind === 'default') resolved[name] = made.value;
    else if (made.kind === 'refused') refusals.push(unset(name, declared[name]));
    else if (made.kind === 'typed' && written !== undefined) {
      const own = Object.hasOwn(declared, name) ? declared[name] : offered[name];
      const read = typed(name, own ?? { type: made.type, description: '' }, written);
      if (read.refused !== undefined) refusals.push(read.refused);
      else resolved[name] = read.value;
    }
  }
  return { settings: resolved, refusals };
}

/**
 * A factory's `held` settings as the `--set` words of a render, followed by `sets`, so a `--set` of the same key wins (`givenOf`); and
 * the held keys neither the template nor an offered workflow declares, sorted, which the words leave out. A key of `sets` is not
 * filtered: one neither declares is refused by `resolveSettings`, never dropped.
 * @param declared The settings the template declares, by name.
 * @param held The factory's own settings, by name.
 * @param sets The `--set` words given, each `<key>=<value>`, which follow the held ones.
 * @param offered The settings the workflows the factory offers beside the template's own declare, by name.
 */
export function overlaid(declared: SettingsDeclared, held: Settings, sets: readonly string[], offered: SettingsDeclared) {
  const isDropped = (key: string) => renderedOf({ declared, offered }, key, 'held').kind === 'dropped';
  const kept = Object.entries(held).filter(([key]) => !isDropped(key));
  return { sets: [...kept.map(([key, value]) => `${key}=${String(value)}`), ...sets], dropped: Object.keys(held).filter(isDropped).sort() };
}

/**
 * `value`, a document's data, with each `${{ settings.<name> }}` inside a string, at any depth, written with the value `held` gives, or
 * the default `declared` holds. Refused: a name `declared` lacks, naming the manifest's key to declare it under.
 * @param value The value read from a template's file: a string, a list, a map or a scalar.
 * @param declared The settings the manifest declares, by name.
 * @param held The settings' values, by name.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function substitute(value: unknown, declared: Readonly<Record<string, SettingDeclaration>>, held: Settings): unknown {
  if (typeof value === 'string') return settingsWritten(value, declared, held, "nemia.yaml's spec.settings");
  if (Array.isArray(value)) return value.map((v) => substitute(v, declared, held));
  if (isMap(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v, declared, held)]));
  return value;
}
