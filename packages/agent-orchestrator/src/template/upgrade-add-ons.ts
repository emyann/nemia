/**
 * The add-ons a template version lists under `spec.upgrade.addOns`, that an upgrade onto it from an older major attaches, read off its
 * manifest (`upgradeDeclaredIn`) and judged by themselves: which cases of the settings a factory held are worth judging
 * (`upgradeCases`) and what refuses an entry (`upgradeRefusal`), typed by `contracts/upgrade-add-on.contract.ts`. Which entries an
 * upgrade picks is `factory/upgrade/picked.ts`'s; what the add-ons break once assembled with the template is `assembledTree`'s
 * (`upgrade-add-ons.verb.ts`).
 */
import type {
  UpgradeAddOn,
  UpgradeCases,
  UpgradeRefusal,
  UpgradeRefusalOf,
  UpgradeSetting,
} from '../../contracts/upgrade-add-on.contract.ts';
import type { ReadFolder } from './layout.ts';
import { isMap } from './layout.ts';

export type { UpgradeAddOn, UpgradeRefusal, UpgradeSetting } from '../../contracts/upgrade-add-on.contract.ts';

/** Whether no key that `a` and `b` both name is at different values. */
const compatible = (a: UpgradeAddOn, b: UpgradeAddOn) =>
  a.whenSetting.every((one) => b.whenSetting.every((other) => one.key !== other.key || one.value === other.value));

/**
 * The cases of the settings a factory held that the entries are judged on: none held, and each two entries that could be picked on one
 * factory together.
 * @param declared The entries of a template's `spec.upgrade.addOns`.
 */
export const upgradeCases: UpgradeCases = (declared) => [
  [],
  ...declared.flatMap((a) =>
    declared
      .filter((b) => compatible(a, b))
      .map((b) => [...a.whenSetting, ...b.whenSetting.filter((one) => !a.whenSetting.some((have) => have.key === one.key))]),
  ),
];

/**
 * What refuses `listed`, or null where nothing does.
 * @param listed The entry.
 * @param earlier The names listed before it that hold on the same case.
 * @param builtin Whether a builtin add-on has its name.
 * @param known The setting keys a condition may read: those the template version declares and those it declares removed.
 */
export const upgradeRefusal: UpgradeRefusalOf = (listed, earlier, builtin, known) => {
  if (!builtin) return { reason: 'NotShipped' };
  if (earlier.includes(listed.name)) return { reason: 'ListedTwice' };
  const unknown = listed.whenSetting.find((one) => !known.includes(one.key));
  return unknown === undefined ? null : { reason: 'SettingUnknown', setting: unknown.key };
};

/**
 * The words of a refusal, naming the fix.
 * @param refusal What refused the entry.
 * @param listed The entry.
 * @param builtin The names of the builtin add-ons.
 */
export function upgradeLine(refusal: UpgradeRefusal, listed: UpgradeAddOn, builtin: readonly string[]) {
  switch (refusal.reason) {
    case 'NotShipped':
      return `${listed.name} is no builtin add-on: name one of ${builtin.join(', ') || 'none'}.`;
    case 'ListedTwice':
      return `${listed.name} is listed twice where both are picked: list it once, or give the two entries whenSetting values that exclude each other.`;
    case 'SettingUnknown':
      return `whenSetting reads ${refusal.setting}, which this version neither declares nor lists in spec.upgrade.removedSettings: declare it, list it as removed, or remove the condition.`;
  }
}

/** A scalar a manifest's setting holds, or none. */
const valueOf = (value: unknown) =>
  typeof value === 'string' || (typeof value === 'number' && !Number.isNaN(value)) || typeof value === 'boolean' ? value : undefined;

/**
 * The entries of `spec.upgrade.addOns` of the template `folder` holds, in order, each with its place in the list, and the keys of its
 * `spec.upgrade.removedSettings`, none where it gives none; and whether it counts on the machine's wall (`countsOnWall`). An item that is
 * no entry, which the template's check refuses, is left out.
 * @param folder The template's documents, read.
 */
export function upgradeDeclaredIn(folder: ReadFolder) {
  const manifest = folder.documents.get('nemia.yaml');
  const upgrade = isMap(manifest) && isMap(manifest.spec) && isMap(manifest.spec.upgrade) ? manifest.spec.upgrade : {};
  const written = Array.isArray(upgrade.addOns) ? upgrade.addOns : [];
  const listed = written.flatMap((entry, at) => {
    if (!isMap(entry) || typeof entry.name !== 'string') return [];
    const whenSetting = isMap(entry.whenSetting)
      ? Object.entries(entry.whenSetting).flatMap(([key, value]) => {
          const read = valueOf(value);
          return read === undefined ? [] : [{ key, value: read } satisfies UpgradeSetting];
        })
      : [];
    return [{ at, entry: { name: entry.name, whenSetting } satisfies UpgradeAddOn }];
  });
  const removed = Array.isArray(upgrade.removedSettings) ? upgrade.removedSettings.filter((one) => typeof one === 'string') : [];
  return { listed, removed, countsOnWall: upgrade.countsOnWall === true };
}

/**
 * Each key of `spec.upgrade.removedSettings` that the version still declares: a setting is declared or removed, not both.
 * @param manifest The template's manifest, its `spec` as read.
 * @param declared The keys of the settings the template declares.
 */
export function removedRefusals(manifest: Record<string, unknown>, declared: readonly string[]) {
  const upgrade = isMap(manifest.upgrade) ? manifest.upgrade : {};
  const removed = Array.isArray(upgrade.removedSettings) ? upgrade.removedSettings : [];
  return removed.flatMap((key, i) =>
    typeof key === 'string' && declared.includes(key)
      ? [
          {
            file: 'nemia.yaml',
            at: ['spec', 'upgrade', 'removedSettings', i],
            message: `${key} is listed as removed and declared by this version: keep it declared, or remove it from removedSettings.`,
          },
        ]
      : [],
  );
}
