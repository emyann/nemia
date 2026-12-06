/**
 * Which roots of the store one sweep of the disk's measure walks (agent-orchestrator, src/disk/disk.ts, `diskWalked`), and so which it
 * answers from the tally an earlier sweep kept. Every root is walked but one of a run the latest pass found at rest, whose stamp (the
 * revisions of its record, asks and markers, `runs.stamps()`) is the one its kept tally was walked at, less than `again` milliseconds
 * ago: nothing the store writes moved it, and the backstop, for what a process writes under it unseen, has not come. A root of no run,
 * of a run at work, never walked or whose stamp cannot be read (`null`) is walked on every sweep, as today.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A root of the sweep, by its path: the run it is kept for (null for the store's own), that run's stamp now, and whether it is at rest. */
export type DiskRootAsked = {
  readonly path: string;
  readonly run: string | null;
  readonly stamp: string | null;
  readonly atRest: boolean;
};

/** A root's kept tally, as far as the choice reads it: its path, the stamp of its run when it was walked, and when, in milliseconds. */
export type DiskTallyKept = { readonly path: string; readonly stamp: string | null; readonly at: number };

/** Whether the kept tally of `root` still answers for it at `now`. */
const standing = (kept: readonly DiskTallyKept[], root: DiskRootAsked, now: number, again: number) => {
  const tally = kept.find((k) => k.path === root.path);
  return (
    root.run !== null &&
    root.atRest &&
    root.stamp !== null &&
    tally !== undefined &&
    tally.stamp === root.stamp &&
    now - tally.at < again
  );
};

/** Whether `n` is a whole number well inside what a double holds exactly, so a difference of two is exact. */
const whole = (n: number) => Number.isInteger(n) && Math.abs(n) <= 2 ** 50;

const diskWalkedSpec = spec<
  (roots: readonly DiskRootAsked[], kept: readonly DiskTallyKept[], now: number, again: number) => readonly string[]
>({
  /** Each root and each kept tally names its path once, and every time is a whole number of milliseconds, as the clock gives. */
  requires: ({ input: [roots, kept, now, again] }) =>
    whole(now) &&
    whole(again) &&
    kept.every((k) => whole(k.at)) &&
    roots.every((a, i) => roots.every((b, j) => i === j || a.path !== b.path)) &&
    kept.every((a, i) => kept.every((b, j) => i === j || a.path !== b.path)),
  ensures: {
    walksOnlyItsRootsInOrder: {
      description: 'A sweep walks only roots it was asked, in their order',
      condition: ({ input: [roots], output }) => {
        const asked = roots.map((r) => r.path).filter((p) => output.some((o) => o === p));
        return output.length === asked.length && output.every((p, i) => p === asked[i]);
      },
    },
    aStandingTallyIsNotWalked: {
      description: 'A root of a run at rest whose stamp has not moved since its tally, within the backstop, is not walked again',
      condition: ({ input: [roots, kept, now, again], output }) =>
        roots.every((r) => !standing(kept, r, now, again) || !output.some((p) => p === r.path)),
    },
    everyOtherRootIsWalked: {
      description:
        'A root of no run, of a run at work, never walked, whose stamp moved or cannot be read, or past the backstop, is walked',
      condition: ({ input: [roots, kept, now, again], output }) =>
        roots.every((r) => standing(kept, r, now, again) || output.some((p) => p === r.path)),
    },
  },
});

/** `diskWalked`'s type, which `src/disk/disk.ts` takes. */
export type DiskWalked = Implementation<typeof diskWalkedSpec>;
