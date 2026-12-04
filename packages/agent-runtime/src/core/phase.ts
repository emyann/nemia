/**
 * A task's phase, the word every reader of its view sees (`ae ls`, `ae show`, admission, every layer above), read off its lifecycle
 * state through one table: the lifecycle (`lifecycleOf`) is the one machine, and the phase is a reading of it. Pure, and read by the
 * engine's `viewOfState`; `decide` never reads it.
 */
import { idleOf, lifecycleOf, respawning } from './domain.ts';
import type { LifecycleState } from './lifecycle.ts';
import { LIVE_PHASE, waitsOnPerson, type TaskPhase } from './session.ts';
import type { Sighting, State } from './state.ts';
import type { PhaseOf } from '../../contracts/phase.contract.ts';

/**
 * The phase each lifecycle state reads as: a word of its own, `seen` where an attempt is in flight and the sighting of its session
 * says more, or `tried` where nothing is in flight and the phase is `between-attempts` once the task had an attempt, else `pending`.
 * A stop asked reads `stopping` and never what the task was doing; a task held open for an answer reads `input-required`.
 */
export const PHASE_OF_STATE: Record<LifecycleState, TaskPhase | 'seen' | 'tried'> = {
  submitted: 'tried',
  starting: 'seen',
  working: 'seen',
  'input-required': 'input-required',
  stopping: 'stopping',
  ending: 'tried',
  completed: 'succeeded',
  failed: 'failed',
  canceled: 'stopped',
};

/**
 * The phase of an attempt in flight, by the sighting of its session, in order: none yet `starting`; a respawn `restarting`; a long-lived
 * session open between turns `idle`; a wait on a person `needs-human`; at work `quiescent` while it computes nothing, else `working`;
 * ended on its harness and not yet recorded `ending`.
 * @param state The task's fold.
 * @param sighting The sighting of the last attempt's session, or undefined where the harness lists none.
 */
const seenPhase = (state: State, sighting: Sighting | undefined) => {
  if (!sighting) return 'starting';
  if (respawning(state, sighting)) return 'restarting';
  if (idleOf(state, sighting)) return 'idle';
  if (waitsOnPerson(sighting.state)) return 'needs-human';
  const live = LIVE_PHASE[sighting.state];
  return live === 'working' && sighting.busy === false ? 'quiescent' : live;
};

/**
 * A task's phase: the table's word for its lifecycle state, read further for an attempt in flight.
 * @param state The task's fold.
 * @param sighting The sighting of the last attempt's session, or undefined where the harness lists none.
 */
export const phaseOf: PhaseOf = (state, sighting) => {
  const word = PHASE_OF_STATE[lifecycleOf(state)];
  if (word === 'seen') return seenPhase(state, sighting);
  if (word === 'tried') return state.attempts.length > 0 ? 'between-attempts' : 'pending';
  return word;
};
