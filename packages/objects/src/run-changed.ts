/**
 * What a run changed, the answer of its record read's `changed` part (`GET /api/runs/:name/record?include=changed`): each branch of its
 * result in counts and groups, before it is merged and after, with the two commits the counts lie between. The orchestrator reads it from
 * the run's place when asked (`runChangedOf`, object/changed.verb.ts). The files and their diffs are the decision's (`decide.ts`).
 */
import { Schema } from 'effect';

/** A workspace package, a top-level directory, or `(root)`, and what a branch changed in it (`Group`, branches.ts). */
export const BranchGroup = Schema.Struct({
  name: Schema.String.annotate({ description: 'The workspace package, top-level directory or (root) it is.' }),
  files: Schema.Finite.annotate({ description: 'How many files the branch changed in it.' }),
  added: Schema.Finite.annotate({ description: 'The lines the branch added in it.' }),
  removed: Schema.Finite.annotate({ description: 'The lines the branch removed in it.' }),
  binary: Schema.Finite.annotate({ description: 'How many of its changed files are binary.' }),
});

const branch = Schema.String.annotate({ description: 'The result branch.' });

/** What a run changed: a row for each branch of its result, none for a run in a folder. */
export const RunChanged = Schema.Struct({
  branches: Schema.mutable(
    Schema.Array(
      Schema.Union([
        Schema.Struct({
          branch,
          commit: Schema.String.annotate({ description: 'The commit the branch is at.' }),
          from: Schema.String.annotate({
            description:
              'The commit it is measured from: the one it shared with its base when a merge brought it in, else the latest it shares with its base or with the commit the run started from.',
          }),
          files: Schema.Finite.annotate({ description: 'How many files the branch changed.' }),
          added: Schema.Finite.annotate({ description: 'The lines the branch added.' }),
          removed: Schema.Finite.annotate({ description: 'The lines the branch removed.' }),
          binary: Schema.Finite.annotate({ description: 'How many of its changed files are binary, which have no line counts.' }),
          groups: Schema.mutable(Schema.Array(BranchGroup)).annotate({
            description: 'The parts of the repository it touched, by name; a file moved from one to another counts in both.',
          }),
        }),
        Schema.Struct({
          branch,
          error: Schema.String.annotate({ description: 'The sentence saying what the branch changed is not known.' }),
        }),
      ]),
    ),
  ).annotate({ description: 'Each branch of its result, and what it changed or why that is not known; none for a run in a folder.' }),
}).annotate({ identifier: 'RunChanged' });
export type RunChanged = typeof RunChanged.Type;
