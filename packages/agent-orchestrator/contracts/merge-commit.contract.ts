/**
 * Which commit of a base brought a branch's work in (agent-orchestrator, place/git/merge-commit.ts): what the git place's `report`
 * measures a merged branch from, so its counts hold the branch's own work and nothing the base gained before it.
 *
 * It is given facts alone, each read by one git command: the base's own line, its commits past the branch's tip by first parent, the
 * oldest first; and the commits past the tip, on any line, that hold it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

const mergeCommitSpec = spec<(line: readonly string[], holding: readonly string[]) => string | null>({
  ensures: {
    onTheBasesLine: {
      description: "The merge is a commit of the base's own line, never one of a branch merged into it",
      condition: ({ input: [line], output }) => output === null || line.includes(output),
    },
    holdsTheWork: {
      description: "The merge holds the branch's tip",
      condition: ({ input: [, holding], output }) => output === null || holding.includes(output),
    },
    noneExactlyWhereNoneHolds: {
      description: "There is no merge exactly where no commit of the base's line past the tip holds it",
      condition: ({ input: [line, holding], output }) => (output === null) === !line.some((commit) => holding.includes(commit)),
    },
    theFirstThatHolds: {
      description: 'No older commit of the line holds the tip: the merge is the one that brought it in',
      condition: ({ input: [line, holding], output }) =>
        line.every((commit, at) => !holding.includes(commit) || line.some((other, older) => older <= at && other === output)),
    },
  },
});

/** The commit of the base's line that brought a branch's tip in, or null where none did. */
export type MergeCommitOf = Implementation<typeof mergeCommitSpec>;
