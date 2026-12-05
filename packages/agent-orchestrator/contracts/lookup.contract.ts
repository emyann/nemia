/**
 * Which of the lookup roots a name is read from (agent-orchestrator, src/skills/skills.ts, `lookedUp`): the roots in the order a name
 * is looked for (`lookupRoots`) — the workflow's own root, then each volume of the factory, the run's repository first, each by its own
 * folder (`.claude/`) and then the skills its dependencies ship under the paths it declares, then the store's library — each with the
 * repository whose places — its `workflows/` and its `.claude/` — it is one
 * of, if any, whether it holds the name, whether it is the store's library (the person's `workflows/`, where it is not the workflow's
 * own root), and whether it is a volume's own folder; and whether the factory the run is in has added the name from the library. A
 * library root is read from only for a name the factory has added: a factory resolves a library item once it has added it, and never
 * before. The first root that may be read and holds the name wins, but nothing is chosen silently: a name one repository holds in both
 * of its places is refused, naming both, and so is a name two volumes hold, naming the first two, since nothing says which is read —
 * the line names the volume (`<name>@<volume>`), which no lookup decides. One decider for agents and skills, on the files and in
 * memory. The builtins hold no root: the reader past every root asks the same `added` before it gives one.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A lookup root as the decider reads it: the repository it is a place of (none for a root of no repository), whether it holds the name,
 * whether it is the store's library, which a factory reads only for a name it has added, whether it is a volume's (`volume`, the run's
 * repository's among them): its own folder (`<volume>/.claude/`), or, `dependency`, the skills its dependencies ship, found under the
 * paths the volume declares (`node_modules/*\/skills/*`), right after its own folder. A volume's own skill and its dependency's of one
 * name are one volume's: its own is read, as a project's skill is read before a package's, and no refusal names them.
 */
export type LookupRoot = {
  readonly repo: string | undefined;
  readonly has: boolean;
  readonly library: boolean;
  readonly volume: boolean;
  readonly dependency: boolean;
};

/**
 * Where a name is read from: the root it is found in, nowhere, two places of one repository (`both`), or two volumes (`volumes`), each
 * refusal naming the root found first (`at`) and one after it (`again`).
 */
export type Looked =
  | { kind: 'found'; at: number }
  | { kind: 'none' }
  | { kind: 'both'; at: number; again: number }
  | { kind: 'volumes'; at: number; again: number };

/** Whether the root `root` holds the name and may be read for it: no library root, or the name added. */
const reads = (root: LookupRoot | undefined, added: boolean) => root !== undefined && root.has && (!root.library || added);

/** Whether no root before `at` holds the name where it may be read. */
const noneBefore = (roots: readonly LookupRoot[], at: number, added: boolean) => !roots.slice(0, at).some((root) => reads(root, added));

/** Whether the root `at` is there, holds the name and may be read for it. */
const holds = (roots: readonly LookupRoot[], at: number, added: boolean) => at >= 0 && at < roots.length && reads(roots[at], added);

/**
 * Whether a root after `at` holds the name where it may be read and is the other place of the repository `at` is a place of: its
 * `workflows/` or its `.claude/`, never the skills its dependencies ship.
 */
const heldAgain = (roots: readonly LookupRoot[], at: number, added: boolean) => {
  const first = roots[at];
  return (
    first !== undefined &&
    first.repo !== undefined &&
    !first.dependency &&
    roots.slice(at + 1).some((root) => reads(root, added) && !root.dependency && root.repo === first.repo)
  );
};

const lookedUpSpec = spec<(roots: readonly LookupRoot[], added: boolean) => Looked>({
  /**
   * `lookupRoots` gives the workflow's own root, a root per volume and the store's `workflows/`, bounded here for the solver; the library
   * is no volume, a volume's root is a place of its volume, and dependencies are a volume's.
   */
  requires: ({ input: [roots] }) =>
    roots.length <= 6 &&
    roots.every((root) => !root.volume || (!root.library && root.repo !== undefined)) &&
    roots.every((root) => !root.dependency || root.volume),
  ensures: {
    firstWins: {
      description: 'A name is read from the first root that holds it where it may be read',
      condition: ({ input: [roots, added], output }) =>
        output.kind === 'none' || (holds(roots, output.at, added) && noneBefore(roots, output.at, added)),
    },
    noneOnlyWhenAbsent: {
      description: 'Nothing is found exactly when no root that may be read holds the name',
      condition: ({ input: [roots, added], output }) => (output.kind === 'none') === !roots.some((root) => reads(root, added)),
    },
    libraryOnlyWhenAdded: {
      description: 'A name not added is never read from the library',
      condition: ({ input: [roots, added], output }) => added || output.kind === 'none' || roots[output.at]?.library !== true,
    },
    oneRepositoryTwice: {
      description: 'A name one repository holds in both of its places is refused, naming both',
      condition: ({ input: [roots, added], output }) =>
        output.kind === 'none' || output.kind === 'both' || !heldAgain(roots, output.at, added),
    },
    bothOnlyWhenHeldTwice: {
      description: 'A name is refused as one repository holding it twice only where one does',
      condition: ({ input: [roots, added], output }) =>
        output.kind !== 'both' ||
        (roots[output.at]?.repo !== undefined &&
          roots[output.at]?.dependency === false &&
          output.again > output.at &&
          holds(roots, output.again, added) &&
          roots[output.again]?.dependency === false &&
          roots[output.again]?.repo === roots[output.at]?.repo),
    },
    againIsTheOtherPlace: {
      description: 'The second place a refusal names holds the name and is the same repository’s',
      condition: ({ input: [roots, added], output }) =>
        output.kind !== 'both' ||
        (output.again > output.at && holds(roots, output.again, added) && roots[output.again]?.repo === roots[output.at]?.repo),
    },
    ownOverItsDependencies: {
      description:
        "A volume's own skill and one its dependencies ship are never refused as one repository's two places: its own folder is read first",
      condition: ({ input: [roots], output }) =>
        output.kind !== 'both' || (roots[output.at]?.dependency !== true && roots[output.again]?.dependency !== true),
    },
    twoVolumesRefused: {
      description:
        'A name the first volume to hold it shares with another volume is refused, unless one repository holding it twice says it first',
      condition: ({ input: [roots, added], output }) =>
        output.kind === 'none' ||
        output.kind === 'both' ||
        output.kind === 'volumes' ||
        roots[output.at]?.volume !== true ||
        roots
          .map((root, i) => (i > output.at && reads(root, added) && root.volume && root.repo !== roots[output.at]?.repo ? i : -1))
          .every((i) => i < 0),
    },
    volumesOnlyWhenShared: {
      description: 'A name is refused as two volumes holding it only when the first root to hold it is a volume',
      condition: ({ output, input: [roots] }) => output.kind !== 'volumes' || roots[output.at]?.volume === true,
    },
    againIsAnotherVolume: {
      description: 'The second volume a refusal names comes after the first, holds the name, and is another repository',
      condition: ({ input: [roots, added], output }) =>
        output.kind !== 'volumes' ||
        (output.again > output.at &&
          holds(roots, output.again, added) &&
          roots[output.again]?.volume === true &&
          roots[output.again]?.repo !== roots[output.at]?.repo),
    },
  },
});
export type LookedUp = Implementation<typeof lookedUpSpec>;
