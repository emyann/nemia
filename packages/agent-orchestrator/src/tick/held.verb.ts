/**
 * A person's verbs a pass or `nemia cancel` asks of the engine for a task it read — stop it (`stopAsked`), close it (`closeHeld`), answer
 * it (`answerHeld`), close every task of a run that waits for a word (`closeWaitingTasks`), and the sweep of a pass, which closes those
 * nobody is to answer (`closeHeldOpen`, over the pass's closer, `closerOf`) — each an Effect that succeeds once asked, and says the
 * engine's refusal in its words where it refused: the task moved since it was read, so a refusal is a note, not a failure. A verb,
 * reaching the runtime through the client (`runtime-client.ts`).
 */
import { Cause, Clock, Effect, Exit } from 'effect';
import { asked, type Engine, type TaskView } from '../runtime-client.ts';
import type { Run } from '../record/record.ts';
import { waitsForWord } from '../views/views-words.ts';
import { holdsOpen } from '../gate/gate.ts';
import { filedWithout } from '../omitted/omitted.ts';
import { heldTaskAct, heldTasksOf, setAsideTold } from '../held-task/held-task.ts';
import type { RunRead } from './told.verb.ts';

/**
 * Undefined once the engine's verb `verb`, `ask`, succeeds; the message of what it refused with (`asked`: an error whose `exitCode` is 2);
 * anything else it failed with is the Effect's defect.
 */
const refusedWords = Effect.fnUntraced(function* <E>(verb: string, ask: Effect.Effect<unknown, E>) {
  const done = yield* Effect.exit(asked(verb, ask));
  if (Exit.isSuccess(done)) return undefined;
  const err = Cause.squash(done.cause);
  if ((err as { exitCode?: number }).exitCode === 2) return (err as Error).message;
  return yield* Effect.die(err);
});

/**
 * Ask the engine to stop a task (`e.stop`): undefined once asked, and the engine's refusal in its words where it refused — the task
 * settled, or was asked to stop, since the caller read it, so what the stop was for is met. Any other error is the engine's, and the
 * Effect dies of it.
 */
export const stopAsked = Effect.fn('stopAsked')(function* (e: Engine, taskId: string) {
  return yield* refusedWords('stop', e.stop(taskId));
});

/**
 * Close a task held open that waits for a word (`e.close`): undefined once closed, and the engine's refusal in its words where it refused
 * — the task was answered, settled or stopped since this pass read it. The next pass reads the task again. Any other error is the
 * engine's, and the Effect dies of it.
 */
export const closeHeld = Effect.fn('closeHeld')(function* (e: Engine, taskId: string) {
  return yield* refusedWords('close', e.close(taskId));
});

/**
 * Answer a task held open that waits for a word (`e.answer`), with a turn's cap where there is one — the turn's own `config`, laid over
 * the filing's by the runtime — and the turn's own priority: undefined once answered, as `closeHeld`. `text` is a continue's brief, which
 * the runtime hands the session it continues as the turn's words; the tools, the model and the fence stay the task's, as filed.
 * @param e The engine the task is held on.
 * @param taskId The task held open that waits for a word.
 * @param text The turn's words: the continue's brief.
 * @param budgetUsd The turn's cap, or undefined where it has none.
 * @param priority The turn's priority at admission: a person's turn at `ASKED_PRIORITY`.
 */
export const answerHeld = Effect.fn('answerHeld')(function* (
  e: Engine,
  taskId: string,
  text: string,
  budgetUsd: number | undefined,
  priority: number,
) {
  return yield* refusedWords('answer', e.answer(taskId, text, { ...(budgetUsd === undefined ? {} : { config: { budgetUsd } }), priority }));
});

/**
 * The pass's closer of the tasks held open that wait for a word: `closeWaiting` closes one, and answers with the engine's refusal as a
 * note of the step's, or undefined once closed; `awaitsWord` says whether a task still waits for one, which one closed on this pass does
 * not.
 */
export type Closer = {
  closeWaiting: (name: string, taskId: string) => Effect.Effect<string | undefined>;
  awaitsWord: (taskId: string | null | undefined) => boolean;
};

/**
 * The pass's closer (`Closer`), with the tasks waiting for a word as the pass read them (`waits`) and those it closed (`closed`).
 */
export type PassCloser = Closer & { waits: (taskId: string) => boolean; closed: Set<string> };

/**
 * One closer for the pass: every close it makes, the sweep's and the filings', counted in one `closed`. Whether a task waits is read off
 * the run's own read, and, for one that read left out, an earlier try of a step with no budget, off what the runtime's tick reported: it
 * reports every task not settled, so one it does not name waits for nothing, and no journal is read for it.
 * @param e The engine the tasks are held on.
 * @param views The views the pass read of the run's tasks.
 * @param reported The views the runtime's last tick reported, by task id; left out, the run's own read is all there is.
 */
