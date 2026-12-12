/**
 * How a part of the board moves (`motionOf`, proved by `contracts/motion.contract.ts`), by the board's motion rule (`DESIGN.md`,
 * *Motion*), and the look's motion tokens in Motion's units (`MOTION`). Only the look's motion parts read it.
 */
import type { Motion, MotionAsked, MotionOf, MotionTokens } from '../../contracts/motion.contract.ts';

/** The look's durations and standard easing as Motion takes them (seconds), held equal to the theme's by `test/motion.test.ts`. */
export const MOTION: MotionTokens = { short: 0.11, long: 0.18, ease: [0.2, 0, 0, 1] };

/** What a part that does not move is handed: drawn at once, removed at once, no time taken. */
const STILL = (tokens: MotionTokens) =>
  ({
    initial: undefined,
    animate: { opacity: 1 },
    exit: undefined,
    layout: false,
    collapse: false,
    transition: { duration: 0, ease: tokens.ease },
  }) satisfies Motion;

/**
 * What Motion is handed for a part: nothing moves under reduced motion; what comes with a first draw is drawn at once; a card fades and
 * closes the gap by layout; a row fades and folds its height; a page only fades in and the one it replaces goes at once.
 * @param asked What moves, whether the person asked for reduced motion, and whether this is the first draw of what holds it.
 * @param tokens The look's durations and easing.
 */
export const motionOf: MotionOf = (asked: MotionAsked, tokens: MotionTokens) => {
  if (asked.still) return STILL(tokens);
  const timing = { duration: tokens.long, ease: tokens.ease };
  return {
    initial: asked.first ? undefined : { opacity: 0 },
    animate: { opacity: 1 },
    exit: asked.moved === 'page' ? undefined : { opacity: 0, transition: { duration: tokens.short, ease: tokens.ease } },
    layout: asked.moved === 'card',
    collapse: asked.moved === 'row',
    transition: timing,
  };
};
