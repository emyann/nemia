/**
 * The one branch a run's committed work is read at (agent-orchestrator, src/repository/repository.ts): of its result's branches
 * (`results`, `resultBranchesOf`), or, while its last steps have none yet, of every branch its steps were cut (`cut`), each list with no
 * branch twice. A run with several is never read at one of them picked for the caller: it is refused, and the door names them, each
 * readable as a ref.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The branch a run is read at, or why no one branch is: it has none, or several. */
export type RunBranchRead = { readonly branch: string } | { readonly refused: 'none' | 'several' };

const runBranchReadSpec = spec<(results: readonly string[], cut: readonly string[]) => RunBranchRead>({
  ensures: {
    itsOneResult: {
      description: 'A run whose result is on one branch is read at that branch, whatever other branches its steps were cut',
      condition: ({ input: [results], output }) => results.length !== 1 || ('branch' in output && output.branch === results.at(0)),
    },
    itsOneBranchBeforeAResult: {
      description: 'A run with no result yet whose steps were cut one branch is read at that branch',
      condition: ({ input: [results, cut], output }) =>
        results.length !== 0 || cut.length !== 1 || ('branch' in output && output.branch === cut.at(0)),
    },
    noneExactlyWhenNoBranch: {
      description: 'A run is said to have no branch exactly when neither its result nor any of its steps has one',
      condition: ({ input: [results, cut], output }) =>
        ('refused' in output && output.refused === 'none') === (results.length === 0 && cut.length === 0),
    },
    severalNeverPicked: {
      description: 'A run is refused as on several branches exactly when its result is on several, or it has no result and its steps are',
      condition: ({ input: [results, cut], output }) =>
        ('refused' in output && output.refused === 'several') === (results.length > 1 || (results.length === 0 && cut.length > 1)),
    },
  },
});

/** `runBranchRead`'s type, which `src/repository/repository.ts` takes. */
export type RunBranchReadOf = Implementation<typeof runBranchReadSpec>;
