/**
 * A task's phase is its lifecycle state read through one table (`PHASE_OF_STATE`). Every journal of the lifecycle's corpus is read through
 * `viewOfState`, with no sighting and with a live one, and each lifecycle state reads only the phases the table names for it; a task
 * asked to stop reads `stopping` whatever it was doing, and admission reads the same word.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { fold, lifecycleOf, nameFor, type Event, type Sighting } from './domain.ts';
import { holdsSlot } from './admission.ts';
import { viewOfState } from './engine/engine.ts';
import { PHASE_OF_STATE } from './phase.ts';
import { STATES, type LifecycleState } from './lifecycle.ts';
import { at, filed, JOURNALS, S, signed, spawned, starting, TASK } from '../../test/lifecycle-corpus.ts';

const stopAsked = (events: Event[]) => [...events, { kind: 'stop-requested', at: at(5 * S) } satisfies Event];

const HELD_SIGNED_ASKED = stopAsked([filed({ holdOpen: true }), starting(1), spawned(1), signed(1)]);

const JOURNAL_SET: Record<string, Event[]> = {
  ...JOURNALS,
  'held open, signed, asked to stop': HELD_SIGNED_ASKED,
  'settled failed': [filed(), starting(1), spawned(1), signed(1), { kind: 'settled', at: at(3 * S), outcome: 'failed' } satisfies Event],
  'settled stopped': [filed(), starting(1), spawned(1), signed(1), { kind: 'settled', at: at(3 * S), outcome: 'stopped' } satisfies Event],
};

const live: Sighting = { sessionId: 's1', state: 'working', busy: true, held: true };

const reads = (events: Event[]) => {
  const state = fold(TASK, events);
  const last = state.attempts.at(-1);
  const sightings = last ? [new Map<string, Sighting>(), new Map([[nameFor(TASK, last.n), live]])] : [new Map<string, Sighting>()];
  return { state, phases: sightings.map((seen) => viewOfState(state, seen).phase) };
};

const AT_ATTEMPT = ['starting', 'working', 'quiescent', 'restarting', 'idle', 'needs-human', 'ending'];

const ALLOWED: Record<LifecycleState, readonly string[]> = {
  submitted: ['pending', 'between-attempts'],
  starting: AT_ATTEMPT,
  working: AT_ATTEMPT,
  'input-required': ['input-required'],
  stopping: ['stopping'],
  ending: ['pending', 'between-attempts'],
  completed: ['succeeded'],
  failed: ['failed'],
  canceled: ['stopped'],
};

describe("a task's phase is read off its lifecycle state", () => {
  test('every journal reads only the phases the table names for its lifecycle state, and every state is read', () => {
    const seen = new Set<LifecycleState>();
    for (const [name, events] of Object.entries(JOURNAL_SET)) {
      const { state, phases } = reads(events);
      const lc = lifecycleOf(state);
      seen.add(lc);
      for (const phase of phases) assert.ok(ALLOWED[lc].includes(phase), `${name}: ${lc} read ${phase}`);
    }
    assert.deepEqual([...seen].sort(), [...STATES].sort());
    assert.deepEqual(Object.keys(PHASE_OF_STATE).sort(), [...STATES].sort());
  });

  test('a task held open, signed, then asked to stop reads stopping, and holds its slot', () => {
    assert.deepEqual(reads(HELD_SIGNED_ASKED).phases, ['stopping', 'stopping']);
    assert.equal(holdsSlot({ phase: 'stopping' }), true);
  });

  test('a task asked to stop with an attempt in flight reads stopping, never working', () => {
    assert.deepEqual(reads(stopAsked([filed(), starting(1), spawned(1)])).phases, ['stopping', 'stopping']);
  });
});
