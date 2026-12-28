/**
 * The pass's write of the long-lived sessions' rows (`session_attempts`), once a step, after its last tick of the runtime: off the views
 * that tick reported, a row for each attempt that started under a memory limit, filled in with its memory once it ended. A task that
 * settles leaves the runtime's report, so its last attempt's end is in no view: the row still open is what finds it (`attemptsGone`), and
 * its task is viewed then, once. Level-triggered: what is due is read off the rows and the views on every step, so a daemon started again
 * writes nothing twice and misses no attempt it had a row for. A step on which no long-lived session moved reads the rows of the sessions
 * running and of the attempts open, writes nothing, views no task and opens no journal.
 */
import { Clock, Effect, Result } from 'effect';
import { TokenDoor } from '../token/token.store.ts';
import type { Engine, TaskView } from '../runtime-client.ts';
import { attemptsHeld, attemptsWritten, type AttemptHeld } from './rows.store.ts';
import { attemptsDue, attemptsGone, attemptsOfView, type SeenAttempt, type SessionIdentity } from './session-attempts.ts';

/** Who the session of `task` is, off its token (`SessionIdentity`): the task itself, by its id, where the store keeps none. */
const identityOf = Effect.fnUntraced(function* (task: string) {
  const token = yield* (yield* TokenDoor).tokens.of(task);
  if (token === null) return { kind: 'task', name: task, factory: null } satisfies SessionIdentity;
  return { kind: token.holds === 'program' ? 'program' : 'agent', name: token.agent, factory: token.factory } satisfies SessionIdentity;
});

/** The tasks of `rows`, each once. */
const tasksOf = (rows: readonly { readonly task: string }[]) => [...new Set(rows.map((row) => row.task))];

/**
 * What the rows hold and the views show, and the open rows of an attempt found nowhere (`lost`): the task of each open row no reported view
 * shows is viewed once, and its rows read whole. A task whose journal does not read is left out, its rows open for a later step.
 */
const lookedAt = Effect.fnUntraced(function* (e: Engine, reported: readonly SeenAttempt[]) {
  const held = yield* attemptsHeld(tasksOf(reported));
  const gone = new Set(attemptsGone(held, reported));
  if (gone.size === 0) return { held, seen: reported, lost: [] satisfies AttemptHeld[] };
  const read: string[] = [];
  const seen = new Map(reported.map((a) => [a.key, a]));
  for (const task of tasksOf(held.filter((h) => gone.has(h.key)))) {
    const view = yield* Effect.result(e.view(task));
    if (Result.isFailure(view)) continue;
    read.push(task);
    for (const attempt of attemptsOfView(view.success)) seen.set(attempt.key, attempt);
  }
  const whole = yield* attemptsHeld([...tasksOf(reported), ...read]);
  const shown = [...seen.values()];
  const nowhere = new Set(attemptsGone(whole, shown));
  return { held: whole, seen: shown, lost: whole.filter((h) => nowhere.has(h.key) && read.includes(h.task)) };
});

/**
 * The rows of the long-lived sessions' attempts brought up to what the runtime shows, and how many were written. A row is given who its
 * session is as it is made, since a token goes some time after its task settles. An attempt forgotten before its end was read has its row
 * closed on the day that is found, its figures not measured.
 * @param e The engine, which a task gone from the report is viewed with: the runtime's own word, never a view kept from the report.
 * @param views The views the step's last tick of the runtime reported.
 */
export const sessionAttemptsWritten = Effect.fn('sessionAttemptsWritten')(function* (e: Engine, views: readonly TaskView[]) {
  const { held, seen, lost } = yield* lookedAt(e, views.flatMap(attemptsOfView));
  const due = new Set(attemptsDue(held, seen));
  if (due.size === 0 && lost.length === 0) return 0;
  const there = new Set(held.map((h) => h.key));
  const written = seen.filter((a) => due.has(a.key));
  const made = written.filter((a) => !there.has(a.key));
  const who = new Map<string, SessionIdentity>();
  for (const task of tasksOf(made)) who.set(task, yield* identityOf(task));
  const today = new Date(yield* Clock.currentTimeMillis).toISOString().slice(0, 10);
  yield* attemptsWritten({
    made: made.flatMap((a) => {
      const of = who.get(a.task);
      return of === undefined ? [] : [{ ...a, ...of }];
    }),
    ended: written.filter((a) => there.has(a.key)),
    lost: lost.map((row) => ({ ...row, day: today })),
  });
  return due.size + lost.length;
});
