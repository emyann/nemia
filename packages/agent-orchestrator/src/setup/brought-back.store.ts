/**
 * What a verb that takes a person's ask of a torn-down run does first: its pruned mark is taken back (`broughtBack`), and the next pass
 * makes its worktree again (`setUp`, `setup.verb.ts`). A file of its own, since the pass files merges and a merge is one of those verbs.
 */
import fs from 'node:fs';
import { Clock, Effect } from 'effect';
import { isRepositoryRun, type Run } from '../record/record.ts';
import { RunId } from '../record/record.model.ts';
import { Conflict } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';

/** How long after a prune began its removal may still be at work on a worktree that stands. */
const REMOVING_MS = 2 * 60_000;

/**
 * The pruned mark of a run taken back, for an ask judged good and about to be written: the next pass then makes its worktree again. Nothing
 * for a run nobody pruned. Refused as `Raced` while the removal that marked it may still be at work.
 * @param run The run the ask is of, as the verb read it.
 */
export const broughtBack = Effect.fn('broughtBack')(function* (run: Run) {
  if (!run.pruned) return;
  const since = (yield* Clock.currentTimeMillis) - (Date.parse(run.pruned.at) || 0);
  const standing = Object.values(run.steps).some((step) => step.workspace !== undefined && fs.existsSync(step.workspace));
  if (since < REMOVING_MS && isRepositoryRun(run) && run.isolate && standing)
    return yield* Effect.fail(
      new Conflict({
        message: `${run.id} is being pruned now: its worktrees are still being removed. Ask again in a moment.`,
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'Raced' }] },
      }),
    );
  yield* (yield* RunDoor).runs.prune(RunId.read(run.id), undefined);
});
