/**
 * What a verb that takes a person's ask of a torn-down run says of its pruned mark (`broughtBack`): the write of the ask takes it back,
 * and the next pass makes its worktree again (`setUp`, `setup.verb.ts`). A file of its own, since the pass files merges and a merge is one
 * of those verbs.
 */
import fs from 'node:fs';
import { Clock, Effect } from 'effect';
import { isRepositoryRun, type Run, type TakesMark } from '../record/record.ts';
import { Conflict } from '../refusal/refusal.ts';

/** How long after a prune began its removal may still be at work on a worktree that stands. */
const REMOVING_MS = 2 * 60_000;

/**
 * What an ask judged good adds to its write (`asks.write`): for a run that is pruned, that the write takes the mark back, in one
 * transaction with the ask, so the next pass makes its worktree again; nothing for a run nobody pruned. Writes nothing itself. Refused as
 * `Raced` while the removal that marked the run may still be at work.
 * @param run The run the ask is of, as the verb read it.
 */
export const broughtBack = Effect.fn('broughtBack')(function* (run: Run) {
  if (!run.pruned) return {} satisfies TakesMark;
  const since = (yield* Clock.currentTimeMillis) - (Date.parse(run.pruned.at) || 0);
  const standing = Object.values(run.steps).some((step) => step.workspace !== undefined && fs.existsSync(step.workspace));
  if (since < REMOVING_MS && isRepositoryRun(run) && run.isolate && standing)
    return yield* Effect.fail(
      new Conflict({
        message: `${run.id} is being pruned now: its worktrees are still being removed. Ask again in a moment.`,
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'Raced' }] },
      }),
    );
  return { unprune: true } satisfies TakesMark;
});
