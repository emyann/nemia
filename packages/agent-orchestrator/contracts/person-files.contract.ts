/**
 * Whether a factory's upgrade is filed only by a person (agent-orchestrator, src/factory/upgrade/person-files.ts, `personAskedOf` and
 * `upgradeFiler`): an upgrade, a factory's first add-ons and a factory made from a catalog's template among them, that takes a package
 * from a catalog nobody vouched for (`unreviewed`,
 * or a catalog since removed, whose label is gone) and runs something new on the machine (its plan's `installs.runs` not empty) is filed
 * by a user alone, never by an agent's session, a store-wide one included, whatever its roles grant and whatever its rules at `auto`
 * allow. The plan says so (`personOnly`), so a board shows it before anyone presses; the write refuses an agent, `PersonOnly`. A label
 * `official` or `trusted` holds an upgrade to no person. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CallerKind, CatalogTrust } from 'objects';

/**
 * A package an upgrade attaches or moves to a version: its template where the template is a catalog's, and each add-on or block it
 * attaches or moves (never one it detaches). Whether it is read from a catalog's repository (`from`), and the trust label the person gave
 * that catalog, as its record holds it now: null where none, not a catalog's or the catalog removed.
 */
export type PackageTaken = {
  readonly catalog: boolean;
  readonly trust: CatalogTrust | null;
};

/** What is asked of whether an upgrade is a person's to file: the packages it takes, and whether it runs something new on the machine. */
export type PersonAsked = {
  readonly packages: readonly PackageTaken[];
  readonly runs: boolean;
};

/** Why a filing is refused: the upgrade is a person's to file, and an agent asked. A cause code of the `Status` the write answers. */
export type FilerRefusal = 'PersonOnly';

/** Who may file the upgrade: the caller files it, or is refused with why. */
export type FilerVerdict = { readonly kind: 'files' } | { readonly kind: 'refused'; readonly reason: FilerRefusal };

/** Whether a person has vouched for the catalog: `official` or `trusted`, never `unreviewed` nor a label gone with its catalog. */
const vouched = (trust: CatalogTrust | null) => trust === 'official' || trust === 'trusted';

/** Whether `p` is taken from a catalog nobody vouched for. */
const unvouched = (p: PackageTaken) => p.catalog && !vouched(p.trust);

/** Whether some package the upgrade takes is from a catalog nobody vouched for. */
const takesUnvouched = (asked: PersonAsked) => asked.packages.some(unvouched);

const personAskedSpec = spec<(asked: PersonAsked) => boolean>({
  requires: ({ input: [asked] }) => asked.packages.every((p) => p.catalog || p.trust === null),
  ensures: {
    unvouchedCodeIsAPersons: {
      description: "An upgrade that takes a package from a catalog nobody vouched for and runs something new is a person's to file",
      condition: ({ input: [asked], output }) => (asked.runs && takesUnvouched(asked) ? output : true),
    },
    runningNothingNewIsAnyones: {
      description: 'An upgrade that runs nothing new on the machine is not held to a person, whatever its catalogs',
      condition: ({ input: [asked], output }) => (asked.runs ? true : !output),
    },
    vouchedOrOwnIsAnyones: {
      description: "An upgrade whose every package is Nemia's, a folder's, or from a catalog vouched for is not held to a person",
      condition: ({ input: [asked], output }) => (takesUnvouched(asked) ? true : !output),
    },
  },
});

/** `personAskedOf`'s type, which the code takes: whether an upgrade is filed only by a person (the plan's `personOnly`). */
export type PersonAskedOf = Implementation<typeof personAskedSpec>;

const upgradeFilerSpec = spec<(caller: CallerKind, personOnly: boolean) => FilerVerdict>({
  ensures: {
    noAgentFilesAPersons: {
      description: "No agent's session files an upgrade that is a person's to file, whatever its roles and rules",
      condition: ({ input: [caller, personOnly], output }) =>
        caller === 'agent' && personOnly ? output.kind === 'refused' && output.reason === 'PersonOnly' : true,
    },
    aUserFilesAny: {
      description: "A user files an upgrade, a person's to file among them",
      condition: ({ input: [caller], output }) => (caller === 'user' ? output.kind === 'files' : true),
    },
    anAgentFilesTheRest: {
      description: "An agent's session is not held by this rule where the upgrade is not a person's to file: its roles judge it",
      condition: ({ input: [, personOnly], output }) => (personOnly ? true : output.kind === 'files'),
    },
  },
});

/** `upgradeFiler`'s type, which the code takes: whether the caller who files an upgrade may, by this rule alone. */
export type UpgradeFiler = Implementation<typeof upgradeFilerSpec>;
