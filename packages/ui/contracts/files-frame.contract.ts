/**
 * What the look's files frame decides (`src/facts/filesFrame.ts`), as its parts ask it (`src/parts/FilesFrame.tsx`,
 * `PairCompare.tsx`): which file is shown after a step along the strip, where the wipe's line stands after a key, what B does to a pair,
 * which lines of a text or a log are drawn, what a pair is drawn as once its pictures have loaded or failed, and the box its two
 * pictures share. Where the line stands under the pointer is `shareOf` (`chart-scale.contract.ts`), the pointer's share of the pictures'
 * width; which text is a log is `viewerOf` (`artifact-viewer.contract.ts`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A step along the strip: to the file before the one shown, or to the one after it. */
export type StripStep = 'previous' | 'next';

/** Whether `n` is a count or a length of the frame: a whole number, never below zero, well within what a double counts. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000;

const fileAfterSpec = spec<(at: number, count: number, step: StripStep) => number>({
  /** The file shown is one of the strip's. */
  requires: ({ input: [at, count] }) => whole(at) && whole(count) && at < count,
  ensures: {
    nextIsOneOn: {
      description: 'The next file is the one after the file shown',
      condition: ({ input: [at, count, step], output }) => step !== 'next' || at === count - 1 || output === at + 1,
    },
    previousIsOneBack: {
      description: 'The previous file is the one before the file shown',
      condition: ({ input: [at, , step], output }) => step !== 'previous' || at === 0 || output === at - 1,
    },
    stopsAtItsEnds: {
      description: 'The strip has two ends: past the last file and before the first, the file shown stays',
      condition: ({ input: [at, count, step], output }) => !(step === 'next' ? at === count - 1 : at === 0) || output === at,
    },
  },
});

/** `fileAfter`'s type, which src/facts/filesFrame.ts takes. */
export type FileAfter = Implementation<typeof fileAfterSpec>;

/** A key that moves the wipe's line, by the browser's own name for it. */
export type LineKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowDown' | 'ArrowUp' | 'PageDown' | 'PageUp' | 'Home' | 'End';

/** The pictures' whole width, in the thousandths the line's place is counted in. */
const WIDTH = 1000;

/** How far an arrow moves the line: a fiftieth of the width. */
const STEP = 20;

/** How far a page key moves it: a tenth of the width. */
const PAGE = 100;

/** Whether a key moves the line toward the pictures' left edge. */
const goesBack = (key: LineKey) => key === 'ArrowLeft' || key === 'ArrowDown' || key === 'PageDown';

/** Whether a key moves the line toward the pictures' right edge. */
const goesOn = (key: LineKey) => key === 'ArrowRight' || key === 'ArrowUp' || key === 'PageUp';

/** How far a key that is no end's moves the line. */
const reach = (key: LineKey) => (key === 'PageDown' || key === 'PageUp' ? PAGE : STEP);

const lineAfterSpec = spec<(at: number, key: LineKey) => number>({
  requires: ({ input: [at] }) => whole(at) && at <= WIDTH,
  ensures: {
    onThePictures: {
      description: 'The line never leaves the pictures: it stands from their left edge to their right one',
      condition: ({ output }) => output >= 0 && output <= WIDTH,
    },
    backByItsReach: {
      description: 'Left, Down and Page Down move the line left, an arrow by a fiftieth and a page by a tenth, where there is the room',
      condition: ({ input: [at, key], output }) => !goesBack(key) || at < reach(key) || output === at - reach(key),
    },
    onByItsReach: {
      description: 'Right, Up and Page Up move the line right, an arrow by a fiftieth and a page by a tenth, where there is the room',
      condition: ({ input: [at, key], output }) => !goesOn(key) || at + reach(key) > WIDTH || output === at + reach(key),
    },
    toTheEdgeWhereShort: {
      description: 'With less room than its reach, a key takes the line to the edge it goes to',
      condition: ({ input: [at, key], output }) =>
        (!(goesBack(key) && at < reach(key)) || output === 0) && (!(goesOn(key) && at + reach(key) > WIDTH) || output === WIDTH),
    },
    homeAndEnd: {
      description: 'Home takes the line to the left edge, which shows the after whole, and End to the right one, which shows the before',
      condition: ({ input: [, key], output }) => (key !== 'Home' || output === 0) && (key !== 'End' || output === WIDTH),
    },
  },
});

/** `lineAfter`'s type, which src/facts/filesFrame.ts takes. */
export type LineAfter = Implementation<typeof lineAfterSpec>;

/** How a pair is compared: the line that wipes from one to the other, both side by side, or one in the other's place. */
export type CompareMode = 'wipe' | 'side' | 'blink';

/** One picture of a pair. */
export type PairSide = 'before' | 'after';

/** How a pair is compared now: its mode, and the picture Blink shows, kept while another mode is drawn. */
export type Compared = { readonly mode: CompareMode; readonly side: PairSide };

