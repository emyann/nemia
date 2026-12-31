/** What a detached runner is given beside its spec and root (`detachedOps`): how its workers run. */
import type { Backend } from '../backend.ts';
import { OUTPUT_BOUNDS, type OutputBounds } from '../../core/output-part.ts';
import { STALE_MS } from './run-file.ts';
import { WORKER_BEAT_MS, WORKER_STOP_GRACE_MS } from './worker-bounds.ts';

/**
 * How a detached runner's workers run: their stop grace (`stopGraceMs`, default `WORKER_STOP_GRACE_MS`) and their heartbeat
 * (`beatMs`, default `WORKER_BEAT_MS`), written onto every plan for the worker to read, and the size a long-lived run's output is kept
 * within (`keep`, default `OUTPUT_BOUNDS`), written onto such a run's. Options so that a test of a stop, a heartbeat or a cut shortens
 * them rather than waiting the shipped bounds out (`test/detached.test.ts`).
 */
export type DetachedOptions = {
  stopGraceMs?: number;
  beatMs?: number;
  keep?: OutputBounds;
  /** Where its workers run (`hostBackend`): the engine's choice, no task's. Absent: the host's, in the user manager's own slice. */
  backend?: Backend;
  /** The names of the engine's environment let through to its workers beside what each inherits (`inheritedEnv`). Absent: none. */
  inherits?: readonly string[];
  /** Whether its harness is privileged (`Privileged`), so its workers are told where the machine's own sign-ins answer. Absent: it is not. */
  onHost?: boolean;
};

/**
 * The bounds `options` give, each defaulted to the shipped one. Throws a `RangeError` for a beat not above 0 and under `STALE_MS`:
 * the lease would read a live worker beating so as dead.
 * @param options The runner's options,: `stopGraceMs` and `beatMs`, in milliseconds, and `keep`, in bytes.
 */
export function workerBoundsOf(options: DetachedOptions) {
  const stopGraceMs = options.stopGraceMs ?? WORKER_STOP_GRACE_MS;
  const beatMs = options.beatMs ?? WORKER_BEAT_MS;
  if (!(beatMs > 0 && beatMs < STALE_MS))
    throw new RangeError(`detachedOps: beatMs ${beatMs} must be above 0 and under STALE_MS (${STALE_MS}): give a shorter beat, or none`);
  return { stopGraceMs, beatMs, keep: options.keep ?? OUTPUT_BOUNDS };
}
