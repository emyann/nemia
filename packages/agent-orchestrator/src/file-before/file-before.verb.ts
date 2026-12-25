/**
 * A read of a step's tries with the pair of each picture their closeouts named (`pairedTries`), which the api composes where the files are
 * asked.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { PlaceService } from '../place/place.store.ts';
import type { StepTry } from '../resource/tries.verb.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { filesPaired } from './file-before.store.ts';

/**
 * `tries` as they were read, the files of each closeout with their pairs laid on them (`filesPaired`), the run's place asked for all of
 * them together. Fails with `NotFound` for a run the store does not have.
 * @param runId The run's id.
 * @param step The step's name.
 * @param tries The step's tries, as `stepTries` or `stepTry` read them.
 */
export const pairedTries = Effect.fn('pairedTries')(function* (runId: string, step: string, tries: readonly StepTry[]) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const lists = yield* filesPaired(
    yield* StoreRoot,
    yield* PlaceService,
    run,
    step,
    tries.map((t) => t.closeout?.artifacts ?? []),
  );
  return tries.map((t, i) => (t.closeout ? { ...t, closeout: { ...t.closeout, artifacts: lists[i] ?? [] } } : t)) satisfies StepTry[];
});