export const closerOf = (e: Engine, views: ReadonlyMap<string, TaskView>, reported: ReadonlyMap<string, TaskView> = new Map()) => {
  const waits = (taskId: string) => waitsForWord(views.has(taskId) ? views : reported)(taskId);
  const closed = new Set<string>();
  const closeWaiting = Effect.fnUntraced(function* (name: string, taskId: string) {
    const refused = yield* closeHeld(e, taskId);
    if (!refused) closed.add(taskId);
    return refused && `${name}: ${refused}`;
  });
  const awaitsWord = (taskId: string | null | undefined) => Boolean(taskId && waits(taskId) && !closed.has(taskId));
  return { closeWaiting, awaitsWord, waits, closed } satisfies PassCloser as PassCloser;
};

/** What the sweep of a run's held tasks reads of the pass: the run's steps, and what says whether a person's word moves each. */
type HeldRead = Pick<RunRead, 'steps' | 'phaseOf' | 'signedOff' | 'asked' | 'spendOf' | 'verdictOf'>;

/** Each task of the run that waits for a word and is to be closed (`heldTaskAct`), by its step, and whether the step has left it behind. */
const closesDue = (run: Run, r: HeldRead, closer: PassCloser) =>
  r.steps.flatMap((step) => {
    const record = run.steps[step.name];
    const current = record?.taskId ?? null;
    const wordAwaited = () =>
      filedWithout(run, step.name) === undefined && holdsOpen(step, run, r.phaseOf, r.signedOff, r.asked, r.steps, r.spendOf, r.verdictOf);
    return (record ? heldTasksOf(record) : [])
      .filter((task) => closer.waits(task))
      .map((task) => ({ step: step.name, task, behind: task !== current }))
      .filter(({ task, behind }) => heldTaskAct({ task, current, waits: true, wordAwaited: !behind && wordAwaited() }) === 'close');
  });

/**
 * Close each task a step filed held open that waits for a word nobody is to give (`heldTaskAct`): the step's own where no word is awaited
 * (`holdsOpen`) or its follower was filed without it, and any its step has left behind, whatever moved the step on. Judged off the record
 * and the tasks as they stand, so a task left behind before a restart, or by an older release, is closed as any other.
 *
 * One left behind is told on its try first (`EarlierTry.setAside`) and closed by the pass that reads the record saying so: a pass killed
 * between the two leaves a task still waiting, which the next closes, and never one closed that the record says nothing of.
 * @param run The run, whose record the tries are told on.
 * @param r What the pass read of it.
 * @param closer The pass's closer.
 */
export const closeHeldOpen = Effect.fn('closeHeldOpen')(function* (run: Run, r: HeldRead, closer: PassCloser) {
  const notes: string[] = [];
  const at = new Date(yield* Clock.currentTimeMillis).toISOString();
  let told = false;
  for (const { step, task, behind } of closesDue(run, r, closer)) {
    const record = run.steps[step];
    const tries = behind && record ? setAsideTold(record, task, at) : undefined;
    if (record && tries) {
      run.steps[step] = { ...record, tries };
      told = true;
      notes.push(`${step}: ${task} is set aside, never answered: its step went on without a word on it`);
      continue;
    }
    const refused = yield* closer.closeWaiting(step, task);
    if (refused) notes.push(refused);
  }
  return { notes, told };
});

/**
 * Close each task of the run held open that waits for a word, for a verb that ends what the run waits on — `nemia cancel`, `nemia
 * delete runs` — at once rather than on the next pass. A close is no stop: nothing is running, and the engine settles the task as it
 * signed. A step's current task can wait, and so can one it left behind, until a pass closes it (`closeHeldOpen`): a merge moves a step
 * past the loop on without closing its task. What the engine refuses is returned, worded, and a cancelled run's next pass closes it again.
 * @param e The engine the tasks are held on.
 * @param run The run called off or deleted.
 * @param views The engine's views of the run's tasks, each earlier try's among them.
 */
export const closeWaitingTasks = Effect.fn('closeWaitingTasks')(function* (e: Engine, run: Run, views: ReadonlyMap<string, TaskView>) {
  const waits = waitsForWord(views);
  const refused: string[] = [];
  for (const [name, record] of Object.entries(run.steps)) {
    for (const task of heldTasksOf(record).filter(waits)) {
      const said = yield* closeHeld(e, task);
      if (said) refused.push(`${name}: ${said}`);
    }
  }
  return refused;
});
