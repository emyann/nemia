/**
 * The daemon's recording of the stats, the only writer of a run's stats record (`/registry/runstats/<id>`) besides the migration at its
 * start (`statsMigrated`): a run found at rest has its journals read for the stats once, here, and its record written, so the stats read
 * never opens one. A sweep (`recordedOnce`) asks only of the runs at rest whose stamp it has not tried yet, and reads each one's stamp of
 * its facts (a person's marks left out) and its record by their keys; a run a record of the current shape stands for under that stamp costs
 * no journal, a label or a prune among what changed. A run that changed since its record (a retry, an answer, a cancel) is read and
 * written again by the same path. A verb: it keeps in memory only which stamp it tried each run at, to ask nothing twice, and a restart
 * asks each again, level-triggered.
 */
import { Effect, PubSub, Result } from 'effect';
import { paced } from '../forget/prune/free.verb.ts';
import type { Answered } from '../forget/prune/prune.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { runEnded } from '../run-ending/run-ending.ts';
import { Invalid, Missing } from '../refusal/refusal.ts';
import { runStatusesHeld } from '../run-status/run-status.store.ts';
import { EngineService, type Engine } from '../runtime-client.ts';
import { viewedOnce } from '../views/views.verb.ts';
import { recordOf, recordingDue, RUN_STATS_VERSION, STATS_LEAVING, unreadableOf } from './run-stats.ts';
import { runStatsHeldOf, runStatsIds, runStatsWritten } from './run-stats.store.ts';
import { factsRead, sayOnStderr } from './stats.verb.ts';

/** How often the sweep asks again where no pass woke it. */
const RECORD_EVERY = '1 minute';

/** The most runs one sweep reads from their journals: a store of many unrecorded runs is recorded over as many sweeps as it takes. */
const RECORD_A_SWEEP = 20;

/**
 * What the run `id` gives the stats, read from its journals: its record as the stats keep it where its facts are final, the record of a
 * run a journal of which does not read (`unreadableOf`) where it is over, null otherwise, and where its record or its steps do not read
 * (said on stderr).
 * @param e The engine, each task viewed once.
 * @param id The run's id.
 * @param over Whether the run's status says it is finished, so a task it never filed is no task to wait for.
 * @param stamp The stamp of the run's facts the record is written under.
 */
export const statsRecordOf = Effect.fnUntraced(function* (e: Engine, id: string, over: boolean, stamp: string) {
  const read = yield* Effect.result((yield* RunDoor).runs.read(RunId.read(id)));
  if (Result.isFailure(read)) {
    if (read.failure instanceof Invalid) sayOnStderr(`left out: ${read.failure.message}`);
    else if (!(read.failure instanceof Missing)) return yield* Effect.fail(read.failure);
    return null;
  }
  const facts = yield* factsRead(e, read.success, sayOnStderr, over);
  if (facts === null) return null;
  if (facts.keeps) return recordOf(stamp, facts.facts);
  return facts.unreadable && over ? unreadableOf(stamp, facts.facts.frozen) : null;
});

/**
 * One sweep: each run of `atRest` whose stamp (`runs.stamp()`) is not the one `tried` holds for it is asked of `recordingDue` under the
 * stamp of its facts (`runs.stamp(id, { leaving })`, a person's marks left out), and only a run that is due is read from its journals
 * (`statsRecordOf`) and its record written, or deleted where its facts are not final; `tried` then holds the stamp. Answers the runs it
 * tried, at most `limit`.
 * @param atRest The runs the latest pass found at rest, by id, each with whether its status says it has ended (`runEnded`), so a run
 *   stopped on a gate or a person is not counted settled for a task it never filed.
 * @param tried The stamp each run was last tried at, by id: what a sweep remembers to ask nothing twice.
 * @param limit The most runs one sweep tries.
 */
export const recordedOnce = Effect.fn('recordedOnce')(function* (
  atRest: ReadonlyMap<string, boolean>,
  tried: Map<string, string>,
  limit = RECORD_A_SWEEP,
) {
  const door = (yield* RunDoor).runs;
  const due: Array<readonly [string, string, boolean]> = [];
  for (const [id, over] of atRest) {
    const stamp = yield* door.stamp(RunId.read(id));
    if (stamp !== undefined && tried.get(id) !== stamp) due.push([id, stamp, over]);
  }
  if (!due.length) return [];
  const e = viewedOnce(yield* EngineService);
  const read: string[] = [];
  for (const [id, stamp, over] of due.slice(0, limit)) {
    const facts = yield* door.stamp(RunId.read(id), { leaving: STATS_LEAVING });
    const held = yield* runStatsHeldOf(id);
    const standing = held?.record == null ? null : { stamp: held.record.stamp, version: held.record.version };
    if (facts !== undefined && recordingDue(standing, facts, RUN_STATS_VERSION)) {
      const record = yield* statsRecordOf(e, id, over, facts);
      if (record !== null || held !== undefined) yield* runStatsWritten(id, record, held);
    }
    tried.set(id, stamp);
    read.push(id);
  }
  return read;
});

