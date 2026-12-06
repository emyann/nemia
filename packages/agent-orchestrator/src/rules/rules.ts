/**
 * Which of a factory's permission rules a session runs under: which sessions read a settings file (`rulesReadBy`), whether a file's
 * rules hold for a step's session by where it starts (`rulesHold`, both proved by `contracts/rules-reach.contract.ts`), and the rules
 * of one settings file's parsed text (`rulesOfSettings`). Pure.
 */
import type { RulesHoldOf, RulesReadByOf } from '../../contracts/rules-reach.contract.ts';
import { PERMISSION_EFFECTS, type PermissionEffect } from 'objects';

/** A rule of a settings file with what it does. */
type RuleOf = { readonly rule: string; readonly effect: PermissionEffect };

/**
 * Which sessions read the rules of a settings file held at `held`.
 * @param held Where the file is held.
 */
export const rulesReadBy: RulesReadByOf = (held) => {
  switch (held) {
    case 'home':
      return 'sessions-in-home';
    case 'repository':
      return 'sessions-in-repository';
    case 'shared':
      return 'no-session';
  }
};

/**
 * Whether the rules of a file held at `held` hold for a step's session that starts at `startsIn`.
 * @param held Where the file is held.
 * @param startsIn Where the step's session starts.
 */
export const rulesHold: RulesHoldOf = (held, startsIn) => {
  switch (held) {
    case 'home':
      return startsIn === 'home';
    case 'repository':
      return startsIn === 'workspace';
    case 'shared':
      return false;
  }
};

/**
 * The rules of a settings file's parsed text: the strings of `permissions.allow`, `permissions.ask` and `permissions.deny`. A list that
 * is not a list of strings gives no rules and an error saying which, the other lists kept; text that is not an object is an error.
 * @param settings The file's parsed JSON.
 * @param file The file's path, said in an error.
 */
export function rulesOfSettings(settings: unknown, file: string) {
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings))
    return {
      rules: [] as RuleOf[],
      error: `${file} is not a JSON object. Write its permissions as { "permissions": { "allow": [], "ask": [], "deny": [] } }.`,
    };
  const permissions: unknown = Reflect.get(settings, 'permissions');
  if (permissions === undefined) return { rules: [], error: null };
  if (typeof permissions !== 'object' || permissions === null || Array.isArray(permissions))
    return { rules: [] as RuleOf[], error: `${file}: "permissions" is not an object. Write it as { "allow": [], "ask": [], "deny": [] }.` };
  const wrong: string[] = [];
  const rules = PERMISSION_EFFECTS.flatMap((effect) => {
    const list: unknown = Reflect.get(permissions, effect);
    if (list === undefined) return [];
    if (!Array.isArray(list) || !list.every((one) => typeof one === 'string')) {
      wrong.push(effect);
      return [];
    }
    return list.map((rule: string) => ({ rule, effect }));
  });
  return {
    rules,
    error: wrong.length
      ? `${file}: permissions.${wrong.join(', permissions.')} is not a list of strings, so its rules are left out. Write it as a list of rule strings.`
      : null,
  };
}
