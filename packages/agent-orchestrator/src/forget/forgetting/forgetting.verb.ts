/**
 * The engine's tasks of a run forgotten through the runtime's `forget`: by `nemia delete runs` once the run is removed
 * (`forgetTasks`), by the
 * tick for what had not settled then (`finishForgetting`), and asked without removing anything (`engineForgetting` with `yes: false`).
 * A verb, reaching the runtime through the client (`runtime-client.ts`): Effect programs that require the engine as a service
 * (`EngineService`). What `nemia delete runs` has yet to see forgotten is written down as a record of the store (the Run
 * door's `forgetting`), so a
 * pass reads it again until nothing of it is left: nothing is carried between passes.
 */
import { Cause, Effect, Exit, Result } from 'effect';
import { EngineService, ForgetRefused, type ForgetReport } from '../../runtime-client.ts';
import { engineWords, forgettingDone, forgettingOf, forgettingRefused, type EngineAnswer, type TaskKept } from './forgetting.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { removeKeyed } from '../keyed.verb.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { RunId } from '../../record/record.model.ts';

/**
 * A task of the engine's report as `EngineAnswer` keeps it: what its harness leaves and what became of its transcripts, every session's
 * together, a transcript left said once, among the transcripts.
 */
const forgottenOf = (t: ForgetReport['tasks'][number]) => {
  const records = t.sessions.flatMap((s) => s.records ?? []);
  const left = records.flatMap((r) => r.left);
  const said = new Set(left.map((one) => one.path));
  return {
    taskId: t.taskId,
    journalBytes: t.journalBytes,
    feedLines: t.feedLines,
    left: t.sessions.flatMap((s) => s.left).filter((one) => !said.has(one)),
    transcripts: {
      removed: records.reduce((n, r) => n + r.removed.length, 0),
      bytes: records.reduce((n, r) => n + r.bytes, 0),
      left,
    },
  };
};

/**
 * The tasks `ids` forgotten by the engine, their transcripts with them where they are in no folder of the person's own, or, without `yes`,
 * counted: each viewed first, one the engine has no record of — forgotten
 * already, or never filed — left out, and one not settled set waiting. The settled ones are asked of `forget` together, which refuses
 * the whole call for one task it cannot forget: that task is set refused with the runtime's words, and the rest asked again, so it costs
 * one call, and one more for each task refused on its own. A refusal that names no task, or any other failure of the engine's, is the
 * answer's `refusal`, and nothing more is asked. A view that fails sets its task refused in the runtime's words. Never fails.
 */
export const engineForgetting = Effect.fn('engineForgetting')(function* (ids: readonly string[], { yes }: { yes: boolean }) {
  const e = yield* EngineService;
  const waiting: TaskKept[] = [];
  const refused: TaskKept[] = [];
  let settled: string[] = [];
  for (const taskId of new Set(ids)) {
    const view = yield* e.view(taskId).pipe(Effect.catch((err) => Effect.sync(() => void refused.push({ taskId, why: err.message }))));
    if (!view?.state.brief) continue;
    if (view.state.settled === null) waiting.push({ taskId, why: `${taskId} has not settled yet` });
    else settled.push(taskId);
  }
  while (settled.length) {
    const asked = yield* Effect.result(e.forget(settled, yes ? { yes, records: true } : { yes }));
    if (Result.isSuccess(asked)) return { tasks: asked.success.tasks.map(forgottenOf), waiting, refused } satisfies EngineAnswer;
    const err = asked.failure;
    const taskId = err instanceof ForgetRefused ? err.taskId : undefined;
    if (taskId === undefined || !settled.includes(taskId))
      return { tasks: [], waiting, refused, refusal: err.message } satisfies EngineAnswer;
    refused.push({ taskId, why: err.message });
    settled = settled.filter((id) => id !== taskId);
  }
  return { tasks: [], waiting, refused } satisfies EngineAnswer;
});

/**
 * The tasks `taskIds` of the run `id`, whose record is gone, forgotten by the engine (`engineForgetting`), and the run's marker lifted
 * once nothing of them is left (`forgettingDone`): kept while a task waits or the engine refused, for a pass to finish
 * (`finishForgetting`), and then named on the answer. Answers what the engine did with them.
 */
export const forgetTasks = Effect.fn('forgetTasks')(function* (id: string, taskIds: readonly string[]) {
  const forgetting = forgettingOf(yield* engineForgetting(taskIds, { yes: true }), taskIds);
  if (!forgettingDone(forgetting)) return { ...forgetting, marker: yield* (yield* RunDoor).forgetting.where(RunId.read(id)) };
  yield* (yield* RunDoor).forgetting.lift(RunId.read(id));
  return forgetting;
});

/** A line of what a pass forgot of removed runs (`finishForgetting`): a warning where the engine refused. */
export type ForgettingLine = { text: string; warn?: true };

/** What fails while a removed run is finished, as the line that says it. */
const failedLine = (words: string, cause: Cause.Cause<unknown>) =>
  ({ text: `${words}: ${(Cause.squash(cause) as Error).message}`, warn: true }) satisfies ForgettingLine;

/**
 * One removed run finished: its files, then its tasks. Its tasks are forgotten where its files do not go too, the marker kept then for the
 * files. Answers its line where there is something to say. Never fails.
 */
const finishedRun = (id: string) =>
  Effect.gen(function* () {
    const { runs, forgetting: markers } = yield* RunDoor;
    if (yield* runs.exists(RunId.read(id))) return [];
    const taskIds = yield* markers.read(RunId.read(id));
    if (!taskIds) return [];
    const files = yield* Effect.exit(removeKeyed(yield* StoreRoot, id, { taskIds, fate: 'delete' }));
    if (Exit.isFailure(files)) {
      yield* engineForgetting(taskIds, { yes: true });
      return [failedLine(`${id} (removed): its files could not be removed`, files.cause)];
    }
    const forgetting = yield* forgetTasks(id, taskIds);
    const refused = forgettingRefused(forgetting);
    if (!forgetting.forgotten.length && !refused) return [];
    return [
      { text: `${id} (removed): ${engineWords(forgetting, { id })}`, ...(refused ? { warn: true as const } : {}) },
    ] satisfies ForgettingLine[];
  }).pipe(Effect.catchCause((cause) => Effect.succeed([failedLine(`${id} (removed): it was not finished on this pass`, cause)])));

/**
 * Once a pass: for each run `nemia delete runs` left a marker of whose record is gone, what is still under its id removed (`removeKeyed`,
 * which spares the files that delete kept), its tasks forgotten that have settled
 * since, and the marker
 * lifted when none is left (`forgetTasks`). A marker beside a record is a `nemia delete runs` not finished, and is not
 * touched: the run is still
 * listed, and its views are read. Answers a line for each run the engine forgot something of, or refused; none when there is no marker,
 * and then the engine is not asked. One run that fails is
 * its own line, and stops no other. Never fails.
 */
export const finishForgetting = () =>
  Effect.gen(function* () {
    const lines = yield* Effect.forEach(yield* (yield* RunDoor).forgetting.list(), finishedRun);
    return lines.flat();
  }).pipe(Effect.catchCause((cause) => Effect.succeed([failedLine('the tasks of removed runs were not forgotten on this pass', cause)])));
