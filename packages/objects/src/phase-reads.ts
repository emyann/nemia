/**
 * What a run's or a step's phase says, read here so nothing outside compares it with a word. Apart from `words.ts`, whose lists every
 * file of `objects` loads. Pure.
 */
import type { CardState } from './card.ts';
import type { RunPhase, StepPhase } from './words.ts';

/**
 * Whether a run's phase, or a card's state read off one, says it waits on a person.
 * @param phase The phase or the state, null where none is known.
 */
export const waitsOnAPerson = (phase: RunPhase | CardState | null) => phase === 'waiting';

/**
 * Whether a run's phase says a step of it is at work.
 * @param phase The phase, null where none is known.
 */
export const isAtWork = (phase: RunPhase | null) => phase === 'running';

/**
 * Whether a step's phase says it has not acted yet.
 * @param phase The phase.
 */
export const isPending = (phase: StepPhase) => phase === 'pending';
