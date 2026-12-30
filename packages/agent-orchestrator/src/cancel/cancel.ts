/** What cancelling a run has to do, and what to tell the person who asked (`cancelPlan`). Pure. */
import { inFlight, type InFlight } from '../cap/cap.ts';
import { holdsTheRun } from '../phase/phase.ts';
import { openJoins, partsLeftGoing } from '../joined/index.ts';
import { assess, type Assessment, type AssessRead } from '../tick/assess.ts';
import type { RunStatusWord } from 'objects';

/**
 * The statuses of a run that needs no calling off: a reading of its status, never a state of its own.
 * @public Named so its glossary row can register it.
 */
export type FinishedStatus = Extract<RunStatusWord, 'succeeded' | 'failed'>;

/**
 * What cancelling this run has to do — and, because they are the same decision, what to tell the
 * person who asked. Pure, like `assess`, and tested the same way.
 *
 * Three answers, because cancelling anything at any time is a normal thing for a person to do and
 * none of it is an error:
 *
 *   - **cancel** — mark the run and ask the engine to stop whatever it has in flight. Possibly
 *     nothing: a run cancelled before its first tick has filed no task at all, and marking it is
 *     still the whole point, because that is what stops the next tick filing the first step. The parts of a split its open join waits
 *     for are runs of their own and keep running: `parts` names those still going, so a person can call each off.
 *   - **already-cancelled** — someone got there first, and the time they did it stands rather than
 *     being re-stamped. Anything STILL in flight is asked to stop again all the same: cancelling
 *     is level-triggered like everything else here, so running it twice is how a person fixes a
 *     step that slipped through the first time rather than something they have to reason about.
 *   - **finished** — it ended on its own, and there is nothing left for anyone to do: no step in
 *     flight, none ready to file, none waiting on a person, and no join waiting on its parts. It is deliberately NOT relabelled —
 *     a run that succeeded succeeded, and overwriting that would make `nemia get runs` lie about work that
 *     succeeded; a run whose only failure is a task the engine ended on its own stays failed.
 *
 * "Finished" has to mean all three, because `failed` does not mean a run has stopped moving: in a
 * fan-out where `a` failed and `b` succeeded, a step waiting only on `b` is still READY while the
 * run as a whole reads failed. Treating that as finished would write no mark, and the next tick
 * would file the step anyway — the exact thing cancelling is for. And a step waiting on a person
 * (`holdsTheRun`: at its gate, blocked, unsigned, a refused check, out of rounds or budget,
 * denied) is still asked of them: calling the run off is how they set it aside and keep its record,
 * and it stops being listed as waiting on them.
 */
export type CancelPlan =
  | { kind: 'cancel'; stop: InFlight[]; parts?: string[] }
  | { kind: 'already-cancelled'; at: string; stop: InFlight[] }
  | { kind: 'finished'; status: FinishedStatus };

/**
 * What cancelling the run has to do (`CancelPlan`). Whatever is in flight is stopped whatever the rest of the run looks like: a fan-out
 * can have one sibling still working while another has failed the run. With nothing in flight, the run is finished only when no step is
 * ready and no check, try or round is due (`assess`), and no step waits on a person (`holdsTheRun`), the same rule by which `nemia get
 * runs` says a step waits on you.
 *
 * Off the one read of the run (`AssessRead`) and its assessment, so it says finished of what the pass says finished: a try or round due
 * that the checkout or the store's pause holds back (`due`) still keeps the run going.
 * @param read The one read of the run: its record and the phase of each of its tasks.
 * @param assessed The pass's assessment of that read; assessed afresh from it where none is given.
 */
export function cancelPlan(read: AssessRead, assessed: Assessment = assess(read)) {
  const { run, phaseOf } = read;
  const stop = inFlight(run, phaseOf);
  if (run.cancelledAt) return { kind: 'already-cancelled', at: run.cancelledAt, stop } satisfies CancelPlan;
  const going = partsLeftGoing(run);
  const parts = going.length ? { parts: going } : {};
  if (stop.length) return { kind: 'cancel', stop, ...parts } satisfies CancelPlan;

  const { ready, omit, check, due, waitingOnPause, dueOnNeeds, status } = assessed;
  const waits = [...assessed.stepWords.values()].some((w) => holdsTheRun(w.status));
  const moving = [ready, omit, check, due.retry, due.round, (waitingOnPause ?? dueOnNeeds)?.steps ?? []].some((names) => names.length > 0);
  if (!moving && !waits && !openJoins(run).length && (status === 'succeeded' || status === 'failed'))
    return { kind: 'finished', status } satisfies CancelPlan;
  return { kind: 'cancel', stop: [], ...parts } satisfies CancelPlan;
}
