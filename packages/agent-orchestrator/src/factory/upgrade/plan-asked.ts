import type { PlanAskedOf } from '../../../contracts/template-plan.contract.ts';

/**
 * Whether a template's add or upgrade is held to the plan a person previewed: a catalog's template is always previewed on add, and an
 * upgrade is held for the reasons it had, and besides where it runs something new from a catalog nobody vouched for (`official` or
 * `trusted`).
 *
 * @param asked - the write, whether its template is a catalog's, its catalog's trust label now, whether it runs something new, and whether
 * an upgrade was already held
 */
export const planAskedOf: PlanAskedOf = (asked) => {
  if (asked.write === 'add') return asked.catalog;
  const vouched = asked.trust === 'official' || asked.trust === 'trusted';
  return asked.otherwise || (asked.catalog && asked.runs && !vouched);
};
