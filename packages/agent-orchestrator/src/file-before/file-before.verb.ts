/**
 * A read of a step's files as its closeouts named them (`namedRead`, `pairedTries`): what is known of each, off the store's rows once the
 * step is done and off the disk while it is at work (`namedProducts`), and the pair of each picture. The api composes it with a step's
 * tries where the request asks its files, and a decision asks it of each step waiting on a person. A verb: the store reads the pairs
 * beneath it (`filesPaired`), and how a picture compared to the run's base is kept on its row here, so it is compared once.
 */
import { Effect } from 'effect';
import { PlaceService } from '../place/place.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { Run } from '../record/record.ts';
import type { StepTry } from '../resource/tries.verb.ts';
import { nameUnder, type StepArtifact } from '../step-files/step-files.ts';
import { RunId } from '../record/record.model.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { namedProducts } from '../store-files/read.verb.ts';
import { filesPaired } from './file-before.store.ts';

/**
 * The files each of a step's closeouts named, each with what is known of it and its pair (`filesPaired`), read for all of them together.
 * @param run The run's record.
 * @param step The step's name.
 * @param lists The files of each closeout, as `filesNamed` gives them.
 */
export const namedRead = Effect.fn('namedRead')(function* (run: Run, step: string, lists: readonly (readonly StepArtifact[])[]) {
  const home = yield* StoreRoot;
  const dir = artifactsDir(home, run, step);
  const paths = lists.flatMap((files) => files.flatMap((file) => nameUnder(file.path, dir) ?? []));
  const rows = yield* namedProducts(run.id, step, paths);
  const { paired, compared } = yield* filesPaired(home, yield* PlaceService, run, step, lists, rows);
  yield* Effect.ignoreCause((yield* RunDoor).products.compared(RunId.read(run.id), step, compared));
  return paired;
});

/**
 * `tries` as they were read, the files of each closeout with what is known of them and their pairs (`namedRead`). Fails with `NotFound` for
 * a run the store does not have.
 * @param runId The run's id.
 * @param step The step's name.
 * @param tries The step's tries, as `stepTries` or `stepTry` read them.
 */
export const pairedTries = Effect.fn('pairedTries')(function* (runId: string, step: string, tries: readonly StepTry[]) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const lists = yield* namedRead(
    run,
    step,
    tries.map((t) => t.closeout?.artifacts ?? []),
  );
  return tries.map((t, i) => (t.closeout ? { ...t, closeout: { ...t.closeout, artifacts: lists[i] ?? [] } } : t)) satisfies StepTry[];
});
