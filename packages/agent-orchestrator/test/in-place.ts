/**
 * A run as the store holds one started before every run in a repository had worktrees of its own: its steps worked in the repository's
 * checkout, on its base branch, and it cut nothing. No start makes one any more, so a test makes it of a run started as any is.
 */
import { Effect } from 'effect';
import { plantRun, runRecord } from '../testing.ts';
import { PlaceService } from '../src/place/place.store.ts';

/**
 * The run `id` of the store `root` left as one that worked in its checkout: its worktrees and branches removed, each step it filed
 * recorded in the repository on `base`, and `isolate` false.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param runPlaced The test's own runner of a program that asks the place.
 * @param base The branch the repository's checkout is on.
 */
export const leftInCheckout = async (
  root: string,
  id: string,
  runPlaced: (program: Effect.Effect<void, never, PlaceService>) => Promise<unknown>,
  base = 'main',
) => {
  const run = runRecord(root, id);
  const repo = run.repo!;
  const steps = Object.values(run.steps);
  const workspaces = [...new Set(steps.flatMap((step) => step.workspace ?? []))];
  const branches = [...new Set(steps.flatMap((step) => step.branch ?? []))];
  if (workspaces.length)
    await runPlaced(Effect.flatMap(PlaceService, (place) => Effect.map(place.ask('remove', { repo, workspaces, branches }), () => {})));
  for (const step of steps) if (step.workspace) Object.assign(step, { workspace: repo, branch: base });
  plantRun(root, id, JSON.stringify({ ...run, isolate: false }));
  return runRecord(root, id);
};
