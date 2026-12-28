import type { Holding } from '@/lib/inUse';

const MI = 2 ** 20;
const GI = 2 ** 30;

/** What an engineer's step was filed with: 4Gi asked under a limit of 7804Mi, no peak kept yet. */
export const ASKED = { request: '4Gi', limit: '7804Mi', askedBytes: 4 * GI, peakBytes: null, peakLimitBytes: null, inUsePeakBytes: null };

/** What a session holds at work, by where it stands under its limit, read twice ten seconds apart so its CPU rate is said. */
const READS = {
  within: [
    { memoryBytes: 3216 * MI, cpuSeconds: 614, at: '2026-11-15T18:00:00.000Z' },
    { memoryBytes: 3100 * MI, cpuSeconds: 600, at: '2026-11-15T17:59:50.000Z' },
  ],
  near: [
    { memoryBytes: 7_889_133_568, cpuSeconds: 658, at: '2026-11-15T18:00:00.000Z' },
    { memoryBytes: 7000 * MI, cpuSeconds: 600, at: '2026-11-15T17:59:50.000Z' },
  ],
} as const;

/**
 * What the tasks `tasks` of a step hold, and held ten seconds before, as `where` says.
 * @param where Where it stands under the session's limit.
 * @param tasks The ids of the tasks the figure sums: the step's session, or a command of its check.
 */
export const inUseBy = (where: keyof typeof READS, tasks: readonly string[]) => {
  const [inUse, inUseBefore] = READS[where];
  return { inUse: { ...inUse, tasks: [...tasks] }, inUseBefore: { ...inUseBefore, tasks: [...tasks] } } satisfies Pick<Holding, 'inUse' | 'inUseBefore'>;
};

/** A step whose session at work holds what `where` says. */
export const heldAt = (where: keyof typeof READS) =>
  ({ name: 'implement', taskId: 't-1', filed: { memory: ASKED } as Holding['filed'], ...inUseBy(where, ['t-1']) }) satisfies Holding;
