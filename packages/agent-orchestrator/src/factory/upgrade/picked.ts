/**
 * Which add-ons an upgrade onto a template version attaches by the version's `spec.upgrade.addOns` (`upgradePicks`), and whether the
 * upgrade crosses into that version's major (`crossesMajor`), typed by `contracts/upgrade-add-on.contract.ts`. Pure.
 */
import type { UpgradeHolds, UpgradePicks } from '../../../contracts/upgrade-add-on.contract.ts';

/**
 * Whether `entry` is picked on a factory that held `held`.
 * @param entry The declared entry, with the settings it is picked by.
 * @param held The settings the factory held before the upgrade, each key once.
 */
export const upgradeHolds: UpgradeHolds = (entry, held) =>
  entry.whenSetting.every((want) => held.some((one) => one.key === want.key && one.value === want.value));

/**
 * The names of the add-ons an upgrade attaches.
 * @param declared The entries of the version's `spec.upgrade.addOns`.
 * @param held The settings the factory held before the upgrade.
 * @param had The names of the add-ons the factory has.
 * @param detached The names the person detaches in the same upgrade.
 */
export const upgradePicks: UpgradePicks = (declared, held, had, detached) => {
  const wanted = declared
    .filter((one) => upgradeHolds(one, held) && !had.includes(one.name) && !detached.includes(one.name))
    .map((one) => one.name);
  const again = wanted.map((name) => name);
  return wanted.filter((name, i) => again.findIndex((other) => other === name) === i);
};

/** The version of a template as an upgrade reads it: three numbers. */
const NUMBERS = /^(\d+)\.\d+\.\d+$/;

/**
 * Whether an upgrade from `from` to `to` moves into a higher major.
 * @param from The version the factory's base holds; undefined where no status names it.
 * @param to The version asked.
 */
export function crossesMajor(from: string | undefined, to: string) {
  const before = from === undefined ? null : NUMBERS.exec(from);
  const after = NUMBERS.exec(to);
  return before !== null && after !== null && Number(before[1]) < Number(after[1]);
}
