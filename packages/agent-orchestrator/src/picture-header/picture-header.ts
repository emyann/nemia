/**
 * What a picture's first bytes say it is — pure: its format and sides, read off its own header (`headerOf`): PNG's IHDR, GIF's screen
 * descriptor, WebP's VP8, VP8L and VP8X chunks, JPEG's SOFn marker. A header that does not read reads as no format or no sides, never a
 * throw.
 */
import type { PictureType } from '../../contracts/pictures-shown.contract.ts';

/** A header's format and sides, or what of them did not read. */
type HeaderRead = { readonly type: PictureType | null; readonly width: number | null; readonly height: number | null };

/** A header read: its format and its sides. */
const read = (type: HeaderRead['type'], width: number | null, height: number | null) => {
  const out: HeaderRead = { type, width, height };
  return out;
};

/** No format a model takes, and no sides. */
const NONE: HeaderRead = { type: null, width: null, height: null };

/** Whether `b` begins with `sig` at `at`. */
const has = (b: Buffer, sig: readonly number[], at = 0) => b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);

/** A PNG's sides, off its IHDR, the first chunk. */
const png = (b: Buffer) =>
  b.length >= 24 && b.toString('latin1', 12, 16) === 'IHDR'
    ? read('image/png', b.readUInt32BE(16), b.readUInt32BE(20))
    : read('image/png', null, null);

/** A GIF's sides, off its logical screen descriptor. */
const gif = (b: Buffer) => (b.length >= 10 ? read('image/gif', b.readUInt16LE(6), b.readUInt16LE(8)) : read('image/gif', null, null));

/** A WebP's sides, off its first chunk: VP8 (lossy), VP8L (lossless) or VP8X (extended). */
const webp = (b: Buffer) => {
  const chunk = b.toString('latin1', 12, 16);
  if (chunk === 'VP8 ' && b.length >= 30) return read('image/webp', b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
  if (chunk === 'VP8L' && b.length >= 25) {
    const bits = b.readUInt32LE(21);
    return read('image/webp', (bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
  }
  if (chunk === 'VP8X' && b.length >= 30) return read('image/webp', b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  return read('image/webp', null, null);
};

/** The JPEG markers that start a frame and say its sides: SOF0 to SOF15, but DHT (C4), JPG (C8) and DAC (CC). */
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** A JPEG's sides, off its first SOFn marker, walking the segments before it. */
const jpeg = (b: Buffer) => {
  let at = 2;
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return read('image/jpeg', null, null);
    const marker = b[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (SOF.has(marker)) return read('image/jpeg', b.readUInt16BE(at + 7), b.readUInt16BE(at + 5));
    at += 2 + b.readUInt16BE(at + 2);
  }
  return read('image/jpeg', null, null);
};

/**
 * What a file's first bytes say it is: its format among those a model takes, and its sides; none for any other (an SVG, a BMP, an AVIF).
 * @param head The file's first bytes.
 */
export function headerOf(head: Buffer) {
  try {
    if (has(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return png(head);
    if (head.toString('latin1', 0, 6) === 'GIF87a' || head.toString('latin1', 0, 6) === 'GIF89a') return gif(head);
    if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return webp(head);
    if (has(head, [0xff, 0xd8, 0xff])) return jpeg(head);
  } catch {
    return NONE;
  }
  return NONE;
}
