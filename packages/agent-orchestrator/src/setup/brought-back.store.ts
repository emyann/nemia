/**
 * What a verb that takes a person's ask of a torn-down run says of its pruned mark (`broughtBack`): the write of the ask takes it back,
 * and the next pass makes its worktree again (`setUp`, `setup.verb.ts`); and how a write that lost a race to a prune, or to anything else
 * that moved the run, is refused (`unlessRaced`). A file of its own, since the pass files merges and a merge is one of those verbs.
 */
import fs from 'node:fs';
import { Clock, Effect } from 'effect';
import { isRepositoryRun, type AskWritten, type Run, type TakesMark } from '../record/record.ts';
import { Conflict } from '../refusal/refusal.ts';

/** How long after a prune began its removal may still be at work on a worktree that stands. */
const REMOVING_MS = 2 * 60_000;

/**
 * The refusal of an ask of a run being pruned, as `Raced`: its removal may still be at work, or its mark was put between the verb's read
 * and its write (`AskWritten.pruned`). Asked again, the ask reads the mark and takes it back.
 * @param id The run.
 */
const pruningNow = (id: string) =>
  new Conflict({
    message: `${id} is being pruned now: its worktrees are still being removed. Ask again in a moment.`,
    details: { kind: 'Run', name: id, causes: [{ reason: 'Raced' }] },
  });

/**
 * What an ask judged good adds to its write (`asks.write`): for a run that is pruned, that the write takes the mark back, in one
 * transaction with the ask, so the next pass makes its worktree again; nothing for a run nobody pruned, whose ask the write then refuses
 * if a mark was put since (`AskWritten.pruned`). Writes nothing itself. Refused as `Raced` (`pruningNow`) while the removal that marked
 * the run may still be at work.
 * @param run The run the ask is of, as the verb read it.
 */
export const broughtBack = Effect.fn('broughtBack')(function* (run: Run) {
  if (!run.pruned) return {} satisfies TakesMark;
  const since = (yield* Clock.currentTimeMillis) - (Date.parse(run.pruned.at) || 0);
  const standing = Object.values(run.steps).some((step) => step.workspace !== undefined && fs.existsSync(step.workspace));
  if (since < REMOVING_MS && isRepositoryRun(run) && run.isolate && standing) return yield* Effect.fail(pruningNow(run.id));
  return { unprune: true } satisfies TakesMark;
});

/**
 * The refusal of an ask of a run that moved from the stamp it was judged at (`AskWritten.moved`), as `Raced`: the step may wait at its gate
 * no more. Asked again, the ask is judged on the run as it stands, and refused for good where the gate is over.
 * @param id The run.
 */
const movedSince = (id: string) =>
  new Conflict({
    message: `${id} moved on while its gate was being answered, so nothing was sent back. See where the run stands, and answer again if the step still waits at its gate.`,
    details: { kind: 'Run', name: id, causes: [{ reason: 'Raced' }] },
  });

/**
 * The refusal of an ask that would continue a session whose transcript was let go after the verb read the run (`AskWritten.letGo`), as
 * `Raced`. Asked again, it is refused for good, and names the fresh try.
 * @param id The run.
 */
const letGoSince = (id: string) =>
  new Conflict({
    message: `the transcripts of ${id} were let go while the try was asked, so it cannot continue its session. Ask a fresh one with --fresh.`,
    details: { kind: 'Run', name: id, causes: [{ reason: 'Raced' }] },
  });

/**
 * What the write of an ask did, refused as `Raced` where the run was pruned after the verb read it (`AskWritten.pruned`), moved from the
 * stamp the ask was judged at (`AskWritten.moved`), or let the session it continues go (`AskWritten.letGo`): what every verb that asks
 * `broughtBack` writes its ask through.
 * @param id The run.
 * @param write The write of the ask, carrying what `broughtBack` answered.
 */
export const unlessRaced = <E, R>(id: string, write: Effect.Effect<AskWritten, E, R>) =>
  Effect.flatMap(write, (written) => {
    const lost = written.written
      ? undefined
      : written.pruned
        ? pruningNow(id)
        : written.moved
          ? movedSince(id)
          : written.letGo
            ? letGoSince(id)
            : undefined;
    return lost === undefined ? Effect.succeed(written) : Effect.fail(lost);
  });