const blinkedSpec = spec<(now: Compared) => Compared>({
  ensures: {
    alwaysBlink: {
      description: 'B compares by Blink, whatever the mode was',
      condition: ({ output }) => output.mode === 'blink',
    },
    opensOnTheBefore: {
      description: 'From another mode, B opens Blink on the before, so the next press shows what changed',
      condition: ({ input: [now], output }) => now.mode === 'blink' || output.side === 'before',
    },
    swapsInBlink: {
      description: 'In Blink, each press puts the other picture in the place of the one shown',
      condition: ({ input: [now], output }) => now.mode !== 'blink' || output.side !== now.side,
    },
  },
});

/** `blinked`'s type, which src/facts/filesFrame.ts takes. */
export type Blinked = Implementation<typeof blinkedSpec>;

/** Which end of a text is drawn: its first lines, or a log's last ones. */
export type TextEnd = 'first' | 'last';

/** The lines drawn: from the line at `from`, counted from 0, up to the one before `to`. */
export type LineRange = { readonly from: number; readonly to: number };

/** The most lines of a text the frame draws. */
const MOST = 40;

const linesDrawnSpec = spec<(count: number, end: TextEnd) => LineRange>({
  requires: ({ input: [count] }) => whole(count),
  ensures: {
    wholeWhenShort: {
      description: 'A text of forty lines or fewer is drawn whole',
      condition: ({ input: [count], output }) => count > MOST || (output.from === 0 && output.to === count),
    },
    fortyWhenLong: {
      description: 'Of a longer one, forty lines are drawn',
      condition: ({ input: [count], output }) => count <= MOST || output.to - output.from === MOST,
    },
    aTextFromItsFirst: {
      description: 'A text is drawn from its first line',
      condition: ({ input: [, end], output }) => end !== 'first' || output.from === 0,
    },
    aLogToItsLast: {
      description: 'A log is drawn to its last line',
      condition: ({ input: [count, end], output }) => end !== 'last' || output.to === count,
    },
  },
});

/** `linesDrawn`'s type, which src/facts/filesFrame.ts takes. */
export type LinesDrawn = Implementation<typeof linesDrawnSpec>;

/** Where a picture's read stands: still out, in, or failed. */
export type PictureRead = 'out' | 'in' | 'failed';

/** What a pair is drawn as: its wait, the two compared, the one of them that could be read, or neither. */
export type PairState = 'waiting' | 'compared' | 'after' | 'before' | 'neither';

const pairDrawnSpec = spec<(before: PictureRead, after: PictureRead) => PairState>({
  ensures: {
    waitsForBoth: {
      description: 'A pair is waited for exactly while either of its pictures is still out, so none is taken for a single one too soon',
      condition: ({ input: [before, after], output }) => (output === 'waiting') === (before === 'out' || after === 'out'),
    },
    comparedOnlyWhole: {
      description: 'A pair is compared exactly when both its pictures are in',
      condition: ({ input: [before, after], output }) => (output === 'compared') === (before === 'in' && after === 'in'),
    },
    theAfterAlone: {
      description: 'A pair whose before failed is its after, a single picture',
      condition: ({ input: [before, after], output }) => (output === 'after') === (before === 'failed' && after === 'in'),
    },
    theBeforeAlone: {
      description: 'A pair whose after failed is its before, a single picture',
      condition: ({ input: [before, after], output }) => (output === 'before') === (before === 'in' && after === 'failed'),
    },
  },
});

/** `pairDrawn`'s type, which src/facts/filesFrame.ts takes. */
export type PairDrawn = Implementation<typeof pairDrawnSpec>;

/** A picture's own size, in its pixels. */
export type PictureSize = { readonly width: number; readonly height: number };

/** Whether `size` is a loaded picture's: whole pixels, at least one each way. */
const pictured = (size: PictureSize) => whole(size.width) && whole(size.height) && size.width > 0 && size.height > 0;

const pairBoxSpec = spec<(before: PictureSize, after: PictureSize) => PictureSize>({
  requires: ({ input: [before, after] }) => pictured(before) && pictured(after),
  ensures: {
    holdsBoth: {
      description: 'The box a pair shares holds each picture whole, both at one scale from its top left corner',
      condition: ({ input: [before, after], output }) =>
        output.width >= before.width && output.width >= after.width && output.height >= before.height && output.height >= after.height,
    },
    noLargerThanItMust: {
      description: 'It is no wider than the wider picture and no taller than the taller one',
      condition: ({ input: [before, after], output }) =>
        (output.width === before.width || output.width === after.width) &&
        (output.height === before.height || output.height === after.height),
    },
  },
});

/** `pairBox`'s type, which src/facts/filesFrame.ts takes. */
export type PairBox = Implementation<typeof pairBoxSpec>;
