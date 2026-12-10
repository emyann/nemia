/**
 * Whether the daemon clears the installed dependencies (`node_modules`) of a run's worktrees on this sweep, and the clock it keeps of the
 * run (agent-orchestrator, src/forget/prune/prune.ts, `depsIdle`). A run's worktrees keep their checkout; only what an install made goes,
 * and the next filing in the worktree installs it again (`keepWorktreeInstalled`), so clearing loses nothing a run needs.
 *
 * The clock starts when a sweep first finds the run at rest at a stamp (the revisions of its record, asks and markers,
 * `runs.stamps()`), and stands while every sweep after finds it at rest at that same stamp. A run that moves — a step filed, a try, a
 * round, an approval, a hold, a cancel — writes its record, so its stamp moves and its clock starts again. A run whose stamp cannot be
 * read keeps no clock, since nothing says it did not move. The dependencies are cleared once the clock has stood for `idle`
 * milliseconds. Each candidate carries the clock kept of it, joined by the caller.
 *
 * Not proved here: which runs are candidates (at rest, a repository's, a worktree folder holding `node_modules`, the sweep's
 * `WF_KEEP_WORKTREES` off) and that a process working in a worktree keeps it (`worksIn`): the verb and its tests hold those.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The clock a sweep keeps of a run it found at rest: the stamp it was found at, and since when, in milliseconds. */
export type DepsSeen = { readonly stamp: string; readonly at: number };

/** A run the sweep asks about: whether the pass found it at rest, its stamp now (null where the store gives none), its clock kept. */
export type DepsCandidate = { readonly atRest: boolean; readonly stamp: string | null; readonly seen: DepsSeen | null };

/** What the sweep does with a run: the clock to keep of it (null: none) and whether its dependencies are cleared now. */
export type DepsIdleAnswer = { readonly seen: DepsSeen | null; readonly clear: boolean };

/** Whether `c`'s kept clock is for the stamp it has now. */
const sameStamp = (c: DepsCandidate) => c.seen !== null && c.stamp !== null && c.seen.stamp === c.stamp;

/** Whether `n` is a whole number of milliseconds well inside what a double holds exactly, so a difference of two is exact. */
const whole = (n: number) => Number.isInteger(n) && Math.abs(n) <= 2 ** 50;

const depsIdleSpec = spec<(candidate: DepsCandidate, now: number, idle: number) => DepsIdleAnswer>({
  /** Every number is a whole one, as the clock gives, and the idle time is not negative. */
  requires: ({ input: [c, now, idle] }) => whole(now) && whole(idle) && idle >= 0 && (c.seen === null || whole(c.seen.at)),
  ensures: {
    aRunNotAtRestKeepsItsDependencies: {
      description: 'A run the pass did not find at rest keeps its dependencies, and no clock',
      condition: ({ input: [c], output }) => c.atRest || (!output.clear && output.seen === null),
    },
    aStampUnreadKeepsItsDependencies: {
      description: 'A run whose stamp cannot be read keeps its dependencies, and no clock',
      condition: ({ input: [c], output }) => c.stamp !== null || (!output.clear && output.seen === null),
    },
    theClockStartsAtRest: {
      description: 'A run found at rest at a stamp its clock is not for starts its clock now, at that stamp, and keeps its dependencies',
      condition: ({ input: [c, now], output }) =>
        !c.atRest ||
        c.stamp === null ||
        sameStamp(c) ||
        (!output.clear && output.seen !== null && output.seen.stamp === c.stamp && output.seen.at === now),
    },
    theClockStands: {
      description: 'A run still at rest at the stamp its clock is for keeps that clock',
      condition: ({ input: [c], output }) =>
        !c.atRest ||
        !sameStamp(c) ||
        (output.seen !== null && c.seen !== null && output.seen.stamp === c.seen.stamp && output.seen.at === c.seen.at),
    },
    clearedOnlyPastIdle: {
      description: 'Dependencies are cleared only of a run at rest whose clock, for its stamp now, has stood for the idle time',
      condition: ({ input: [c, now, idle], output }) =>
        !output.clear || (c.atRest && sameStamp(c) && c.seen !== null && now - c.seen.at >= idle),
    },
    clearedPastIdle: {
      description: 'A run at rest whose clock, for its stamp now, has stood for the idle time has its dependencies cleared',
      condition: ({ input: [c, now, idle], output }) =>
        !(c.atRest && sameStamp(c) && c.seen !== null && now - c.seen.at >= idle) || output.clear,
    },
  },
});

/** `depsIdle`'s type, which `src/forget/prune/prune.ts` takes. */
export type DepsIdle = Implementation<typeof depsIdleSpec>;
