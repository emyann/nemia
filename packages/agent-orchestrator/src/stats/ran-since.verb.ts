/**
 * Whether a session of the store's runs ran on a harness since a moment: what a reading only a session renews is judged old by. Read off
 * the newest tries' rows and their tasks' records; a session no run filed (Nemia's own) is not counted.
 */
import { Effect } from 'effect';
import { DEFAULT_HARNESS } from '../harness/harness.ts';
import { asked, EngineService } from '../runtime-client.ts';
import { triesFiledSince } from './rows.store.ts';

/**
 * Whether a run's step filed after `since` had a session on `harness`, at work or ended; one its harness refused to start is none. No
 * journal is read where no try was filed since.
 * @param harness The harness the session ran on.
 * @param since The moment, as an ISO 8601 time.
 */
export const sessionRanSince = Effect.fn('sessionRanSince')(function* (harness: string, since: string) {
  const tasks = yield* triesFiledSince(since);
  if (tasks.length === 0) return false;
  const e = yield* EngineService;
  const { views } = yield* asked('list', e.list(tasks));
  return views.some(
    ({ state }) =>
      (state.harness ?? DEFAULT_HARNESS) === harness && state.attempts.some((a) => a.spawnedAt !== null && a.reason !== 'unstartable'),
  );
});
