import type { PlanAskedOf } from '../../../contracts/template-plan.contract.ts';

/**
 * Whether a template's add or upgrade is held to the plan a person previewed: always where it brings a role that sets the factory's
 * Secrets, whatever its template; a catalog's template is always previewed on add, and an upgrade is held for the reasons it had, and
 * besides where it runs something new from a catalog nobody vouched for (`official` or `trusted`).
 *
 * @param asked - the write, whether its template is a catalog's, its catalog's trust label now, whether it runs something new,
 * whether it brings a role that sets Secrets, and whether an upgrade was already held
 */
export const planAskedOf: PlanAskedOf = (asked) => {
  if (asked.write === 'add') return asked.catalog || asked.setsSecrets;
  const vouched = asked.trust === 'official' || asked.trust === 'trusted';
  return asked.otherwise || asked.setsSecrets || (asked.catalog && asked.runs && !vouched);
};
