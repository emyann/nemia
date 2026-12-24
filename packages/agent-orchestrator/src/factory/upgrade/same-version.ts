/**
 * A templated factory changed at the version its base holds, judged by digests alone (`contracts/same-version.contract.ts`): what
 * wanting that version again asks (`sameVersionChange`), and whether the person's kept choices answer the merge under way
 * (`choicesApply`). Pure.
 */
import type { ChoicesApply, SameVersionChange } from '../../../contracts/same-version.contract.ts';

/**
 * Where the base is already the render wanted, the settings alone (`params`) where one moved, which a workflow reads as it loads, else
 * nothing (`applied`); the settings alone too where the base is still the template rendered with the settings it was recorded with;
 * else a template changed under its version (`content`).
 * @param seen The digests of the base, the render recorded and the render wanted, and whether a setting asked differs from the one held.
 */
export const sameVersionChange: SameVersionChange = ({ base, recorded, wanted, moved }) => {
  if (wanted === base) return moved ? 'params' : 'applied';
  return recorded === base ? 'params' : 'content';
};

/**
 * Whether choices recorded for `recorded` answer the merge `merge`: made for its version and its template (or one never named), and
 * against its base; a file that recorded no base answers a version's upgrade alone.
 * @param recorded The person's kept choices, with the version, template and base they were made for.
 * @param merge The merge under way: its template, the versions it goes from and to, and its base.
 */
export const choicesApply: ChoicesApply = (recorded, merge) =>
  recorded.to === merge.to &&
  (recorded.template === undefined || recorded.template === merge.template) &&
  (recorded.base === undefined ? merge.from !== merge.to : recorded.base === merge.base);
