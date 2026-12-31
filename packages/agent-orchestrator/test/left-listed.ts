/** What a run left on the disk listed into its rows once, for a store no daemon sweeps, and the disk's sweep, which takes their sizes. */
import { Effect } from 'effect';
import { StoreRoot } from '../src/config/root.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { RunDoor } from '../src/runs/runs.store.ts';

export { diskOnce, freshDiskMemory } from '../src/disk/disk.verb.ts';

/**
 * What the run `id` of the store `root` left on the disk listed into its rows, as the daemon's sweep lists it, nothing its closeouts
 * named asked of the runtime.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const leftListed = (root: string, id: string) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const { products } = yield* RunDoor;
      return yield* products.list(RunId.read(id), () => Effect.succeed([]));
    }).pipe(Effect.provideService(StoreRoot, root)),
  );
