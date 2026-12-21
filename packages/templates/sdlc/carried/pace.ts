/**
 * When sdlc's two programs pass, and what a pass woken by the store reads: the pure decisions `follow.ts` waits by and `land.ts` and
 * `ci-watch.ts` read by, proved by `contracts/pace.contract.ts`, beside the template. It imports only that contract's types, by a whole
 * `import type`, which the run's type stripping erases, so the frozen copy, where no `contracts/` sits, loads nothing of it.
 */
import type { NextPassOf, ReadsNow, Wakes } from '../../contracts/pace.contract.ts';

export type {
  ConditionAsked,
  NextPass,
  NextPassOf,
  PassClock,
  PassKind,
  ReadsNow,
  WatchFrame,
  Wakes,
} from '../../contracts/pace.contract.ts';

/**
 * Whether a frame of the runs' watch wakes a pass: every one but a BOOKMARK.
 * @param f The frame, as the program read it.
 */
export const wakes: Wakes = (f) => f.type !== 'BOOKMARK';

/**
 * When the next pass begins and of what kind.
 * @param c What the program holds of its passes.
 */
export const nextPass: NextPassOf = (c) => {
  const backstopAt = c.fullAt + c.backstop;
  const floorAt = c.passAt + c.floor;
  if (c.lined && floorAt < backstopAt) return { kind: 'woken', at: floorAt };
  return { kind: 'full', at: backstopAt };
};

/**
 * Whether a pass reads the world for one due condition that is not decided.
 * @param a What the pass knows of the condition.
 */
export const readsNow: ReadsNow = (a) => !a.woken || !a.written || a.freed;
