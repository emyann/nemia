/**
 * How long until the engine's next move by its own clock: pure, and read by the engine's pass for `TickReport.dueInMs`. Each duration
 * `observe` judges (`domain.ts`) is a clock here — a deadline, the grace window of a session not yet seen, a respawn's gap, a restart's
 * backoff — read off a task's fold as `observe` reads it (`elapsedMs`), so the moment named is the one `observe` acts at.
 */
import { invariant } from '@emyann/tsverify';
import type { DueIn, RunningClock } from '../../contracts/due.contract.ts';
import { elapsedMs, type Instant } from './clock.ts';
import { deadlineFrom, heldNow } from './deadline.ts';
import { nameFor, RESPAWN_GAP_MS, respawning, type Sighting, type State } from './domain.ts';
import { backoffOf, endedWhen } from './restart.ts';
import { turnOf } from './turn.ts';

/** What a pass read of the world beside its look, as the clocks need it: the names it could not read, and whether a harness's drain stands. */
export type DueWorld = { readonly unread: ReadonlySet<string>; readonly drained: (harness: string | undefined) => boolean };

/**
 * The time until the first clock that counts runs out: what `contracts/due.contract.ts` proves.
 * @param clocks Each duration `observe` judges, as a pass reads it.
 */
export const dueIn: DueIn = (clocks) => {
  let soonest = -1;
  for (const c of clocks) {
    invariant(() => soonest === -1 || soonest > 0);
    invariant((i) => (soonest < 0) === !clocks.slice(0, i).some((o) => o.counts && o.elapsedMs < o.spanMs));
    invariant((i) => soonest < 0 || clocks.slice(0, i).every((o) => !(o.counts && o.elapsedMs < o.spanMs) || soonest <= o.spanMs - o.elapsedMs));
    invariant((i) => soonest < 0 || clocks.slice(0, i).some((o) => o.counts && o.elapsedMs < o.spanMs && soonest === o.spanMs - o.elapsedMs));
    const left = c.spanMs - c.elapsedMs;
    if (c.counts && left > 0 && (soonest < 0 || left < soonest)) soonest = left;
  }
  return soonest < 0 ? null : soonest;
};

/** A duration read off two moments as a whole number of milliseconds from 0. */
const wholeMs = (ms: number) => Math.max(0, Math.floor(ms));

/**
 * The clocks of one unsettled task that `observe` judges at this pass, each as how long it has run and how long it may: the deadline of an
 * attempt in flight, which counts unless a drain stands, the attempt is held at its hook or a stop was asked; the grace window of a spawned
 * attempt no harness has listed yet; a long-lived session's respawn gap; and the backoff of a long-lived task, or a parked one, whose attempt
 * ended. A settled task has none.
 * @param state The task's fold.
 * @param observed The pass's sightings, by session name.
 * @param world What the pass read beside its look (`DueWorld`).
 * @param now The moment of the pass, on both clocks.
 * @param graceMs How long a spawned session may go unregistered.
 */
export const clocksOf = (state: State, observed: ReadonlyMap<string, Sighting>, world: DueWorld, now: Instant, graceMs: number) => {
  const clocks: RunningClock[] = [];
  const last = state.attempts.at(-1);
  if (state.settled || last === undefined) return clocks;
  if (last.ended === null) {
    const sighting = observed.get(nameFor(state.taskId, last.n));
    const first = turnOf(state).attempts[0];
    if (state.deadlineSeconds !== undefined && first !== undefined) {
      const counts = !world.drained(state.harness) && !heldNow(last) && !state.stopRequested;
      const from = deadlineFrom(state);
      if (from !== undefined)
        clocks.push({ elapsedMs: wholeMs(elapsedMs(from, now)), spanMs: Math.ceil(state.deadlineSeconds * 1000) + 1, counts });
    }
    if (sighting === undefined && last.spawnedAt && !world.unread.has(nameFor(state.taskId, last.n)))
      clocks.push({
        elapsedMs: wholeMs(elapsedMs({ at: Date.parse(last.spawnedAt), mono: last.spawnedMono }, now)),
        spanMs: graceMs,
        counts: true,
      });
    if (sighting !== undefined && respawning(state, sighting) && last.gapSince !== undefined)
      clocks.push({
        elapsedMs: wholeMs(elapsedMs({ at: Date.parse(last.gapSince), mono: last.gapMono }, now)),
        spanMs: RESPAWN_GAP_MS,
        counts: true,
      });
    return clocks;
  }
  const restarts = last.parked !== undefined || (state.restartPolicy === 'Always' && last.reason !== 'unstartable');
  if (restarts && !state.stopRequested)
    clocks.push({ elapsedMs: wholeMs(elapsedMs(endedWhen(last), now)), spanMs: backoffOf(state.attempts), counts: true });
  return clocks;
};

