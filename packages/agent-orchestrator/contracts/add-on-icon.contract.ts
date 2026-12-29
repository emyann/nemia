/**
 * Whether the picture an add-on names as its icon is taken, and why it is refused where it is not (`iconRefusal`,
 * src/template/icon.ts): asked by the check of an add-on's folder (`checkAddOn`), so a lint, an attach and the Library judge by it alike.
 *
 * An icon is data a browser draws at one small size: a still SVG or PNG at the add-on's root, whose bytes are what its name says, within
 * the bounds. What it is was read by the store off the file's own bytes and is handed in; the bounds are the package's (`ICON_BOUNDS`),
 * handed in too.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A form an icon is drawn in, closed. */
export type IconForm = 'svg' | 'png';

/**
 * The file an icon names: whether it is a file at the add-on's root (`atRoot`), whether the add-on holds it (`held`), the form its name's
 * extension says (`said`) and the one its bytes are (`form`), each null for any other; its size in bytes; the longer of its two sides
 * in pixels, null where it has none to read, as an SVG, which is drawn at any size; and whether it moves by itself (`moves`).
 */
export type IconRead = {
  readonly atRoot: boolean;
  readonly held: boolean;
  readonly said: IconForm | null;
  readonly form: IconForm | null;
  readonly bytes: number;
  readonly side: number | null;
  readonly moves: boolean;
};

/** The most bytes an icon is, and the longest side a PNG has, in pixels. */
export type IconBounds = { readonly bytes: number; readonly side: number };

/**
 * Why an icon is refused, closed: `place`, not at the add-on's root; `missing`, no file of the add-on; `format`, no SVG or PNG, or not the
 * one its name says; `size`, more bytes than an icon is; `moves`, it moves by itself; `sides`, a PNG with a side past the bound or not
 * read.
 */
export type IconRefused = 'place' | 'missing' | 'format' | 'size' | 'moves' | 'sides';

/** Whether `icon` is a file an icon may be, whatever its size: at the root, there, and what its name says. */
const drawn = (icon: IconRead) => icon.atRoot && icon.held && icon.form !== null && icon.form === icon.said;

/** Whether the sides of `icon` are within `bounds`: an SVG's always, a PNG's where they were read and are not past it. */
const sidesFit = (icon: IconRead, bounds: IconBounds) => icon.form === 'svg' || (icon.side !== null && icon.side <= bounds.side);

const iconRefusalSpec = spec<(icon: IconRead, bounds: IconBounds) => IconRefused | null>({
  requires: ({ input: [icon, bounds] }) =>
    Number.isSafeInteger(icon.bytes) &&
    icon.bytes >= 0 &&
    (icon.side === null || Number.isSafeInteger(icon.side)) &&
    Number.isSafeInteger(bounds.bytes) &&
    Number.isSafeInteger(bounds.side),
  ensures: {
    takenWithinTheBounds: {
      description: 'An icon is taken exactly where it is a still SVG or PNG at the root, is what its name says, and is within the bounds',
      condition: ({ input: [icon, bounds], output }) =>
        (output === null) === (drawn(icon) && !icon.moves && icon.bytes <= bounds.bytes && sidesFit(icon, bounds)),
    },
    elsewhereIsPlace: {
      description: 'A path outside the root is refused for its place, whatever the file, so an icon never takes a file of a block',
      condition: ({ input: [icon], output }) => (output === 'place') === !icon.atRoot,
    },
    absentIsMissing: {
      description: 'A file at the root that the add-on does not hold is said to be missing, and nothing else is said of it',
      condition: ({ input: [icon], output }) => (output === 'missing') === (icon.atRoot && !icon.held),
    },
    otherwiseNamedIsFormat: {
      description: 'A file whose bytes are not the form its name says is refused for its format, however small',
      condition: ({ input: [icon], output }) => (output === 'format') === (icon.atRoot && icon.held && !drawn(icon)),
    },
    heavyIsSize: {
      description: 'A picture of a form that is taken is refused for its size exactly past the most bytes, its sides not looked at',
      condition: ({ input: [icon, bounds], output }) => (output === 'size') === (drawn(icon) && icon.bytes > bounds.bytes),
    },
    movingIsMoves: {
      description: 'A picture within the most bytes that moves by itself is refused for that, since nothing on a page moves by itself',
      condition: ({ input: [icon, bounds], output }) => (output === 'moves') === (drawn(icon) && icon.bytes <= bounds.bytes && icon.moves),
    },
  },
});

/** `iconRefusal`'s type, which `src/template/icon.ts` takes. */
export type IconRefusal = Implementation<typeof iconRefusalSpec>;
