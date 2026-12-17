/**
 * A run's steps, read as a program (`stepsOf`): the steps the record names by digest, read from the frozen store at the store's root
 * the program is given (`StoreRoot`) and remembered by that digest, or for a run that has filed nothing and names none, its folder
 * read through the Workflow door as it stands. A verb, since the door reaches `record.store.ts`, which no store beneath it may close a
 * cycle over (`test/boundary.test.ts`); where a run's steps are read from is pure (`stepsReadOf`, `steps.ts`).
 */
import { Cause, Effect, Exit, Option } from 'effect';
import { orderSteps } from '../workflow.ts';
import { StoreRoot } from '../config/root.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { WorkflowDir } from '../folder/folder.model.ts';
import { Invalid, type Refusal } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { tried } from '../runtime-client.ts';
import { type Run } from '../record/record.ts';
import { frozenStepsAt } from '../frozen/steps.store.ts';
import { noFrozenSteps, stepsReadOf, UnloadedFolder, unloadedFolder, unreadSteps } from './steps.ts';
import { hasStarted } from '../wait/wait.ts';
import type { ParentRun } from '../wait/wait.ts';

/**
 * The run's steps, in the order they run: the steps it froze at `nemia start`, read by their digest from the frozen store.
 *
 * The folder is read only for a run that has filed nothing and froze no steps, never for a run `nemia start` froze, so nothing written
 * into the folder after `nemia start` reaches it: through the Workflow door, with the run's places and its repository's, with no hires,
 * since such a record names no factory. A run that has filed and names no frozen steps is refused `Invalid`. Given no root, a read fails
 * `Invalid` naming how to give one; a folder that does not load, or frozen steps that do not read (`unreadSteps`) — any failure or
 * defect of the read but an interruption — fails `UnloadedFolder`, which leaves that run alone out of a pass or a list.
 * @param run The run's record.
 */
export const stepsOf = (run: Run) => {
  const read = stepsReadOf({ frozen: run.stepsFiles !== undefined, filed: hasStarted(run) });
  return Effect.gen(function* () {
    const root = yield* Effect.serviceOption(StoreRoot);
    if (Option.isNone(root))
      return yield* Effect.fail(
        new Invalid({
          details: { kind: 'Run', name: run.id },
          message: `run ${run.id}'s steps were read with no store root: provide StoreRoot where the program is composed (storeRootLayer, src/config/root.store.ts).`,
        }),
      );
    if (read === 'refused') return yield* Effect.fail(noFrozenSteps(run));
    if (run.stepsFiles !== undefined) {
      const hex = run.stepsFiles;
      return yield* tried(() => frozenStepsAt(root.value, hex)).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause) ? Effect.failCause(cause) : Effect.fail(unreadSteps(run, hex, wordsOf(Cause.squash(cause)))),
        ),
      );
    }
    const door = yield* WorkflowDoor;
    const steps = yield* Effect.suspend(() =>
      door.workflows.read(WorkflowDir.read(run.workflowDir), { repo: run.repo, home: root.value }),
    ).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.failCause(cause)
          : Effect.fail(new UnloadedFolder(run, 'spec.workflowDir', wordsOf(Cause.squash(cause)))),
      ),
    );
    return orderSteps(steps);
  });
};

const wordsOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Why the tick leaves `run` out of its pass, read now: the words of its steps that do not read, an unfrozen folder that does not load or
 * the steps it froze (`unloadedFolder`); undefined for a run whose steps read. Fails any other refusal.
 * @param run The run's record.
 */
export const unloadedOf = (run: Run) =>
  stepsOf(run).pipe(
    Effect.as(undefined),
    Effect.catchIf(
      (err) => err instanceof UnloadedFolder,
      (err) => Effect.succeed(unloadedFolder(err)),
    ),
  );

/**
 * The run's steps (`stepsOf`), or why they do not read, an unfrozen folder that does not load or the steps it froze (`unloaded`,
 * `UnloadedFolder`'s own words): for a reader that goes on without the steps and says why. Fails any other refusal, so a read given no
 * store root is refused, never read as no steps.
 * @param run The run's record.
 */
export const stepsOrWhy = (run: Run) =>
  stepsOf(run).pipe(
    Effect.map((steps) => ({ steps })),
    Effect.catchIf(
      (err) => err instanceof UnloadedFolder,
      (err) => Effect.succeed({ unloaded: err.why }),
    ),
  );

/**
 * The run's steps (`stepsOf`), or none for a run whose steps do not read, an unfrozen folder or the steps it froze (`UnloadedFolder`):
 * for a read that judges nothing of the run, as a pause's finishing tasks and held checks are. Fails any other refusal.
 * @param run The run's record.
 */
export const stepsOrNone = (run: Run) =>
  stepsOf(run).pipe(
    Effect.catchIf(
      (err) => err instanceof UnloadedFolder,
      () => Effect.succeed([]),
    ),
  );

/**
 * Each run's steps (`stepsOrNone`), read once, by its id: for the synchronous reads of a pass or a list, which are handed a lookup
 * (`(run) => among.get(run.id) ?? []`) rather than reading the folder once per helper.
 * @param runs The runs' records.
 */
export const stepsAmong = (runs: readonly Run[]) =>
  Effect.map(
    Effect.forEach(runs, (run) => Effect.map(stepsOrNone(run), (steps) => [run.id, steps] as const)),
    (pairs) => new Map(pairs),
  );

/**
 * A run another waits on, as its record (`RunDoor`) says it, no git read: the record, when the store has one. What `nemia start --after`
 * refuses an edge by (`afterRefusal`), and where `parentOf` starts. A record whose steps do not read, an unfrozen folder or the steps
 * it froze, says why (`unread`, `UnloadedFolder`'s own words, as `stepsOrWhy` keeps them). Fails with any other refusal of its steps'
 * read.
 * @param id The waited-on run's id, as given.
 */
export const parentRecord = (id: string) =>
  Effect.gen(function* () {
    const read = yield* Effect.exit(
      Effect.flatMap(
        tried(() => RunId.read(id)),
        (runId) => Effect.flatMap(RunDoor, (door) => door.runs.read(runId)),
      ),
    );
    if (Exit.isFailure(read)) return Cause.hasInterruptsOnly(read.cause) ? yield* Effect.interrupt : {};
    const record = read.value;
    const frozen = yield* stepsOrWhy(record);
    return 'unloaded' in frozen ? { record, unread: frozen.unloaded } : { record };
  }) satisfies Effect.Effect<Pick<ParentRun, 'record' | 'unread'>, Refusal> as Effect.Effect<Pick<ParentRun, 'record' | 'unread'>, Refusal>;
