/**
 * Whether two parts of a Factory's spec are the same, which `factoryApplyRefusal` reads to tell a held field a write changes. Pure.
 */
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
      v.skills === w.skills
    );
  });

/**
 * Whether two templates are the same: both absent, or the same source, version and parameters.
 * @param a The first template.
 * @param b The second template.
 */
export const sameTemplate = (a: FactorySpec['template'], b: FactorySpec['template']) => {
  if (a === undefined) return b === undefined;
  if (b === undefined) return false;
  return a.source === b.source && a.version === b.version && sameRecord(a.params, b.params);
};
