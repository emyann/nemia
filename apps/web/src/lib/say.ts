/**
 * The session page's composer, as rules: whether it may send to a step's session, and what was said to the step, with what the page has
 * just said. Pure, so the rules are held by tests without a browser (test/say.test.ts).
 *
 * The facts are the api's — the step's word, its task, the run's cancellation, and `said`, off the engine's journal — which are the
 * package's and the engine's. What is said where there is nobody to say anything to is the board's: the composer is not drawn at all,
 * and the stopped band carries these words, which point at where a person can act instead (`components/step/session/SessionBand.tsx`).
 */
import type { Said } from './api/asks.ts';
import type { RunDetail, StepView } from './runView.ts';
import { STEP_FACTS, stepState } from './status.ts';

/** Whether the composer may send to a step's session — or why not, and where to go instead. */
export type Sayable = { open: true } | { open: false; why: string };

/**
 * Open while the step's current try has a session in flight, as the run's page words the step: at work, quiet, starting, or blocked by its
 * harness — a session waiting on a person is running, and the engine hands it the words. Closed, with the reason, for a run called off, a
 * step not filed, a task the engine has no record of, one filed and not started, and a session that has ended — signed off, checked, failed
 * or stopped — which is the run page's to answer or try again, and for a step the store's pause parked, which says it is paused and
 * where to resume. A held run stays open: a hold stops what is filed next and the answers to a
 * gate, never a session at work, and the CLI's `say` is not refused on it. Read from the step's codes alone, so a step queued for room
 * says as its codes do: a check that waits for room is the check of a session that ended. What the page cannot see coming, the api
 * refuses in the package's words or the engine's, and the composer shows that refusal as it is.
 * @param run The run: when it was called off, null where it was not.
 * @param step The step the composer sends to: its name, its task, and the codes its state is read from.
 */
export function sayable(run: Pick<RunDetail, 'cancelledAt'>, step: Pick<StepView, 'name' | 'taskId' | 'phase' | 'reason' | 'on' | 'via'>) {
  if (run.cancelledAt !== null) {
    return {
      open: false,
      why: `The run was called off; ${step.name}'s session is stopping.`,
    } satisfies Sayable;
  }
  if (!step.taskId)
    return {
      open: false,
      why: `${step.name} is not filed yet. Say it once it runs.`,
    } satisfies Sayable;
  const say = STEP_FACTS[stepState({ phase: step.phase, reason: step.reason, on: step.on, via: step.via }, false, false)].say;
  if (say === 'open') return { open: true } satisfies Sayable;
  if (say === 'paused')
    return {
      open: false,
      why: `${step.name} is paused. Resume it first.`,
    } satisfies Sayable;
  if (say === 'unknown')
    return {
      open: false,
      why: `No record of ${step.name}'s task.`,
    } satisfies Sayable;
  if (say === 'unstarted') {
    return {
      open: false,
      why: `${step.name}'s session has not started. Say it once it runs.`,
    } satisfies Sayable;
  }
  return {
    open: false,
    why: `${step.name}'s session has ended. Retry it from the run.`,
  } satisfies Sayable;
}

/**
 * What was said to a step as the api last read it, with what this page has said since that the read does not have yet: once each, in the
 * order said.
 * @param read What was said to the step, as the api last read it.
 * @param sent What this page has said to it since.
 */
export function mergeSaid(read: readonly Said[], sent: readonly Said[]) {
  const key = (s: Said) => `${s.attempt}:${s.at}`;
  const known = new Set(read.map(key));
  return [...read, ...sent.filter((s) => !known.has(key(s)))].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
