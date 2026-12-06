/**
 * The daemon's recording of the stats (`recording`, one sweep `recordedOnce`): a run found at rest has its stats record written with no
 * person's read (`runStatsOf`, the read `nemia stats` makes), so a stats read after an upgrade, or after a run ends, finds each record
 * there and opens no journal. A sweep asks only of the runs at rest whose files' stamp it has not recorded under yet, and lists the
 * keyspace's records only then; a run a record stands for under its stamp costs nothing but that listing. A verb: it keeps in memory only
 * which stamp it tried each run at, to ask nothing twice, and a restart asks each again, level-triggered.
 */
import { Effect, PubSub } from 'effect';
import { paced } from '../forget/prune/free.verb.ts';
import type { Answered } from '../forget/prune/prune.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { runEnded } from '../run-ending/run-ending.ts';
import { standingReader, standingSnapshot } from '../standing/standing.verb.ts';
import { EngineService } from '../runtime-client.ts';
import { viewedOnce } from '../views/views.verb.ts';
import { runStatsHeld } from './run-stats.store.ts';
import { runStatsOf } from './stats.verb.ts';

/** How often the sweep asks again where no pass woke it. */
const RECORD_EVERY = '1 minute';

/** The most runs one sweep reads from their journals: a store of many unrecorded runs is recorded over as many sweeps as it takes. */
const RECORD_A_SWEEP = 20;

/**
 * One sweep: each run of `atRest` whose stamp (`runs.stamp()`) is not the one `tried` holds for it is read as the stats read it
 * (`runStatsOf`), which records it where its facts are final; `tried` then holds the stamp. Answers the runs it read.
 * @param atRest The runs the latest pass found at rest, by id, each with whether its status says it has ended (`runEnded`), as the
 *   stats read asks it, so a run stopped on a gate or a person is not counted settled for a task it never filed.
 * @param tried The stamp each run was last read at, by id: what a sweep remembers to ask nothing twice.
 */
export const recordedOnce = Effect.fn('recordedOnce')(function* (atRest: ReadonlyMap<string, boolean>, tried: Map<string, string>) {
  const door = (yield* RunDoor).runs;
  const due: Array<readonly [string, string, boolean]> = [];
  for (const [id, over] of atRest) {
    const stamp = yield* door.stamp(RunId.read(id));
    if (stamp !== undefined && tried.get(id) !== stamp) due.push([id, stamp, over]);
  }
  if (!due.length) return [];
  const e = viewedOnce(yield* EngineService);
  const held = yield* runStatsHeld();
  const git = standingReader(yield* standingSnapshot());
  const read: string[] = [];
  for (const [id, stamp, over] of due.slice(0, RECORD_A_SWEEP)) {
    yield* runStatsOf(e, id, stamp, held.get(id), git, false, () => {}, Effect.succeed(over));
    tried.set(id, stamp);
    read.push(id);
  }
  return read;
});

/**
 * The recording, for as long as the daemon runs: a sweep (`recordedOnce`) over the runs the working set holds at rest, woken when a run
 * reaches finished (`finished`), and again after `RECORD_EVERY`, and at once again where a sweep read as many runs as it takes. Each run
 * it read is said to `settled`, which the run controller reads to let the run leave the working set.
 * @param answers What the working set holds of each run, read again at each sweep.
 * @param tried The stamp each run was last tried at, by id: the working set's, which a run leaving it takes its entry out of.
 * @param finished Where the daemon says a run reached finished; none where the sweep runs on its timer alone.
 * @param settled Where the sweep says it tried a run's stats; none where nothing reads it.
 */
export const recording = (
  answers: () => readonly Answered[],
  tried: Map<string, string>,
  finished?: PubSub.PubSub<string>,
  settled?: PubSub.PubSub<string>,
) =>
  paced(
    () =>
      recordedOnce(
        new Map(answers().flatMap((a) => (a.feed.atRest === true ? [[a.run.id, runEnded(a.status)] as const] : []))),
        tried,
      ).pipe(
        Effect.tap((read) => (settled ? Effect.forEach(read, (id) => PubSub.publish(settled, id), { discard: true }) : Effect.void)),
        Effect.map((read) => read.length),
      ),
    {
      every: RECORD_EVERY,
      again: (read) => read >= RECORD_A_SWEEP,
      words: 'The stats of finished runs could not be recorded this sweep',
      ...(finished ? { wakes: { hub: finished, under: [''] } } : {}),
    },
  );
