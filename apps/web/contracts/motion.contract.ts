/**
 * How a part of the board moves, by the board's motion rule (`DESIGN.md`, *Motion*): what Motion is handed for a card of a grid that
 * comes, goes or changes place (an Inbox card, a waiting run's card), for a row of a list that comes or goes (a waiting run's row on Home,
 * a row of the Inbox's list), and for a page's content when the person moves to another page (`motionOf`, `src/lib/motion.ts`, read by
 * the look's motion parts alone). A card fades in as it arrives and out as it leaves, in place, and the cards around it close the gap;
 * a row fades and folds its height, so the frame that holds it follows; a page only fades in, nothing of it slides, and the page it
 * replaces goes at once. What is drawn with its list's or the frame's first draw is drawn at once, and a person who asked for reduced
 * motion sees nothing move, fades included. Leaving is short and arriving long, both on the look's standard easing, from the tokens
 * handed in (`MOTION`, the same file, held equal to the theme by a node test).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A cubic Bézier easing as Motion takes it: its four numbers, as CSS's `cubic-bezier()` writes them. */
export type Ease = readonly [number, number, number, number];

/** The look's motion tokens in Motion's units: `short` to leave (seconds), `long` to arrive or to close a gap, and the standard easing. */
export type MotionTokens = { readonly short: number; readonly long: number; readonly ease: Ease };

/** What moves: a card of a grid, a row of a list in a frame or a table, or a page's content. */
export type Moved = 'card' | 'row' | 'page';

/**
 * What a motion part asks: what it moves, whether nothing may move (`still`: the person asked for reduced motion), and whether this is
 * the first draw of what holds it (`first`: the frame's first page, or an item drawn with its list).
 */
export type MotionAsked = { readonly moved: Moved; readonly still: boolean; readonly first: boolean };

/** How long a change takes, and on which easing. */
export type Timing = { readonly duration: number; readonly ease: Ease };

/**
 * What Motion is handed: where the part starts (none: where it ends, drawn at once), where it ends, how it leaves (none: removed at
 * once), whether a change of its place is animated (`layout`), whether its height folds with its fade as it comes and goes
 * (`collapse`: the part adds `height` 0 to where it starts and leaves, and `auto` to where it ends), and its timing.
 */
export type Motion = {
  readonly initial: { readonly opacity: 0 } | undefined;
  readonly animate: { readonly opacity: 1 };
  readonly exit: { readonly opacity: 0; readonly transition: Timing } | undefined;
  readonly layout: boolean;
  readonly collapse: boolean;
  readonly transition: Timing;
};

/** Whether two easings are the same curve. */
const sameEase = (a: Ease, b: Ease) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];

const motionOfSpec = spec<(asked: MotionAsked, tokens: MotionTokens) => Motion>({
  requires: ({ input: [, tokens] }) =>
    tokens.short > 0 && tokens.long > tokens.short && Number.isFinite(tokens.long) && tokens.ease.every((point) => Number.isFinite(point)),
  ensures: {
    stillMovesNothing: {
      description: 'Under reduced motion nothing moves, fades included: drawn at once, removed at once, no gap closed, no time taken',
      condition: ({ input: [asked], output }) =>
        !asked.still ||
        (output.initial === undefined &&
          output.exit === undefined &&
          !output.layout &&
          !output.collapse &&
          output.transition.duration === 0),
    },
    firstDrawnAtOnce: {
      description: "What comes with the frame's or its list's first draw is drawn at once, never faded in",
      condition: ({ input: [asked], output }) => !asked.first || output.initial === undefined,
    },
    arrivesFaded: {
      description: 'Where things may move, what arrives after the first draw fades in from nothing',
      condition: ({ input: [asked], output }) => asked.still || asked.first || output.initial !== undefined,
    },
    cardsLeaveAndMakeRoom: {
      description: 'Where things may move, a card fades out as it leaves, in place, and the cards around it move to close the gap',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'card' || asked.still || (output.exit !== undefined && output.layout && !output.collapse),
    },
    rowsFold: {
      description: 'Where things may move, a row fades out as it leaves and folds its height, so the frame that holds it follows',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'row' || asked.still || (output.exit !== undefined && output.collapse && !output.layout),
    },
    pageNeverSlides: {
      description: 'A page only fades in: nothing of it slides or folds, and the page it replaces goes at once',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'page' || (!output.layout && !output.collapse && output.exit === undefined),
    },
    leavesShort: {
      description: "A leaving takes the look's short duration, on its standard easing",
      condition: ({ input: [, tokens], output }) =>
        output.exit === undefined ||
        (output.exit.transition.duration === tokens.short && sameEase(output.exit.transition.ease, tokens.ease)),
    },
    arrivesLong: {
      description: "Where things may move, an arrival and a gap closing take the look's long duration, on its standard easing",
      condition: ({ input: [asked, tokens], output }) =>
        asked.still || (output.transition.duration === tokens.long && sameEase(output.transition.ease, tokens.ease)),
    },
  },
});
export type MotionOf = Implementation<typeof motionOfSpec>;
