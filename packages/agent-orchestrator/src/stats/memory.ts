/**
 * The memory of a set of sessions summarised, one way for every reader of it: the tries of a workflow step (`stats.ts`, `views.ts`) and the
 * attempts of a long-lived session (`session-attempts.ts`), so that no figure drifts from another. Pure.
 */
import { medianOf, p90Of } from '../costs/index.ts';

/** What a try's session peaked at in memory and what admission counted it at, in bytes, each null where not said (`TryFact.memory`). */
export type TryMemoryFact = { peakBytes: number | null; inUsePeakBytes: number | null; askedBytes: number | null };

/**
 * The summary of one figure of a set of tries' sessions (`MemoryRow`'s peak, and its `inUse`, the most held in use with file cache left
 * out): how many tries measured it, their median, p90 and highest in bytes, each null where none did, and how many measured above what
 * admission counted them at.
 */
export type MemorySummary = {
  measured: number;
  medianBytes: number | null;
  p90Bytes: number | null;
  maxBytes: number | null;
  aboveAsked: number;
};

/**
 * The memory of a set of tries' sessions (`MemoryRow` but its workflow and step): the peaks measured, their median, p90 and highest,
 * what the
 * latest was counted at and how many passed it.
 * @param of The memory of each try that ran a session of its own, in their order.
 */
export function memoryOf(of: readonly TryMemoryFact[]) {
  const asked = of.flatMap((m) => (m.askedBytes === null ? [] : [m.askedBytes]));
  const peak = memorySummaryOf(of, (m) => m.peakBytes);
  return {
    tries: of.length,
    ...peak,
    askedBytes: asked.at(-1) ?? null,
    inUse: memorySummaryOf(of, (m) => m.inUsePeakBytes),
  };
}

/**
 * One figure of each try's memory summarised (`MemorySummary`), the same way for each, so that no figure drifts from another.
 * @param of The memory of each try that ran a session of its own.
 * @param figure The figure of a try's memory to summarise, null where it was not measured.
 */
function memorySummaryOf(of: readonly TryMemoryFact[], figure: (m: TryMemoryFact) => number | null) {
  const values = of.flatMap((m) => {
    const v = figure(m);
    return v === null ? [] : [v];
  });
  return {
    measured: values.length,
    medianBytes: medianOf(values),
    p90Bytes: p90Of(values),
    maxBytes: values.length ? Math.max(...values) : null,
    aboveAsked: of.filter((m) => {
      const v = figure(m);
      return v !== null && m.askedBytes !== null && v > m.askedBytes;
    }).length,
  } satisfies MemorySummary;
}
