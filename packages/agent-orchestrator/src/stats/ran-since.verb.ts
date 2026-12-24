/**
 * Whether a session of the store's runs ran on a harness since a moment: what a reading only a session renews is judged old by. Read off
 * the tries' rows and their tasks' records; a session no run filed (Nemia's own) is not counted.
 */
import { Effect } from 'effect';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { asked, EngineService, type TaskView } from '../runtime-client.ts';
import { triesSince } from './rows.store.ts';

/** How many tasks are read at a time, the newest first: on a store at work, the first few answer. */
const READ_AT_ONCE = 20;

/** The phases of a session that waits on a person, and so spends nothing while it does. */
const WAITS: ReadonlyArray<TaskView['phase']> = ['needs-human', 'input-required'];

/**
 * Whether a session on `harness` ran since `since`, whenever its step was filed: one started after it, or one begun before it that is still
 * at work or ended more than `overMs` after it. One that ended sooner is no sign of more use, since the session that gave a reading ends
 * a little after it, and one that waits on a person spends nothing; one its harness refused to start is none. The rows name the tasks
 * that can be one (`triesSince`), and their journals are read until one is.
 * @param harness The harness the session ran on.
 * @param since The moment, as an ISO 8601 time.
 * @param overMs How long past it a session begun before it must have gone on, in milliseconds.
 */
export const sessionRanSince = Effect.fn('sessionRanSince')(function* (harness: string, since: string, overMs: number) {
  const from = Date.parse(since);
  const ran = ({ state, phase }: TaskView) =>
    (state.harness ?? DEFAULT_HARNESS) === harness &&
    state.attempts.some(
      (a) =>
        a.spawnedAt !== null &&
        a.reason !== 'unstartable' &&
        (Date.parse(a.spawnedAt) > from || (a.endedAt === null ? !WAITS.includes(phase) : Date.parse(a.endedAt) > from + overMs)),
    );
  const tasks = yield* triesSince(since);
  const e = yield* EngineService;
  for (let at = 0; at < tasks.length; at += READ_AT_ONCE) {
    const { views } = yield* asked('list', e.list(tasks.slice(at, at + READ_AT_ONCE)));
    if (views.some(ran)) return true;
  }
  return false;
});
