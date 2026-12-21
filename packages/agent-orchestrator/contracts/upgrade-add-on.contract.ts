/**
 * The add-ons a template version declares that an upgrade onto it attaches to a factory coming from an older major (`spec.upgrade.addOns`
 * of a FactoryTemplate's `nemia.yaml`), each picked by the values of settings the factory held before the upgrade (`whenSetting`):
 * whether an entry holds on those values (`upgradeHolds`), which add-ons an upgrade attaches (`upgradePicks`), which cases of the
 * settings the template's check judges the entries on (`upgradeCases`), and what refuses one entry by itself where the template is
 * written (`upgradeRefusal`), all in agent-orchestrator's src/factory/upgrade/picked.ts and src/template/upgrade-add-ons.ts. What the
 * add-ons break once assembled with the template (a step both insert, a range of `needs` the version is outside) is `assembledTree`'s,
 * not these functions'. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A setting's value as a manifest writes it and a factory's render holds it: a string, a number or a boolean. */
export type UpgradeValue = string | number | boolean;

/** One setting and its value: one a factory held before the upgrade, or one an entry's `whenSetting` asks. */
export type UpgradeSetting = { readonly key: string; readonly value: UpgradeValue };

/**
 * One entry of a template's `spec.upgrade.addOns`: the builtin add-on's name, and the settings it is picked by, each key once, every one
 * of which the factory must have held at that value (strictly equal: `true` is not `"true"`); none picks it on every factory.
 */
export type UpgradeAddOn = { readonly name: string; readonly whenSetting: readonly UpgradeSetting[] };

/** A refusal of one entry where the template is written: why, and the setting it is about where it is about one. */
export type UpgradeRefusal =
  | { readonly reason: 'NotShipped' }
  | { readonly reason: 'ListedTwice' }
  | { readonly reason: 'SettingUnknown'; readonly setting: string };

/** Whether `held` holds `key` at exactly `value`. */
const heldAt = (held: readonly UpgradeSetting[], want: UpgradeSetting) =>
  held.some((one) => one.key === want.key && one.value === want.value);

/** Whether every setting `entry` is picked by is held at its value in `held`. */
const holdsOn = (entry: UpgradeAddOn, held: readonly UpgradeSetting[]) => entry.whenSetting.every((want) => heldAt(held, want));

/** Whether no key appears twice in `settings`. */
const keysOnce = (settings: readonly UpgradeSetting[]) =>
  settings.every((one, i) => settings.every((other, j) => i === j || one.key !== other.key));

/** Whether two entries could both be picked on one factory: no key that both name at different values. */
const compatible = (a: UpgradeAddOn, b: UpgradeAddOn) =>
  a.whenSetting.every((one) => b.whenSetting.every((other) => one.key !== other.key || one.value === other.value));

const upgradeHoldsSpec = spec<(entry: UpgradeAddOn, held: readonly UpgradeSetting[]) => boolean>({
  requires: ({ input: [entry, held] }) => keysOnce(entry.whenSetting) && keysOnce(held),
  ensures: {
    unconditionedHolds: {
      description: 'An entry picked by no setting is attached on every factory that crosses into the major',
      condition: ({ input: [entry], output }) => entry.whenSetting.length > 0 || output,
    },
    holdsExactly: {
      description: 'An entry is picked exactly where the factory held every setting it names at the value it names',
      condition: ({ input: [entry, held], output }) => output === holdsOn(entry, held),
    },
  },
});

/** `upgradeHolds`'s type: whether `entry` is picked on a factory that held `held` before the upgrade. */
export type UpgradeHolds = Implementation<typeof upgradeHoldsSpec>;

/**
 * The add-ons an upgrade that crosses into the major attaches, by name: each declared entry that holds on the settings the factory held,
 * that the factory does not have already (`had`) and the person did not detach in the same upgrade (`detached`, whose word wins), each
 * name once. The order is the declaration's; the laws bind the names, and which order they come in is the code's.
 */
const upgradePicksSpec = spec<
  (
    declared: readonly UpgradeAddOn[],
    held: readonly UpgradeSetting[],
    had: readonly string[],
    detached: readonly string[],
  ) => readonly string[]
>({
  open: ['output'],
  requires: ({ input: [declared, held] }) => keysOnce(held) && declared.every((one) => keysOnce(one.whenSetting)),
  ensures: {
    pickedHolds: {
      description: 'Each add-on attached is declared by an entry that holds on the settings the factory held',
      condition: ({ input: [declared, held], output }) =>
        output.every((name) => declared.some((one) => one.name === name && holdsOn(one, held))),
    },
    notHadNorDetached: {
      description: 'An add-on the factory has already, or that the person detaches, is not attached by the declaration',
      condition: ({ input: [, , had, detached], output }) => output.every((name) => !had.includes(name) && !detached.includes(name)),
    },
    namedOnce: {
      description: 'No add-on is attached twice',
      condition: ({ output }) => output.every((name, i) => output.every((other, j) => i === j || name !== other)),
    },
  },
});

/** `upgradePicks`'s type, which `src/factory/upgrade/picked.ts` takes. */
export type UpgradePicks = Implementation<typeof upgradePicksSpec>;

/**
 * The cases of the settings a template's declared entries are judged on where it is written, so that every two entries that could be
 * picked on one factory are assembled together on at least one case: the case that holds no setting, and the settings of each two
 * compatible entries together. Which order the cases come in, and whether one is said twice, is the code's (`open`).
 */
