/**
 * The pass's write of how long each factory sat in each state (`activity_spans`), once a step after its last tick of the runtime, and the
 * read behind the stats' idle view (`idleOver`). The state is read off what the pass already holds: the open runs, what the runtime
 * reported of their tasks, whether each asks something of a person, the cards queued and the pause. Level-triggered: each step judges the
 * state now against the rows still open, so a daemon started again goes on with a row it left, or closes it where it was last seen.
 *
 * A session that is no run's, a program's or Nemia's own, is not looked at. Where an open run was not observed yet, as after a restart, its
 * factory is left unwritten for that step unless it is busy: an idle state would name a reason nobody read.
 */
import type { RunStatusWord } from 'objects';
import { Clock, Effect } from 'effect';
import type { Activity } from '../../contracts/factory-activity.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { pauseStands } from '../pause/pause.store.ts';
import { runTasks, type Run } from '../record/record.ts';
import { runEnded } from '../run-ending/run-ending.ts';
import { runNamespace } from '../run-list/index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { tried, type TaskView } from '../runtime-client.ts';
import { firstSpanMs, spansOver, spansWritten } from './idle-rows.store.ts';
import { activityOf, factsOf, idleDays, idleViewOf, overallActivityOf, spanWrites, TOGETHER, type SeenRun } from './idle.ts';
import type { StatsQuery } from './stats.ts';
import { dayNumberOf } from './window.ts';

const DAY_MS = 86_400_000;

/** What the pass holds that a factory's state is read off (`WorkingSet`). */
type PassHeld = {
  /** Each open run's record, by id. */
  readonly runs: ReadonlyMap<string, Run>;
  /** What the last reconcile judged of each run, by id: its status, and its record with what the pass filed. */
  readonly advanced: ReadonlyMap<string, { readonly status: RunStatusWord; readonly run: Run }>;
  /** Whether each run observed asks something of a person, by id. */
  readonly asks: ReadonlyMap<string, boolean>;
  /** The factories a card waits to start a run in; undefined until the inbox was read. */
  readonly queuedIn: ReadonlySet<string> | undefined;
  /** What the runtime reported of its tasks on its last tick. */
  readonly views: readonly TaskView[];
};

/** The runs of `held` not over, by factory, each with its tasks the runtime reported; and the factories with a run not observed yet. */
const openByFactory = (held: PassHeld) => {
  const reported = new Map(held.views.map((view) => [view.id, view]));
  const runs = new Map<string, SeenRun[]>();
  const unobserved = new Set<string>();
  for (const [id, record] of held.runs) {
    const judged = held.advanced.get(id);
    const asks = held.asks.get(id);
    if (judged !== undefined && runEnded(judged.status) && asks !== true) continue;
    const factory = runNamespace(record.factory);
    if (asks === undefined) unobserved.add(factory);
    const ids = new Set([...runTasks(record), ...(judged === undefined ? [] : runTasks(judged.run))]);
    const tasks = [...ids].flatMap((task) => reported.get(task) ?? []);
    runs.set(factory, [...(runs.get(factory) ?? []), { tasks, asks: asks ?? false }]);
  }
  return { runs, unobserved };
};

/**
 * Each factory's state now, and all of them together under `TOGETHER`, off what the pass holds: a factory of the store, and any other an
 * open run or a queued card names. One whose reason cannot be read yet is left out, unless it is busy.
 * @param held What the pass holds.
 */
const statesNow = Effect.fnUntraced(function* (held: PassHeld) {
  const home = yield* StoreRoot;
  const paused = yield* tried(() => pauseStands(home));
  const { runs, unobserved } = openByFactory(held);
  const opened = yield* (yield* RunDoor).runs.opened();
  const blind = held.queuedIn === undefined || opened.some((id) => !held.runs.has(id));
  const queuedIn = held.queuedIn ?? new Set<string>();
  const filed = (yield* (yield* FactoryDoor).factories.list()).filter((name) => name !== DEFAULT_NAMESPACE);
  const names = new Set<string>([...filed, ...runs.keys(), ...queuedIn]);
  const states = new Map<string, Activity>();
  for (const name of names) {
    const state = activityOf(factsOf(runs.get(name) ?? [], queuedIn.has(name), paused));
    if (state === 'busy' || !(blind || unobserved.has(name))) states.set(name, state);
  }
  const all = [...states.values()];
  if (all.includes('busy') || (!blind && states.size === names.size)) states.set(TOGETHER, overallActivityOf(all));
  return { states, gone: (factory: string) => !blind && factory !== TOGETHER && !names.has(factory) };
});

/**
 * How long each factory has been in the state it is in, brought up to now in its rows: a state that changed closes its row and opens the
 * next, and one the daemon did not see for `GAP_MS` is closed where it was last seen.
 * @param held What the pass holds: the working set after the step's last tick of the runtime.
 */
export const activityWritten = Effect.fn('activityWritten')(function* (held: PassHeld) {
  const look = yield* statesNow(held);
  const at = yield* Clock.currentTimeMillis;
  yield* spansWritten((open) => spanWrites(open, look, at), at);
});

/**
 * The idle time of the factories over the days asked, and their state now (`idleViewOf`), read off the rows alone: no run, no journal and
 * no file is read.
 * @param query The days asked and the one factory kept, where given.
 * @param now The instant of the read.
 */
export const idleOver = Effect.fn('idleOver')(function* (query: StatsQuery, now: Date) {
  const nowMs = now.getTime();
  const days = idleDays(query, query.from === undefined ? yield* firstSpanMs() : null, nowMs);
  const rows = yield* spansOver(dayNumberOf(days.before.from) * DAY_MS, (dayNumberOf(days.to) + 1) * DAY_MS);
  return idleViewOf(rows, days, nowMs, query.factory);
});
