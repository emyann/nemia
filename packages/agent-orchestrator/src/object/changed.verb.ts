/**
 * What a run changed, as its record read serves it (`RunChanged`, objects): each branch of its result in counts and groups, with the commit
 * it is at and the commit it was measured from, before it is merged and after. Read from the run's place when asked: the object's status
 * holds none of it, and the files and their diffs are the decision's (`decision.verb.ts`).
 */
import { Effect } from 'effect';
import type { RunChanged } from 'objects';
import { branchesChanged } from '../branches/changes.store.ts';
import { branchesToRead, countsOf, resultBranchesOf } from '../branches/index.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun, namesInOrder, type Run } from '../record/record.ts';
import { stepsOrWhy } from '../steps/steps.verb.ts';

/** What a run changed, or why it is not judged, in the words the list says it with. */
type RunChangedAnswer = RunChanged | { unjudged: string };

/**
 * What the run's branches changed (`RunChanged`): those its decision shows (`branchesToRead`), none for a folder run; or, where its steps do
 * not read, why it is not judged (`{ unjudged }`). A program over the place and the store's root.
 * @param run The run.
 */
export const runChangedOf = Effect.fn('runChangedOf')(function* (run: Run) {
  if (!isRepositoryRun(run)) return { branches: [] } satisfies RunChangedAnswer as RunChangedAnswer;
  const read = yield* stepsOrWhy(run);
  if ('unloaded' in read) return { unjudged: read.unloaded } satisfies RunChangedAnswer as RunChangedAnswer;
  const worked = namesInOrder(run, read.steps).map((name) => run.steps[name]?.branch);
  const asked = branchesToRead(resultBranchesOf(run, read.steps), worked, run.isolate ? run.branch : undefined);
  const changed = yield* branchesChanged(yield* PlaceService, run, asked);
  const answer: RunChangedAnswer = {
    branches: changed.map((one) =>
      'error' in one
        ? { branch: one.branch, error: one.error }
        : { branch: one.branch, commit: one.commit, from: one.from, ...countsOf(one.radius), groups: one.radius.groups },
    ),
  };
  return answer;
});