const upgradeCasesSpec = spec<(declared: readonly UpgradeAddOn[]) => readonly (readonly UpgradeSetting[])[]>({
  open: ['output'],
  requires: ({ input: [declared] }) =>
    declared.every((one) => keysOnce(one.whenSetting) && one.whenSetting.every((setting) => setting.value === setting.value)),
  ensures: {
    emptyJudged: {
      description: 'The case where the factory held none of the settings named is always judged',
      condition: ({ output }) => output.some((one) => one.length === 0),
    },
  },
});

/** `upgradeCases`'s type, which `src/template/upgrade-add-ons.ts` takes. */
export type UpgradeCases = Implementation<typeof upgradeCasesSpec>;

/**
 * What refuses `listed` where the template is written, or null: `earlier` the names of the entries before it that hold on the same case;
 * `builtin` whether a builtin add-on has its name; `known` the setting keys a condition may read, those the template version declares
 * and those it declares removed (`spec.upgrade.removedSettings`), since a key it names nowhere is one no factory could be told by.
 * Where a condition reads several unknown keys, which it names is the code's (`open`).
 */
const upgradeRefusalSpec = spec<
  (listed: UpgradeAddOn, earlier: readonly string[], builtin: boolean, known: readonly string[]) => UpgradeRefusal | null
>({
  open: ['output.setting'],
  ensures: {
    notShipped: {
      description: 'A name no builtin add-on has is refused as not builtin',
      condition: ({ input: [, , builtin], output }) => builtin || output?.reason === 'NotShipped',
    },
    shippedIsNotNotShipped: {
      description: 'A name a builtin add-on has is never refused as not builtin',
      condition: ({ input: [, , builtin], output }) => !builtin || output?.reason !== 'NotShipped',
    },
    listedTwice: {
      description: 'A builtin add-on picked again on a case where an earlier entry already picks it is refused as listed twice',
      condition: ({ input: [listed, earlier, builtin], output }) =>
        !builtin || !earlier.includes(listed.name) || output?.reason === 'ListedTwice',
    },
    twiceOnlyWhenTwice: {
      description: 'An entry is refused as listed twice only where an earlier entry on the same case picks the same add-on',
      condition: ({ input: [listed, earlier], output }) => output?.reason !== 'ListedTwice' || earlier.includes(listed.name),
    },
    unknownNamed: {
      description: 'A refusal about a setting names one the entry reads that the version neither declares nor declares removed',
      condition: ({ input: [listed, , , known], output }) =>
        output?.reason !== 'SettingUnknown' || listed.whenSetting.some((one) => one.key === output.setting && !known.includes(one.key)),
    },
    passesExactly: {
      description: 'An entry passes exactly when it is builtin, picked once per case, and reads only settings the version knows',
      condition: ({ input: [listed, earlier, builtin, known], output }) =>
        (output === null) === (builtin && !earlier.includes(listed.name) && listed.whenSetting.every((one) => known.includes(one.key))),
    },
  },
});

/** `upgradeRefusal`'s type, which `src/template/upgrade-add-ons.ts` takes. */
export type UpgradeRefusalOf = Implementation<typeof upgradeRefusalSpec>;

/**
 * The laws of `upgradePicks` and `upgradeCases` that tsverify leaves unsettled (`bounded` and `unknown`: out of work, 17 to 31 s), held
 * by tests (`src/factory/upgrade/picked.test.ts`, `src/template/upgrade-add-ons.test.ts`) and not by the verifier. No function takes an
 * `Implementation` of them; the tests run the real functions.
 */
export const upgradePicksTestedSpec = spec<
  (
    declared: readonly UpgradeAddOn[],
    held: readonly UpgradeSetting[],
    had: readonly string[],
    detached: readonly string[],
  ) => readonly string[]
>({
  open: ['output'],
  requires: ({ input: [declared, held] }) => keysOnce(held) && declared.every((one) => keysOnce(one.whenSetting)),
  ensures: {
    everyHoldingPicked: {
      description: 'Each entry that holds, of an add-on the factory has not and the person does not detach, is attached',
      condition: ({ input: [declared, held, had, detached], output }) =>
        declared.every((one) => !holdsOn(one, held) || had.includes(one.name) || detached.includes(one.name) || output.includes(one.name)),
    },
  },
});

/** The laws of `upgradeCases` that tsverify leaves `unknown` (out of work), held by `src/template/upgrade-add-ons.test.ts`. */
export const upgradeCasesTestedSpec = spec<(declared: readonly UpgradeAddOn[]) => readonly (readonly UpgradeSetting[])[]>({
  open: ['output'],
  requires: ({ input: [declared] }) =>
    declared.every((one) => keysOnce(one.whenSetting) && one.whenSetting.every((setting) => setting.value === setting.value)),
  ensures: {
    compatiblePairJudged: {
      description: 'Every two entries that could be picked on one factory both hold on some case judged',
      condition: ({ input: [declared], output }) =>
        declared.every((a) => declared.every((b) => !compatible(a, b) || output.some((held) => holdsOn(a, held) && holdsOn(b, held)))),
    },
    onlyNamedValues: {
      description: 'A case holds only settings an entry names, at a value it names, each key once',
      condition: ({ input: [declared], output }) =>
        output.every((held) => keysOnce(held) && held.every((one) => declared.some((entry) => heldAt(entry.whenSetting, one)))),
    },
  },
});
