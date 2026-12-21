import type { PersonAskedOf, UpgradeFiler } from '../../../contracts/person-files.contract.ts';

/**
 * Whether an upgrade, or a make from a template, is filed only by a person: it runs something new on the machine and takes a package from
 * a catalog nobody vouched for (`official` or `trusted`).
 *
 * @param asked - the packages it takes, each with whether it is a catalog's and its catalog's trust label now, and whether it runs
 * something new
 */
export const personAskedOf: PersonAskedOf = (asked) =>
  asked.runs && asked.packages.some((p) => p.catalog && p.trust !== 'official' && p.trust !== 'trusted');

/**
 * Whether the caller who files may, by this rule alone: an agent's session never files what is a person's.
 *
 * @param caller - who files: a user or an agent
 * @param personOnly - whether the upgrade is a person's to file (`personAskedOf`)
 */
export const upgradeFiler: UpgradeFiler = (caller, personOnly) =>
  caller === 'agent' && personOnly ? { kind: 'refused', reason: 'PersonOnly' } : { kind: 'files' };
