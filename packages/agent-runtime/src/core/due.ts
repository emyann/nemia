/**
 * How long until the engine's next move by its own clock: pure, and read by the engine's pass for `TickReport.dueInMs`. Each duration
 * `observe` judges (`domain.ts`) is a clock here — a deadline, the grace window of a session not yet seen, a respawn's gap, a restart's
 * backoff — read off a task's fold as `observe` reads it (`elapsedMs`), so the moment named is the one `observe` acts at.
 */
import { invariant } from '@emyann/tsverify';
import type { DueIn, RunningClock } from '../../contracts/due.contract.ts';
import { elapsedMs, type Instant } from './clock.ts';
import { deadlineFrom, heldNow } from './deadline.ts';
import { nameFor, RESPAWN_GAP_MS, respawning, type Attempt, type Sighting, type State } from './domain.ts';
import { backoffOf, endedWhen } from './restart.ts';

/** What a pass read of the world beside its look, as the clocks need it: the names it could not read, and a harness's drain. */
export type DueWorld = { readonly unread: ReadonlySet<string>; readonly drained: (harness: string | undefined) => boolean };

/**
 * The time until the first clock that counts runs out: what `contracts/due.contract.ts` proves.
 * @param clocks Each duration `observe` judges, as a pass reads it.
 */
export const dueIn: DueIn = (clocks) => {
  let soonest = -1;
  for (const c of clocks) {
    invariant(() => soonest === -1 || soonest > 0);
    invariant((i) => soonest < 0 === !clocks.slice(0, i).some((o) => o.counts && o.elapsedMs < o.spanMs));
    invariant(
      (i) => soonest < 0 || clocks.slice(0, i).every((o) => !(o.counts && o.elapsedMs < o.spanMs) || soonest <= o.spanMs - o.elapsedMs),
    );
    invariant(
      (i) => soonest < 0 || clocks.slice(0, i).some((o) => o.counts && o.elapsedMs < o.spanMs && soonest === o.spanMs - o.elapsedMs),
    );
    const left = c.spanMs - c.elapsedMs;
    if (c.counts && left > 0 && (soonest < 0 || left < soonest)) soonest = left;
  }
  return soonest < 0 ? null : soonest;
};

/** A duration read off two moments as a whole number of milliseconds from 0. */
const wholeMs = (ms: number) => Math.max(0, Math.floor(ms));

/**
 * The deadline of the attempt in flight `last`, as a clock: it counts unless a drain stands, the attempt is held at its hook or a stop was
 * asked, and runs out a millisecond past the deadline, where `observe` reads it overdue.
 * @param state The task's fold.
 * @param last The attempt in flight.
 * @param world What the pass read beside its look.
 * @param now The moment of the pass, on both clocks.
 */
const deadlineClock = (state: State, last: Attempt, world: DueWorld, now: Instant) => {
  const from = deadlineFrom(state);
  if (state.deadlineSeconds === undefined || from === undefined) return [];
  const counts = !world.drained(state.harness) && !heldNow(last) && !state.stopRequested;
  return [
    { elapsedMs: wholeMs(elapsedMs(from, now)), spanMs: Math.ceil(state.deadlineSeconds * 1000) + 1, counts },
  ] satisfies RunningClock[];
};

/**
 * The grace window of the attempt in flight `last` when no harness has listed its session yet and the look could read its name, and a
 * long-lived session's respawn gap while its harness respawns it: each a clock that counts.
 * @param state The task's fold.
 * @param last The attempt in flight.
 * @param sighting What the pass saw of its session, or undefined where it saw nothing.
 * @param world What the pass read beside its look.
 * @param now The moment of the pass, on both clocks.
 * @param graceMs How long a spawned session may go unregistered.
 */
const sessionClock = (state: State, last: Attempt, sighting: Sighting | undefined, world: DueWorld, now: Instant, graceMs: number) => {
  if (sighting === undefined) {
    if (!last.spawnedAt || world.unread.has(nameFor(state.taskId, last.n))) return [];
    const spawned = { at: Date.parse(last.spawnedAt), mono: last.spawnedMono };
    return [{ elapsedMs: wholeMs(elapsedMs(spawned, now)), spanMs: graceMs, counts: true }] satisfies RunningClock[];
  }
  if (!respawning(state, sighting) || last.gapSince === undefined) return [];
  const gap = { at: Date.parse(last.gapSince), mono: last.gapMono };
  return [{ elapsedMs: wholeMs(elapsedMs(gap, now)), spanMs: RESPAWN_GAP_MS, counts: true }] satisfies RunningClock[];
};

/**
 * The clocks of one unsettled task that `observe` judges at this pass, each as how long it has run and how long it may: the deadline of an
 * attempt in flight, the grace window of a spawned attempt no harness has listed yet, a long-lived session's respawn gap, and the
 * backoff of a long-lived task, or a parked one, whose attempt ended. A settled task has none.
 * @param state The task's fold.
 * @param observed The pass's sightings, by session name.
 * @param world What the pass read beside its look (`DueWorld`).
 * @param now The moment of the pass, on both clocks.
 * @param graceMs How long a spawned session may go unregistered.
 */
export const clocksOf = (state: State, observed: ReadonlyMap<string, Sighting>, world: DueWorld, now: Instant, graceMs: number) => {
  const last = state.attempts.at(-1);
  if (state.settled || last === undefined) return [];
  if (last.ended === null)
    return [
      ...deadlineClock(state, last, world, now),
      ...sessionClock(state, last, observed.get(nameFor(state.taskId, last.n)), world, now, graceMs),
    ];
  const restarts = last.parked !== undefined || (state.restartPolicy === 'Always' && last.reason !== 'unstartable');
  if (!restarts || state.stopRequested) return [];
  return [
    { elapsedMs: wholeMs(elapsedMs(endedWhen(last), now)), spanMs: backoffOf(state.attempts), counts: true },
  ] satisfies RunningClock[];
};
