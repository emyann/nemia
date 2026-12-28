/**
 * How a part of the board moves, by the board's motion rule (`DESIGN.md`, *Motion*): what Motion is handed for a card of a grid that
 * comes, goes or changes place, for a row of a list that comes or goes, and for a page's content when the person moves to another page
 * (`motionOf`, `src/facts/motion.ts`, read by the look's motion parts alone). A card or a row arrives with a short rise and a fade; a card
 * fades as it leaves, in place, and the cards around it close the gap; a row fades and folds its height, so the frame that holds it
 * follows. A page comes the way the person went: a short slide from the side of the tab pressed, along one strip of tabs, and a short
 * rise from anywhere else; the page it replaces goes at once. What is drawn with its list's or the frame's first draw is drawn at once,
 * and a person who asked for reduced motion sees nothing move, fades included. The times and easings are the tokens handed in (`MOTION`,
 * the same file, held equal to the look's stylesheets by a node test).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A cubic Bézier easing as Motion takes it: its four numbers, as CSS's `cubic-bezier()` writes them. */
export type Ease = readonly [number, number, number, number];

/** How long a change takes, in seconds, and on which easing. */
export type Timing = { readonly duration: number; readonly ease: Ease };

/** The look's motion tokens in Motion's units: to leave (`go`), to arrive or close a gap (`come`), and for a page to come (`page`). */
export type MotionTokens = { readonly go: Timing; readonly come: Timing; readonly page: Timing };

/** What moves: a card of a grid, a row of a list in a frame or a table, or a page's content. */
export type Moved = 'card' | 'row' | 'page';

/** The way a page comes: along its strip of tabs, to a tab further on or one before, or from anywhere else, rising. */
export type PageWay = 'forward' | 'back' | 'rise';

/**
 * What a motion part asks: what it moves, whether nothing may move (`still`: the person asked for reduced motion), whether it is drawn
 * at once (`first`: the frame's first page, an item drawn with its list, or a page whose head travels in), and the way a page comes
 * (`way`, which a card and a row do not read).
 */
export type MotionAsked = { readonly moved: Moved; readonly still: boolean; readonly first: boolean; readonly way: PageWay };

/**
 * What Motion is handed: where the part starts (none: where it ends, drawn at once), its offsets in pixels; where it ends; how it leaves
 * (none: removed at once); whether a change of its place is animated (`layout`); whether its height folds with its fade as it comes and
 * goes (`collapse`: the part adds `height` 0 to where it starts and leaves, and `auto` to where it ends); and its timing.
 */
export type Motion = {
  readonly initial: { readonly opacity: 0; readonly x: number; readonly y: number } | undefined;
  readonly animate: { readonly opacity: 1; readonly x: 0; readonly y: 0 };
  readonly exit: { readonly opacity: 0; readonly transition: Timing } | undefined;
  readonly layout: boolean;
  readonly collapse: boolean;
  readonly transition: Timing;
};

/** How far a part rises as it arrives, and how far a page slides along its tabs, in pixels. */
const RISE = 8;
const SLIDE = 12;

/** Whether two timings are the same time on the same curve. */
const sameTiming = (a: Timing, b: Timing) =>
  a.duration === b.duration && a.ease[0] === b.ease[0] && a.ease[1] === b.ease[1] && a.ease[2] === b.ease[2] && a.ease[3] === b.ease[3];

/** Whether a timing is one that may be played: a time above none and no longer than the rule's 350 ms, on a finite curve. */
const playable = (timing: Timing) => timing.duration > 0 && timing.duration <= 0.35 && timing.ease.every((point) => Number.isFinite(point));

const motionOfSpec = spec<(asked: MotionAsked, tokens: MotionTokens) => Motion>({
  requires: ({ input: [, tokens] }) => playable(tokens.go) && playable(tokens.come) && playable(tokens.page),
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
      description: "What comes with the frame's or its list's first draw, or with a head that travels in, is drawn at once",
      condition: ({ input: [asked], output }) => !asked.first || output.initial === undefined,
    },
    itemsRise: {
      description: 'Where things may move, a card or a row that arrives after the first draw fades in with a rise of 8 pixels',
      condition: ({ input: [asked], output }) =>
        asked.moved === 'page' ||
        asked.still ||
        asked.first ||
        (output.initial !== undefined && output.initial.x === 0 && output.initial.y === RISE),
    },
    pagesRise: {
      description: 'Where things may move, a page come to from outside its tabs fades in with a rise of 8 pixels',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'page' ||
        asked.way !== 'rise' ||
        asked.still ||
        asked.first ||
        (output.initial !== undefined && output.initial.x === 0 && output.initial.y === RISE),
    },
    tabsSlideTheWayTheyWent: {
      description:
        'Where things may move, a page come to along its tabs slides 12 pixels, from the right going forward, from the left going back',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'page' ||
        asked.way === 'rise' ||
        asked.still ||
        asked.first ||
        (output.initial !== undefined && output.initial.y === 0 && output.initial.x === (asked.way === 'forward' ? SLIDE : -SLIDE)),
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
    pagesReplaceAtOnce: {
      description: 'A page never folds nor moves by its place, and the page it replaces goes at once',
      condition: ({ input: [asked], output }) =>
        asked.moved !== 'page' || (!output.layout && !output.collapse && output.exit === undefined),
    },
    leavesOnGo: {
      description: "A leaving takes the look's time and easing to go",
      condition: ({ input: [, tokens], output }) => output.exit === undefined || sameTiming(output.exit.transition, tokens.go),
    },
    itemsComeOnCome: {
      description: "Where things may move, a card's or a row's arrival and a gap closing take the look's time and easing to come",
      condition: ({ input: [asked, tokens], output }) =>
        asked.moved === 'page' || asked.still || sameTiming(output.transition, tokens.come),
    },
    pagesComeOnPage: {
      description: "Where things may move, a page takes the look's time and easing for a page",
      condition: ({ input: [asked, tokens], output }) =>
        asked.moved !== 'page' || asked.still || sameTiming(output.transition, tokens.page),
    },
  },
});
export type MotionOf = Implementation<typeof motionOfSpec>;
