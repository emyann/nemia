/**
 * Whether a write that puts a template onto a factory is held to the plan a person previewed (agent-orchestrator,
 * src/factory/upgrade/plan-asked.ts, `planAskedOf`): `nemia factory add --template` and `nemia factory upgrade`, each filed only with the
 * `--plan <digest>` its `--dry-run` printed where this says so, and refused naming that preview where none is given.
 *
 * A template taken from a catalog comes from a repository that is not Nemia's nor the person's own folder, and brings code the factory's
 * steps then run: its first add is always previewed. Its upgrades are held as any upgrade is (a switch, an add-on moved, a setting given
 * or dropped), and besides wherever what it installs runs on the machine and the catalog it came from is not vouched for: `unreviewed`,
 * or a catalog since removed, whose label is gone. Whatever its template, a write that brings a role that sets the factory's Secrets, or a
 * binding of one, widens access, so a person sees it listed before it is filed. Who may file such an upgrade is
 * `person-files.contract.ts`'s.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CatalogTrust } from 'objects';

/** What is asked of whether a template's write is held to a plan. */
export type TemplatePlanAsked = {
  /** The write: a factory made from the template, or a factory's upgrade. */
  readonly write: 'add' | 'upgrade';
  /** Whether the template is read from a catalog's repository (`from`), not a builtin or a folder of this machine. */
  readonly catalog: boolean;
  /** The trust label the person gave that catalog, as its record holds it now; null where none: not a catalog's, or the catalog removed. */
  readonly trust: CatalogTrust | null;
  /** Whether the install summary says the write runs something new on the machine (`Installed.runs` not empty). */
  readonly runs: boolean;
  /** Whether the write brings a role that sets the factory's Secrets, or a binding of one (`givesSecretsWrite`). */
  readonly setsSecrets: boolean;
  /** Whether an upgrade is held to a plan for the reasons it had already: a switch, an add-on moved, a setting given or dropped. */
  readonly otherwise: boolean;
};

/** Whether a person has vouched for the catalog: `official` or `trusted`, never `unreviewed` nor a label gone with its catalog. */
const vouched = (trust: CatalogTrust | null) => trust === 'official' || trust === 'trusted';

const templatePlanSpec = spec<(asked: TemplatePlanAsked) => boolean>({
  requires: ({ input: [asked] }) => asked.catalog || asked.trust === null,
  ensures: {
    addAsksFromACatalogOrForSecrets: {
      description:
        "A factory made from a template is previewed first exactly when the template is a catalog's or brings a role that sets Secrets",
      condition: ({ input: [asked], output }) => (asked.write === 'add' ? output === (asked.catalog || asked.setsSecrets) : true),
    },
    upgradeAsksForSecrets: {
      description: "An upgrade that brings a role that sets the factory's Secrets is previewed first, whoever vouches for its template",
      condition: ({ input: [asked], output }) => (asked.write === 'upgrade' && asked.setsSecrets ? output : true),
    },
    upgradeKeepsEveryReasonItHad: {
      description: 'An upgrade held to a plan for a switch, an add-on moved or a setting changed still is, whatever its template',
      condition: ({ input: [asked], output }) => (asked.write === 'upgrade' && asked.otherwise ? output : true),
    },
    unvouchedCodeAsksAPerson: {
      description:
        "An upgrade onto a catalog's template that runs something new on the machine asks a person where nobody vouched for the catalog",
      condition: ({ input: [asked], output }) =>
        asked.write === 'upgrade' && asked.catalog && asked.runs && !vouched(asked.trust) ? output : true,
    },
    upgradeAsksForNothingElse: {
      description:
        "An upgrade with none of those reasons files with no plan: a vouched catalog, a template that runs nothing new, or one not a catalog's",
      condition: ({ input: [asked], output }) =>
        asked.write === 'upgrade' && !asked.otherwise && !asked.setsSecrets && !(asked.catalog && asked.runs && !vouched(asked.trust))
          ? !output
          : true,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type PlanAskedOf = Implementation<typeof templatePlanSpec>;
