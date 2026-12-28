/**
 * Whether a push to main stands on a judgement `ci` already gave (tools/guards, stand.ts, `standOn`): the push is one merge, of a head
 * that held main and whose tree is the merge's, and a run of this repository judged that head green. It then runs no job again.
 *
 * Where the head holds the commit it was merged onto, the test merge GitHub gives a pull request's run is the head's own tree, so the
 * tree that run judged is the one main now has, and the range it judged reaches back at least as far as the push's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The commit a push left at main's tip, as git gives it. */
export type Landed = {
  /** Its tree. */
  readonly tree: string;
  /** The commit main was at before the push. */
  readonly before: string;
  /** Its first parent: the commit of main it was made on. */
  readonly onto: string;
  /** Its second parent, the head it merged; undefined where it is no merge of two. */
  readonly head: MergedHead | undefined;
};

/** The head a merge brought in. */
export type MergedHead = {
  readonly sha: string;
  readonly tree: string;
  /** Whether the head descends from `onto`, the commit it was merged onto. */
  readonly holdsOnto: boolean;
};

/** A run of the `ci` workflow, in GitHub's own words. */
export type JudgedRun = {
  /** The head it ran for: a pull request's own, never its test merge. */
  readonly sha: string;
  /** The repository its head lies in, as `owner/name`: another than ours is a fork's. */
  readonly repository: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly url: string;
};

/**
 * Why a push runs its jobs: `no-merge`, its tip merges no head; `several`, it brings more than that one merge; `behind`, the head did not
 * hold main; `tree`, the trees differ; `red`, a run judged the head red; `unjudged`, none judged it green.
 */
export type Unstood = 'no-merge' | 'several' | 'behind' | 'tree' | 'red' | 'unjudged';

/** Whether a push stands, with the page of the run it stands on, or why it does not. */
export type Stand = { readonly stands: true; readonly url: string } | { readonly stands: false; readonly why: Unstood };

/** Whether `run` is this repository's own, of the head `sha`, and at its end. */
const ended = (run: JudgedRun, sha: string, repository: string) =>
  run.sha === sha && run.repository === repository && run.status === 'completed';

/** Whether `run` judged the head `sha` green. */
const green = (run: JudgedRun, sha: string, repository: string) => ended(run, sha, repository) && run.conclusion === 'success';

/** Whether `run` judged the head `sha` red. A cancelled run, and one that waited for an approval, judged nothing. */
const red = (run: JudgedRun, sha: string, repository: string) =>
  ended(run, sha, repository) && (run.conclusion === 'failure' || run.conclusion === 'timed_out' || run.conclusion === 'startup_failure');

/** Whether the push is one merge whose head held main and has the merge's tree. */
const sameTree = (landed: Landed) =>
  landed.head !== undefined && landed.before === landed.onto && landed.head.holdsOnto && landed.head.tree === landed.tree;

const standOnSpec = spec<(landed: Landed, runs: readonly JudgedRun[], repository: string) => Stand>({
  ensures: {
    standsOnGreen: {
      description: 'One merge with the tree of a head this repository judged green, and never red, stands',
      condition: ({ input: [landed, runs, repository], output }) => {
        const { head } = landed;
        return head !== undefined &&
          sameTree(landed) &&
          runs.some((run) => green(run, head.sha, repository)) &&
          !runs.some((run) => red(run, head.sha, repository))
          ? output.stands
          : true;
      },
    },
    namesItsRun: {
      description: "A push that stands names the page of a green run of the merged head, never a fork's, a red, a cancelled or an open one",
      condition: ({ input: [landed, runs, repository], output }) => {
        const { head } = landed;
        return output.stands ? head !== undefined && runs.some((run) => green(run, head.sha, repository) && run.url === output.url) : true;
      },
    },
    noMergeRuns: {
      description: 'A push whose tip merges no head runs its jobs',
      condition: ({ input: [landed], output }) =>
        landed.head === undefined ? !output.stands && output.why === 'no-merge' : output.stands || output.why !== 'no-merge',
    },
    severalRun: {
      description: 'A push that brings more than its one merge runs its jobs, since no one run judged its whole range',
      condition: ({ input: [landed], output }) =>
        landed.head !== undefined && landed.before !== landed.onto ? !output.stands && output.why === 'several' : true,
    },
    behindRuns: {
      description: 'A merge of a head that did not hold main runs its jobs, whatever its tree',
      condition: ({ input: [landed], output }) =>
        landed.head !== undefined && landed.before === landed.onto && !landed.head.holdsOnto
          ? !output.stands && output.why === 'behind'
          : true,
    },
    otherTreeRuns: {
      description: "A merge whose tree is not its head's runs its jobs",
      condition: ({ input: [landed], output }) =>
        landed.head !== undefined && landed.before === landed.onto && landed.head.holdsOnto && landed.head.tree !== landed.tree
          ? !output.stands && output.why === 'tree'
          : true,
    },
    redRuns: {
      description: 'A head a run of this repository judged red is never stood on, whatever another run of it said',
      condition: ({ input: [landed, runs, repository], output }) => {
        const { head } = landed;
        return head !== undefined && sameTree(landed) && runs.some((run) => red(run, head.sha, repository))
          ? !output.stands && output.why === 'red'
          : true;
      },
    },
    unjudgedRuns: {
      description: 'A head no run of this repository judged, green or red, runs its jobs',
      condition: ({ input: [landed, runs, repository], output }) => {
        const { head } = landed;
        return head !== undefined &&
          sameTree(landed) &&
          !runs.some((run) => green(run, head.sha, repository) || red(run, head.sha, repository))
          ? !output.stands && output.why === 'unjudged'
          : true;
      },
    },
  },
});

/** `standOn`'s type, which `tools/guards/stand.ts` takes. */
export type StandOn = Implementation<typeof standOnSpec>;
