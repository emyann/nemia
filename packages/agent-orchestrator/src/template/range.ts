/**
 * The versions an add-on says it works with (`spec.needs`): a range, read (`rangeRefusal`) and asked of a version (`inRange`). Pure. A
 * range is comparisons apart by spaces, each of which must hold: `>=17 <18`, `>=2.0`, `1.4.0`. A version with no comparison is that
 * version alone, so it is written whole.
 */
import { compareVersions } from '../factory/upgrade/index.ts';

/** One comparison of a range: its sign, none for that version alone, and a version of one to three numbers. */
const COMPARISON = /^(>=|<=|>|<|)(\d+(?:\.\d+){0,2})$/;

/** Whether `order`, a version against a comparison's, is what each sign asks. */
const HOLDS: Readonly<Record<string, (order: number) => boolean>> = {
  '>=': (order) => order >= 0,
  '<=': (order) => order <= 0,
  '>': (order) => order > 0,
  '<': (order) => order < 0,
  '': (order) => order === 0,
};

/** The comparisons of `range`, each as written. */
const comparisonsOf = (range: string) => range.split(/\s+/).filter(Boolean);

/** Whether `written` is a comparison: signed with a version of one to three numbers, or a whole version alone. */
const reads = (written: string) => {
  const [, sign, version = ''] = COMPARISON.exec(written) ?? [];
  return sign !== undefined && (sign !== '' || version.split('.').length === 3);
};

/**
 * Why `range` is no range of versions, or undefined where it is one.
 * @param range The range as written.
 */
export function rangeRefusal(range: string) {
  const written = comparisonsOf(range);
  const unread = written.find((one) => !reads(one));
  if (written.length && unread === undefined) return undefined;
  return `${JSON.stringify(unread ?? range)} is no range of versions: write comparisons apart by spaces, such as ">=17 <18", or one whole version, 17.0.0.`;
}

/**
 * Whether `version` is in `range`: every comparison of it holds. False for a range that does not read.
 * @param version The version asked about, x.y.z.
 * @param range The range as written.
 */
export function inRange(version: string, range: string) {
  const written = comparisonsOf(range);
  return (
    written.length > 0 &&
    written.every((one) => {
      const [, sign, against = ''] = COMPARISON.exec(one) ?? [];
      return sign !== undefined && reads(one) && HOLDS[sign]?.(compareVersions(version, against)) === true;
    })
  );
}
