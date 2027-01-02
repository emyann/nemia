import type { CatalogTrust } from 'objects';
import type { PersonAskedOf, UpgradeFiler, VouchAskedOf } from '../../../contracts/person-files.contract.ts';

/** Whether the trust label `trust` vouches for its catalog: `official` or `trusted`. */
const vouches = (trust: CatalogTrust | null) => trust === 'official' || trust === 'trusted';

/**
 * Whether an upgrade, or a make from a template, is filed only by a person: it runs something new on the machine and takes a package from
 * a catalog nobody vouched for (`official` or `trusted`).
 *
 * @param asked - the packages it takes, each with whether it is a catalog's and its catalog's trust label now, and whether it runs
 * something new
 */
export const personAskedOf: PersonAskedOf = (asked) => asked.runs && asked.packages.some((p) => p.catalog && !vouches(p.trust));

/**
 * Whether writing a trust label asks its writer to hold `unvouched-code`: it vouches for a catalog nobody vouched for until then, whose
 * code anyone who may upgrade then files.
 *
 * @param was - the catalog's label now, null for one being added
 * @param next - the label written
 */
export const vouchAskedOf: VouchAskedOf = (was, next) => vouches(next) && !vouches(was);

/**
 * Whether the caller who files may, by this rule alone: an agent's session never files what is a person's, and a user files it only where
 * it holds `unvouched-code`.
 *
 * @param caller - who files: a user or an agent
 * @param personOnly - whether the upgrade is a person's to file (`personAskedOf`)
 * @param held - whether the caller holds `unvouched-code` in the factory, read of a user alone
 */
export const upgradeFiler: UpgradeFiler = (caller, personOnly, held) => {
  if (!personOnly) return { kind: 'files' };
  if (caller === 'agent') return { kind: 'refused', reason: 'PersonOnly' };
  return held ? { kind: 'files' } : { kind: 'refused', reason: 'Ungranted' };
};
