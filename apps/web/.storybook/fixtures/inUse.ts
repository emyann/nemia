import type { Holding } from '@/lib/inUse';

const MI = 2 ** 20;
const GI = 2 ** 30;

/** What an engineer's step was filed with: 4Gi asked under a limit of 7804Mi, no peak kept yet. */
export const ASKED = { request: '4Gi', limit: '7804Mi', askedBytes: 4 * GI, peakBytes: null, peakLimitBytes: null, inUsePeakBytes: null };

/** What a session holds at work, by where it stands under its limit, read twice ten seconds apart so its CPU rate is said. */
export const IN_USE = {
  within: {
    inUse: { memoryBytes: 3216 * MI, cpuSeconds: 614, at: '2026-11-15T18:00:00.000Z' },
    inUseBefore: { memoryBytes: 3100 * MI, cpuSeconds: 600, at: '2026-11-15T17:59:50.000Z' },
  },
  near: {
    inUse: { memoryBytes: 7_889_133_568, cpuSeconds: 658, at: '2026-11-15T18:00:00.000Z' },
    inUseBefore: { memoryBytes: 7000 * MI, cpuSeconds: 600, at: '2026-11-15T17:59:50.000Z' },
  },
} as const;

/** A step whose session at work holds what `where` says. */
export const heldAt = (where: keyof typeof IN_USE) =>
  ({ name: 'implement', filed: { memory: ASKED } as Holding['filed'], ...IN_USE[where] }) satisfies Holding;
