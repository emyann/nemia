/**
 * A template's settings given values: each `--set <key>=<value>` read against the settings the template declares (its manifest's and its
 * workflows' pages'), typed as declared, a default filling a value not given (`resolveSettings`); and each `${{ settings.<name> }}`
 * inside a string of a document the manifest names written with its value (`substitute`). A shell's `$VAR` and `${VAR}` are no
 * expression, and stay as they are. Pure.
 */
import { isMap } from '../../template/index.ts';
import { settingsWritten, type SettingDeclaration } from '../../setting/setting.ts';

/** A setting's value: a string, a number or a boolean, as its declaration types it. */
type SettingValue = string | number | boolean;

/** Every declared setting, by name, with its value. */
export type Settings = Readonly<Record<string, SettingValue>>;

/** The value `given` as the setting `name` of `type` takes it, or why it does not read as one. */
function typed(name: string, type: SettingDeclaration['type'], given: string) {
  if (type === 'number') {
    const n = Number(given);
    if (given.trim() === '' || !Number.isFinite(n))
      return [`--set ${name}=${given}: ${name} is a number, and ${given || 'nothing'} is none. Give a number: --set ${name}=<number>.`];
    return n;
  }
  if (type === 'boolean') {
    if (given === 'true' || given === 'false') return given === 'true';
    return [
      `--set ${name}=${given}: ${name} is a boolean, true or false, and ${given || 'nothing'} is neither. Give --set ${name}=true or --set ${name}=false.`,
    ];
  }
  return given;
}

/** The declared settings' names, as a refusal lists them. */
const declaredWords = (declared: Readonly<Record<string, SettingDeclaration>>) => {
  const names = Object.keys(declared).sort();
  return names.length ? `it declares: ${names.join(', ')}` : 'it declares none';
};

/** The value each `--set <key>=<value>` of `sets` gives a key `declared` holds, the last winning; a `--set` refused into `refusals`. */
function givenOf(declared: Readonly<Record<string, SettingDeclaration>>, sets: readonly string[], refusals: string[]) {
  const given = new Map<string, string>();
  for (const set of sets) {
    const at = set.indexOf('=');
    const key = set.slice(0, at);
    if (at <= 0)
      refusals.push(`--set ${set}: a setting is given as <key>=<value>, and this has no key before an =. Write --set <key>=<value>.`);
    else if (!Object.hasOwn(declared, key))
      refusals.push(`--set ${set}: the template declares no setting ${key}; ${declaredWords(declared)}.`);
    else given.set(key, set.slice(at + 1));
  }
  return given;
}

/**
 * The value of every setting `declared`, from `sets` (each `<key>=<value>`, the last of a key winning) or its default. Refused, each by
 * name, every one at once: a `--set` with no `=`, a key not declared, a number or a boolean that does not read as one, and a setting
 * with no default that no `--set` gives.
 * @param declared The settings the template declares, by name.
 * @param sets The `--set` words given, each `<key>=<value>`.
 */
export function resolveSettings(declared: Readonly<Record<string, SettingDeclaration>>, sets: readonly string[]) {
  const refusals: string[] = [];
  const given = givenOf(declared, sets, refusals);
  const resolved: Record<string, SettingValue> = {};
  for (const [name, setting] of Object.entries(declared).sort(([a], [b]) => a.localeCompare(b))) {
    const written = given.get(name);
    if (written === undefined) {
      if (setting.default === undefined)
        refusals.push(`${name} has no default, and no --set gives it (${setting.description}): add --set ${name}=<${setting.type}>.`);
      else resolved[name] = setting.default;
      continue;
    }
    const value = typed(name, setting.type, written);
    if (Array.isArray(value)) refusals.push(...value);
    else resolved[name] = value;
  }
  return { settings: resolved, refusals };
}

/**
 * A factory's `held` settings as `--set` words a template that `declared` its settings takes, followed by `sets`, so a `--set` of
 * the same key wins (`givenOf`); and the held keys it does not declare, sorted, which the words leave out. A key of `sets` is not
 * filtered: one the template does not declare is refused by `resolveSettings`, never dropped.
 * @param declared The settings the template declares, by name.
 * @param held The factory's own settings, by name.
 * @param sets The `--set` words given, each `<key>=<value>`, which follow the held ones.
 */
export function overlaid(declared: Readonly<Record<string, SettingDeclaration>>, held: Settings, sets: readonly string[]) {
  const kept = Object.entries(held).filter(([key]) => Object.hasOwn(declared, key));
  const dropped = Object.keys(held)
    .filter((key) => !Object.hasOwn(declared, key))
    .sort();
  return { sets: [...kept.map(([key, value]) => `${key}=${String(value)}`), ...sets], dropped };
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
