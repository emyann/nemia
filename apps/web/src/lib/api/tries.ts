/**
 * A step's tries as `objects` says them (`StepTry`, `StepCloseout`, `StepCheck`, `StepAttempts`, read through the objects' client by
 * `steps.tries`), with the names the board's pages read their parts by.
 */
import type { StepCloseout } from 'objects';

export type { AttemptEnd, StepAttempts, StepCheck, StepCloseout, StepLog, StepTry, StepUnreadable } from 'objects';

/** How a session's attempt ended, in the engine's words. */
export type AttemptOutcome = import('objects').EngineOutcome;

/** A value a closeout handed on, by its name, and its link or null. */
export type StepValue = StepCloseout['values'][number];
