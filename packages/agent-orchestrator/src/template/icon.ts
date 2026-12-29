/**
 * The picture an add-on names as its icon (`spec.icon`), a file at its root — pure: what the file's own bytes say it is (`iconRead`), why
 * one is refused (`iconRefusal`, proved by `contracts/add-on-icon.contract.ts`) in words that name the fix (`iconRefusals`), and what one
 * that is taken is served as (`iconTaken`).
 */
import type { IconBounds, IconForm, IconRead, IconRefusal, IconRefused } from '../../contracts/add-on-icon.contract.ts';
import { headerOf } from '../picture-header/picture-header.ts';
import type { Refusal } from './layout.ts';

/** The most an icon is: 64 KiB, and for a PNG 1024 pixels a side. */
const ICON_BOUNDS: IconBounds = { bytes: 64 * 1024, side: 1024 };

/** The type each form an icon is drawn in is served as. */
const MEDIA_TYPES = { svg: 'image/svg+xml', png: 'image/png' } as const satisfies Record<IconForm, string>;

/** What may stand before an SVG's root, by how each opens and closes: a declaration, a comment, a doctype that declares nothing. */
const PROLOGUE = [
  ['<?', '?>'],
  ['<!--', '-->'],
  ['<!DOCTYPE', '>'],
] as const;

/** The words of a document from its root element on. */
function fromRoot(text: string) {
  let rest = text.replace(/^\u{feff}/u, '').trimStart();
  for (;;) {
    const part = PROLOGUE.find(([open]) => rest.startsWith(open));
    if (part === undefined) return rest;
    const [open, close] = part;
    const end = rest.indexOf(close, open.length);
    if (end === -1) return '';
    rest = rest.slice(end + close.length).trimStart();
  }
}

/** An SVG's root as a browser draws it alone in an `<img>`: `<svg>`, in SVG's namespace. */
const SVG_ROOT = /^<svg\s(?:[^>]*\s)?xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/;

/** What moves an SVG by itself: an animation element, or a style's animation. */
const SVG_MOVES = /<(?:animate(?:Transform|Motion|Color)?|set)[\s/>]|@(?:-webkit-)?keyframes\b|\banimation(?:-name)?\s*:/i;

/** Whether the PNG `bytes` is an animated one, whose `acTL` chunk stands before its first `IDAT`. */
const pngMoves = (bytes: Buffer) => {
  const at = bytes.indexOf('acTL', 0, 'latin1');
  return at !== -1 && at < bytes.indexOf('IDAT', 0, 'latin1');
};

/** The form a file's name says, by its extension. */
const formSaid = (path: string) => {
  const form: IconForm | null = path.endsWith('.svg') ? 'svg' : path.endsWith('.png') ? 'png' : null;
  return form;
};

/**
 * The file an icon names, as its path and its own bytes say it.
 * @param path The path the manifest names, from the add-on's folder.
 * @param bytes The file's bytes, undefined where the add-on holds no such file.
 */
export function iconRead(path: string, bytes: Uint8Array | undefined) {
  const held = Buffer.from(bytes ?? []);
  const { type, width, height } = headerOf(held);
  const root = type === null ? fromRoot(held.toString('utf8')) : '';
  const form: IconForm | null = type === 'image/png' ? 'png' : SVG_ROOT.test(root) ? 'svg' : null;
  return {
    atRoot: !path.includes('/'),
    held: bytes !== undefined,
    said: formSaid(path),
    form,
    bytes: held.length,
    side: width === null || height === null ? null : Math.max(width, height),
    moves: form === 'png' ? pngMoves(held) : SVG_MOVES.test(root),
  } satisfies IconRead;
}

/**
 * Why an icon is refused, or null where it is taken: first where it is, then whether it is there, what it is, its size, whether it moves
 * and its sides.
 * @param icon The file named, as read.
 * @param bounds The most an icon is.
 */
export const iconRefusal: IconRefusal = (icon, bounds) => {
  if (!icon.atRoot) return 'place';
  if (!icon.held) return 'missing';
  if (icon.form === null || icon.form !== icon.said) return 'format';
  if (icon.bytes > bounds.bytes) return 'size';
  if (icon.moves) return 'moves';
  if (icon.form === 'png' && (icon.side === null || icon.side > bounds.side)) return 'sides';
  return null;
};

/** What each reason an icon is refused for says, after its path. */
const REFUSED_WORDS: Readonly<Record<IconRefused, string>> = {
  place: "is not at the add-on's root: put the picture beside nemia.yaml, and name it alone, as icon.svg",
  missing: 'is not in the add-on: put the picture beside nemia.yaml, or name one there is',
  format:
    'is not the SVG or PNG its name says: give an SVG whose first element is <svg xmlns="http://www.w3.org/2000/svg">, as a .svg, or a PNG, as a .png',
  size: `is larger than ${ICON_BOUNDS.bytes / 1024} KiB: give a smaller picture`,
  moves: 'moves by itself: give a still picture, with no animation in it',
  sides: `has a side past ${ICON_BOUNDS.side} pixels, or one that does not read: give a smaller PNG, or an SVG`,
};

/**
 * What the icon of an add-on breaks, at its place in the manifest; none where it names none.
 * @param icon The manifest's `spec.icon`.
 * @param bytesOf The bytes of one of the add-on's files, by its path; undefined for one it does not hold.
 */
export function iconRefusals(icon: { readonly path: string } | undefined, bytesOf: (file: string) => Uint8Array | undefined) {
  if (icon === undefined) return [];
  const refused = iconRefusal(iconRead(icon.path, bytesOf(icon.path)), ICON_BOUNDS);
  if (refused === null) return [];
  return [{ file: 'nemia.yaml', at: ['spec', 'icon'], message: `${icon.path} ${REFUSED_WORDS[refused]}.` }] satisfies Refusal[];
}

/**
 * What an icon is served as, its type and its size in bytes; undefined where it is refused.
 * @param path The path the manifest names, from the add-on's folder.
 * @param bytes The file's bytes, undefined where the add-on holds no such file.
 */
export function iconTaken(path: string, bytes: Uint8Array | undefined) {
  const read = iconRead(path, bytes);
  if (read.form === null || iconRefusal(read, ICON_BOUNDS) !== null) return undefined;
  return { mediaType: MEDIA_TYPES[read.form], size: read.bytes };
}
