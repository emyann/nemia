/**
 * A task's phase, the word every reader of its view sees (agent-runtime, src/core/phase.ts, `phaseOf`), read off its lifecycle
 * state (`lifecycleOf`) and, for an attempt in flight, the sighting of its session: written as laws over (state, sighting) rather
 * than as a second copy of the table. The phase and the lifecycle agree on every word they share — a task asked to stop reads
 * `stopping`, never waiting or working, and one held open for an answer reads `input-required` only while no stop is asked —
 * and an attempt in flight is read by what its harness says of it. Read in place.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Sighting, State } from '../src/core/state.ts';
import type { LifecycleState } from '../src/core/lifecycle.ts';
import { idleOf, lifecycleOf, respawning } from '../src/core/domain.ts';
import { atWorkState, waitsOnPerson, type TaskPhase } from '../src/core/session.ts';

/** The word a settled task reads, by the final state of its lifecycle, or `null` for a lifecycle state that is not final. */
const outcomeOf = (lc: LifecycleState) =>
  lc === 'completed' ? 'succeeded' : lc === 'failed' ? 'failed' : lc === 'canceled' ? 'stopped' : null;

/** Whether the lifecycle reads an attempt in flight: intended and not spawned, or spawned. */
const atAttempt = (lc: LifecycleState) => lc === 'starting' || lc === 'working';

/** Whether the lifecycle reads nothing in flight and nothing to wait on: a turn not started, or ended and not settled. */
const resting = (lc: LifecycleState) => lc === 'submitted' || lc === 'ending';

/** Whether a sighting is of an attempt in flight that neither a respawn nor an idle turn says first. */
const plainlySeen = (state: State, sighting: Sighting) =>
  atAttempt(lifecycleOf(state)) && !respawning(state, sighting) && !idleOf(state, sighting);

const phaseSpec = spec<(state: State, sighting: Sighting | undefined) => TaskPhase>({
  ensures: {
    settledReadsItsOutcome: {
      description: 'A settled task reads the outcome its final lifecycle state names: succeeded, failed or stopped',
      condition: ({ input: [state], output }) => {
        const outcome = outcomeOf(lifecycleOf(state));
        return outcome === null || output === outcome;
      },
    },
    stoppingExactlyWhenTheLifecycleIs: {
      description: 'A task reads stopping exactly when its lifecycle is stopping: a person asked it to stop and it has not settled',
      condition: ({ input: [state], output }) => (output === 'stopping') === (lifecycleOf(state) === 'stopping'),
    },
    inputRequiredExactlyWhenTheLifecycleIs: {
      description: "A task reads input-required exactly when its lifecycle waits on a person's answer, which a stop asked outranks",
      condition: ({ input: [state], output }) => (output === 'input-required') === (lifecycleOf(state) === 'input-required'),
    },
    restingReadsBetweenAttemptsOrPending: {
      description:
        'With nothing in flight and nothing to wait on, a task reads between-attempts once it had an attempt, and pending before its first',
      condition: ({ input: [state], output }) =>
        !resting(lifecycleOf(state)) || output === (state.attempts.length > 0 ? 'between-attempts' : 'pending'),
    },
    unseenAttemptReadsStarting: {
      description: 'An attempt in flight its harness does not list yet reads starting',
      condition: ({ input: [state, sighting], output }) =>
        !atAttempt(lifecycleOf(state)) || sighting !== undefined || output === 'starting',
    },
    respawnReadsRestarting: {
      description: 'An attempt in flight whose session its harness is respawning reads restarting',
      condition: ({ input: [state, sighting], output }) =>
        !atAttempt(lifecycleOf(state)) || sighting === undefined || !respawning(state, sighting) || output === 'restarting',
    },
    openBetweenTurnsReadsIdle: {
      description: "A long-lived task's session open between turns, not respawning, reads idle",
      condition: ({ input: [state, sighting], output }) =>
        !atAttempt(lifecycleOf(state)) ||
        sighting === undefined ||
        respawning(state, sighting) ||
        !idleOf(state, sighting) ||
        output === 'idle',
    },
    sessionWaitingOnAPersonReadsNeedsHuman: {
      description: 'An attempt in flight whose session waits on a person, neither respawning nor idle, reads needs-human',
      condition: ({ input: [state, sighting], output }) =>
        sighting === undefined || !plainlySeen(state, sighting) || !waitsOnPerson(sighting.state) || output === 'needs-human',
    },
    sessionAtWorkReadsWorkingOrQuiescent: {
      description: 'An attempt in flight whose session is at work reads quiescent while it computes nothing, else working',
      condition: ({ input: [state, sighting], output }) =>
        sighting === undefined ||
        !plainlySeen(state, sighting) ||
        !atWorkState(sighting.state) ||
        output === (sighting.busy === false ? 'quiescent' : 'working'),
    },
    sessionEndedOnItsHarnessReadsEnding: {
      description: 'An attempt in flight whose session its harness says has ended, its end not yet recorded, reads ending',
      condition: ({ input: [state, sighting], output }) =>
        sighting === undefined ||
        !plainlySeen(state, sighting) ||
        atWorkState(sighting.state) ||
        waitsOnPerson(sighting.state) ||
        output === 'ending',
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type PhaseOf = Implementation<typeof phaseSpec>;
