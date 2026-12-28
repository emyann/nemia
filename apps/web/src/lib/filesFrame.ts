/**
 * What the look's files frame decides, as `FilesFrame`, `PairCompare` and `FileStrip` ask it (`src/components/look`); proved by
 * `contracts/files-frame.contract.ts`. Pure, with file imports only.
 */
import type { Blinked, FileAfter, LineAfter, LinesDrawn, PairBox, PairDrawn } from '../../contracts/files-frame.contract.ts';

export type { Compared, CompareMode, LineKey, PairSide, PairState, PictureSize } from '../../contracts/files-frame.contract.ts';

/** The pictures' whole width, in the thousandths the wipe's line is placed in. */
const WIDTH = 1000;

/**
 * Where the pointer puts the wipe's line, in thousandths of the pictures' width.
 * @param left How far the pointer is from the pictures' left edge, in pixels.
 * @param width The pictures' width, in pixels, above zero.
 */
export const lineAt = (left: number, width: number) => Math.round((WIDTH * Math.min(Math.max(0, left), width)) / width);

/** How far an arrow moves the line, and how far a page key does. */
const STEP = 20;
const PAGE = 100;

/** The most lines of a text the frame draws. */
const MOST = 40;

/**
 * Which file is shown after a step along the strip, by its index: the one beside it, or the same at the strip's end.
 * @public tsverify proves it through this export.
 * @param at The index of the file shown.
 * @param count How many files the strip holds.
 * @param step Which way the step goes.
 */
export const fileAfter: FileAfter = (at, count, step) => {
  if (step === 'previous') return at === 0 ? at : at - 1;
  return at === count - 1 ? at : at + 1;
};

/**
 * Where the wipe's line stands after a key, in thousandths of the pictures' width, kept on them.
 * @public tsverify proves it through this export.
 * @param at Where the line stands, in the same thousandths.
 * @param key The key pressed.
 */
export const lineAfter: LineAfter = (at, key) => {
  if (key === 'Home') return 0;
  if (key === 'End') return WIDTH;
  const reach = key === 'PageDown' || key === 'PageUp' ? PAGE : STEP;
  if (key === 'ArrowLeft' || key === 'ArrowDown' || key === 'PageDown') return at < reach ? 0 : at - reach;
  return at + reach > WIDTH ? WIDTH : at + reach;
};

/**
 * How a pair is compared after B, or a press on the picture Blink shows: by Blink, on the before when it comes from another mode, on the
 * other picture when it was Blink already.
 * @public tsverify proves it through this export.
 * @param now How the pair is compared now.
 */
export const blinked: Blinked = (now) => ({ mode: 'blink', side: now.mode === 'blink' && now.side === 'before' ? 'after' : 'before' });

/**
 * Which lines of a text are drawn: all of a short one, else its first forty, or a log's last forty.
 * @public tsverify proves it through this export.
 * @param count How many lines the text has.
 * @param end Which end of it is drawn.
 */
export const linesDrawn: LinesDrawn = (count, end) => {
  if (count <= MOST) return { from: 0, to: count };
  return end === 'first' ? { from: 0, to: MOST } : { from: count - MOST, to: count };
};

/**
 * What a pair is drawn as, from where the read of each of its pictures stands.
 * @public tsverify proves it through this export.
 * @param before The read of its before.
 * @param after The read of its after.
 */
export const pairDrawn: PairDrawn = (before, after) => {
  if (before === 'out' || after === 'out') return 'waiting';
  if (before === 'in') return after === 'in' ? 'compared' : 'before';
  return after === 'in' ? 'after' : 'neither';
};

/**
 * The box a pair's two pictures share, each at its own size from the box's top left corner: the wider's width and the taller's height.
 * @public tsverify proves it through this export.
 * @param before The before's own size.
 * @param after The after's own size.
 */
export const pairBox: PairBox = (before, after) => ({
  width: before.width > after.width ? before.width : after.width,
  height: before.height > after.height ? before.height : after.height,
});
