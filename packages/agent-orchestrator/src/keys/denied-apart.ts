/**
 * The calls a session was refused, split once for every reader: those a rule, a mode or a check judged, and those nobody judged, for
 * which no allow rule would have changed anything. Pure.
 */
import type { UncheckedReason } from 'objects';
import type { DeniedCall } from '../../contracts/denials-measured.contract.ts';
import type { DeniedApart } from '../../contracts/denied-apart.contract.ts';

/**
 * A step's refused calls in words, each as a permission rule names it: the judged ones, and the others each with why nobody judged it.
 * What a listing, a brief, a retry's offer and the api say.
 */
export type RefusedCalls = {
  readonly denied: readonly string[];
  readonly unchecked: ReadonlyArray<{ readonly call: string; readonly reason: UncheckedReason }>;
};

/**
 * The refused calls a task's reading carries (`TaskSpend`), none where nobody read them.
 * @param read The task's reading, or undefined for a task nobody read.
 */
export const refusedCallsOf = (read: Partial<RefusedCalls> | undefined) =>
  ({ denied: read?.denied ?? [], unchecked: read?.unchecked ?? [] }) satisfies RefusedCalls;

/** Whether nobody judged the call: its record says why. */
const isUnchecked = (call: DeniedCall) => call.unchecked !== undefined;

/**
 * The judged calls of `calls` apart from those nobody judged. Proved by its contract (`contracts/denied-apart.contract.ts`).
 * @param calls The refused calls, as the runtime recorded them, one per call.
 */
export const deniedApart: DeniedApart = (calls) => ({
  denied: calls.filter((call) => !isUnchecked(call)),
  unchecked: calls.filter(isUnchecked),
});