/**
 * The runs whose status says finished and that hold no stats record, by id: what the daemon owes at its start, a run that finished
 * before the recording wrote one, or whose record was left out. Read once and handed to `recording`, which tries each.
 */
export const statsOwed = Effect.fn('statsOwed')(function* () {
  const held = new Set(yield* runStatsIds());
  const statuses = yield* runStatusesHeld();
  return [...statuses]
    .filter(([id, status]) => status.record.status.state === 'finished' && !held.has(id))
    .map(([id]) => id)
    .sort();
});

/**
 * Every run of the store recorded at once, as a sweep with no limit and nothing tried records the working set: what a test that plants
 * finished runs and a session's measure call, in place of the daemon's recording. Answers the runs it tried.
 */
export const statsRecorded = Effect.fn('statsRecorded')(function* () {
  const stamps = yield* (yield* RunDoor).runs.stamps();
  const statuses = yield* runStatusesHeld();
  const atRest = new Map([...stamps.keys()].sort().map((id) => [id, statuses.get(id)?.record.status.state === 'finished'] as const));
  return yield* recordedOnce(atRest, new Map(), Infinity);
});

/**
 * One sweep of the recording: the runs the working set holds at rest (`recordedOnce`), then, in what room is left of `RECORD_A_SWEEP`,
 * the runs still `pending` that the working set does not hold, each taken out of `pending` once it is tried. Answers how many runs it
 * tried.
 * @param answers What the working set holds of each run, read again at each sweep.
 * @param tried The stamp each run of the working set was last tried at, by id.
 * @param pending The finished runs the daemon owed a record at its start, by id, which a sweep empties as it tries each.
 * @param owedTried The stamp each owed run was last tried at, by id.
 * @param settled Where the sweep says it tried a run of the working set's stats; none where nothing reads it.
 */
export const swept = Effect.fn('swept')(function* (
  answers: () => readonly Answered[],
  tried: Map<string, string>,
  pending: Set<string>,
  owedTried: Map<string, string>,
  settled?: PubSub.PubSub<string>,
) {
  const working = new Map(answers().flatMap((a) => (a.feed.atRest === true ? [[a.run.id, runEnded(a.status)] as const] : [])));
  const read = yield* recordedOnce(working, tried);
  if (settled) yield* Effect.forEach(read, (id) => PubSub.publish(settled, id), { discard: true });
  const room = RECORD_A_SWEEP - read.length;
  const owed = new Map([...pending].filter((id) => !working.has(id)).map((id) => [id, true] as const));
  const rest = room > 0 ? yield* recordedOnce(owed, owedTried, room) : [];
  for (const id of rest) pending.delete(id);
  return read.length + rest.length;
});

/**
 * The recording, for as long as the daemon runs: a sweep (`swept`) over the runs the working set holds at rest, woken when a run
 * reaches finished (`finished`), and again after `RECORD_EVERY`, and at once again where a sweep read as many runs as it takes. Each run
 * it read is said to `settled`, which the run controller reads to let the run leave the working set. The runs the daemon owed at its start
 * (`owed`, `statsOwed`) are tried in what room each sweep leaves, each once, and no longer asked of once tried.
 * @param answers What the working set holds of each run, read again at each sweep.
 * @param tried The stamp each run was last tried at, by id: the working set's, which a run leaving it takes its entry out of.
 * @param finished Where the daemon says a run reached finished; none where the sweep runs on its timer alone.
 * @param settled Where the sweep says it tried a run's stats; none where nothing reads it.
 * @param owed The finished runs that hold no record, by id, tried once each beside the working set's.
 */
export const recording = (
  answers: () => readonly Answered[],
  tried: Map<string, string>,
  finished?: PubSub.PubSub<string>,
  settled?: PubSub.PubSub<string>,
  owed: readonly string[] = [],
) => {
  const pending = new Set(owed);
  const owedTried = new Map<string, string>();
  return paced(() => swept(answers, tried, pending, owedTried, settled), {
    every: RECORD_EVERY,
    again: (read) => read >= RECORD_A_SWEEP,
    words: 'The stats of finished runs could not be recorded this sweep',
    ...(finished ? { wakes: { hub: finished, under: [''] } } : {}),
  });
};
