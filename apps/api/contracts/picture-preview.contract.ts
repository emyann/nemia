/**
 * What a picture asked as a preview (`?as=preview` of `steps.file`, `steps.gateFile`, `runs.baseFile`, `runs.changedFile` and
 * `files.content`) is answered as: itself, or a smaller one made of it, and when the making stops. A preview is what a page draws, so it is
 * held to a size a slow road carries in under a second (`PreviewMost`): two of them, a pair, leave room for a small read asked behind them
 * on the same connection. The smaller ones are tried largest first; how large each is, in pixels and quality, is the code's list and none
 * of this contract's. That the smallest of them is within the bound is a fact of the encoder, which no law reads: a test holds it on a
 * picture of noise.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The most bytes a preview is answered in: 48 KiB, 0.8 s of a road of 500 kbit/s. */
export type PreviewMost = 49_152;

/** The same, as the laws read it. */
const MOST: PreviewMost = 49_152;

/** What is known of a picture before a smaller one is made of it. */
export type PictureFacts = {
  /** Whether its type is one a smaller picture is made of: a text or an SVG is not. */
  readonly drawable: boolean;
  /** The file's bytes, or the larger file's of the two for a picture shown beside another, since the two are made small together. */
  readonly bytes: number;
  /** How many frames it has: more than one for a picture that moves, 0 for one that does not read. */
  readonly frames: number;
};

/** Whether `n` is a count: a whole number, never below zero, well within what a double counts. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1_000_000_000;

const previewOfSpec = spec<(picture: PictureFacts) => 'itself' | 'smaller'>({
  requires: ({ input: [picture] }) => whole(picture.bytes) && whole(picture.frames),
  ensures: {
    aLargeStillIsMadeSmaller: {
      description: 'A still picture past the bound is answered as a smaller one',
      condition: ({ input: [{ drawable, bytes, frames }], output }) => !(drawable && frames === 1 && bytes > MOST) || output === 'smaller',
    },
    aSmallOneIsItself: {
      description: 'A file within the bound is answered as it is, every pixel its own',
      condition: ({ input: [{ bytes }], output }) => bytes > MOST || output === 'itself',
    },
    oneThatMovesIsItself: {
      description: 'A picture that moves is answered as it is, never as a still of it',
      condition: ({ input: [{ frames }], output }) => frames <= 1 || output === 'itself',
    },
    whatIsNoPictureIsItself: {
      description: 'What no smaller picture can be made of, by its type or because it does not read, is answered as it is',
      condition: ({ input: [{ drawable, frames }], output }) => (drawable && frames > 0) || output === 'itself',
    },
  },
});

/** `previewOf`'s type, which src/objects/served-as.ts takes. */
export type PreviewOf = Implementation<typeof previewOfSpec>;

const previewTriedSpec = spec<(at: number, count: number, bytes: number) => 'serve' | 'smaller'>({
  /** The one just made is one of the list's, by its place in it, the largest first. */
  requires: ({ input: [at, count, bytes] }) => whole(at) && whole(count) && at < count && whole(bytes),
  ensures: {
    servedWithinTheBound: {
      description: 'The first one within the bound is served, so a preview is no smaller than the road asks',
      condition: ({ input: [, , bytes], output }) => bytes > MOST || output === 'serve',
    },
    anotherPastIt: {
      description: 'One past the bound is never served while a smaller one is left to try',
      condition: ({ input: [at, count, bytes], output }) => bytes <= MOST || at === count - 1 || output === 'smaller',
    },
    theLastIsServed: {
      description: 'The last one is served whatever its size, so the making ends and a preview is always answered',
      condition: ({ input: [at, count], output }) => at !== count - 1 || output === 'serve',
    },
  },
});

/** `previewTried`'s type, which src/objects/served-as.ts takes. */
export type PreviewTried = Implementation<typeof previewTriedSpec>;
