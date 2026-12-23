/**
 * How a part of the board moves (`motionOf`, proved by `contracts/motion.contract.ts`) and the way a page comes (`pageWayOf`, proved by
 * `contracts/page-way.contract.ts`), by the board's motion rule (`DESIGN.md`, *Motion*), and the look's motion tokens in Motion's units
 * (`MOTION`). Only the look's motion parts read it, and the frame's root for the page's way.
 */
import type { Motion, MotionOf, MotionTokens } from '../../contracts/motion.contract.ts';
import type { PageWayOf } from '../../contracts/page-way.contract.ts';

export type { PageWay } from '../../contracts/motion.contract.ts';

/**
 * The look's times and easings as Motion takes them (seconds): to leave and to come, `look/moving.css`'s own, and for a page to come, the
 * theme's `short-4`; held equal to both by `test/motion.test.ts`.
 */
export const MOTION: MotionTokens = {
  go: { duration: 0.11, ease: [0.3, 0, 1, 1] },
  come: { duration: 0.18, ease: [0, 0, 0, 1] },
  page: { duration: 0.2, ease: [0, 0, 0, 1] },
};

/** Whether the person asked for less motion, read as a part is about to move. */
export const stillAsked = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where every part ends: whole, in its own place. */
const REST = { opacity: 1, x: 0, y: 0 } as const satisfies Motion['animate'];

/**
 * What Motion is handed for a part: nothing moves under reduced motion; what comes with a first draw is drawn at once; a card rises in and
 * closes the gap by layout; a row rises in and folds its height; a page rises, or slides along its tabs the way the person went, and the
 * one it replaces goes at once.
 * @param asked What moves, whether the person asked for reduced motion, whether this is the first draw of what holds it, and a page's way.
 * @param tokens The look's times and easings.
 */
export const motionOf: MotionOf = (asked, tokens) => {
  if (asked.still)
    return {
      initial: undefined,
      animate: REST,
      exit: undefined,
      layout: false,
      collapse: false,
      transition: { duration: 0, ease: tokens.come.ease },
    };
  const page = asked.moved === 'page';
  const side = !page || asked.way === 'rise' ? 0 : asked.way === 'forward' ? 12 : -12;
  return {
    initial: asked.first ? undefined : { opacity: 0, x: side, y: side === 0 ? 8 : 0 },
    animate: REST,
    exit: page ? undefined : { opacity: 0, transition: tokens.go },
    layout: asked.moved === 'card',
    collapse: asked.moved === 'row',
    transition: page ? tokens.page : tokens.come,
  };
};

/**
 * The way the page `to` comes as the person leaves `from`: along the strip where both are its tabs, else it rises.
 * @param tabs The addresses of the strip's tabs, in their order; none where the page stands under no strip.
 * @param from The page the person was on.
 * @param to The page the person moves to.
 */
export const pageWayOf: PageWayOf = (tabs, from, to) => {
  const was = tabs.findIndex((tab) => tab === from);
  const now = tabs.findIndex((tab) => tab === to);
  if (was === -1 || now === -1 || was === now) return 'rise';
  return now > was ? 'forward' : 'back';
};
