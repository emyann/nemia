/**
 * Whether two parts of a Factory's spec are the same, which `factoryApplyRefusal` reads to tell a held field a write changes, and the
 * words of a refusal of one. Pure; it imports nothing of the contract that assumes `heldWords` (`factory-apply.contract.ts`).
 */
import { sameAddOns } from '../applied/packages.ts';
import type { FactorySpec } from 'objects';

/**
 * Whether two records hold the same keys, each with the same value.
 * @param a The first record.
 * @param b The second record.
 */
export const sameRecord = <V>(a: Readonly<Record<string, V>>, b: Readonly<Record<string, V>>) => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
};

/**
 * Whether two volumes lists hold the same volumes, field by field, in the same order.
 * @param a The first list.
 * @param b The second list.
 */
export const sameVolumes = (a: FactorySpec['volumes'], b: FactorySpec['volumes']) =>
  a.length === b.length &&
  a.every((v, i) => {
    const w = b[i];
    return (
      w !== undefined &&
      v.path === w.path &&
      v.readOnly === w.readOnly &&
      v.name === w.name &&
      v.origin === w.origin &&
      v.claudeMd === w.claudeMd &&
      v.skills === w.skills &&
      (v.dependencySkills ?? []).join('\n') === (w.dependencySkills ?? []).join('\n')
    );
  });

/**
 * Whether two templates are the same: both absent, or the same source, version, pinned commit and add-ons.
 * @param a The first template.
 * @param b The second template.
 */
export const sameTemplate = (a: FactorySpec['template'], b: FactorySpec['template']) => {
  if (a === undefined) return b === undefined;
  if (b === undefined) return false;
  return a.source === b.source && a.version === b.version && a.from?.commit === b.from?.commit && sameAddOns(a.addOns, b.addOns);
};

/** The command that writes each held field, as a refusal names it. */
const HELD_FIXES = {
  hires: 'nemia apply a Hire (nemia apply -f hire.yaml -n <factory>), or nemia delete hires/<workflow>.<step> -n <factory>',
  volumes: 'nemia apply a Volume (nemia apply -f volume.yaml -n <factory>), or nemia delete volumes/<name> -n <factory>',
  template: 'nemia factory upgrade <factory> --to <x.y.z>',
} as const;

/** A field of a Factory's spec that a write of the Factory leaves as it is served. */
type HeldField = keyof typeof HELD_FIXES;

/**
 * The words of an Invalid write of a Factory: each held field it changes, with the command that writes it.
 * @param fields The held fields the write changes, in the order a refusal names them.
 */
export const heldWords = (fields: readonly HeldField[]) =>
  `a write of a factory leaves its ${fields.join(', ')} as they are served: ${fields.map((f) => `${f}: ${HELD_FIXES[f]}`).join('; ')}. Nothing was written.`;
