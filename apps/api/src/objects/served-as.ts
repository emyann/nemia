/**
 * A file of a run's answered as it was asked (`?as=` of `steps.file`, `steps.gateFile`, `runs.baseFile` and `runs.changedFile`), and what
 * makes a kept file's preview (`files.content`, files/files.ts): the file, or a smaller picture made of it with sharp on each request and
 * kept by nobody here: a `thumbnail`, for a strip or a row (about 11 ms and 2 KB), or a `preview`, the whole picture for a frame, held to
 * `PreviewMost` bytes so that a pair of them holds up nothing on a slow road.
 *
 * sharp is loaded at the first one asked, so a process nobody asks for one never holds its library. The pictures it decodes are held
 * outside the JavaScript heap, so what it takes is bounded here: two at a time for the app (`SmallPictures`), one thread each, none of them
 * kept after, and none past `MOST_PIXELS`.
 */
import { Context, Effect, Layer, Semaphore } from 'effect';
import type { Sharp, SharpOptions } from 'sharp';
import { typeOf } from 'agent-orchestrator';
import type { PictureFacts, PreviewMost, PreviewOf, PreviewTried } from '../../contracts/picture-preview.contract.ts';
import { type CacheControl, PREVIEW_MADE, servedFile } from './served-file.ts';
import type { Served } from '../layer.ts';
import { pictureBeside, type TypedFile } from './picture-beside.ts';

/** The most a thumbnail is, in pixels: twice the 160 by 100 of the widest plate, for a dense screen. */
const WIDTH = 320;
const HEIGHT = 200;

/** How many pictures are made small at once for the whole app. */
const AT_ONCE = 2;

/** The most pixels a picture may have to be decoded: 8,192 by 8,192, 256 MB of them. A larger one is served whole. */
const MOST_PIXELS = 8192 * 8192;

/** The types a small picture is made of: an SVG is small already, and is drawn by the browser at any size. */
const TYPES: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif']);

/** The most bytes a preview's picture is. */
const MOST: PreviewMost = 49_152;

/** The boxes a preview is fitted in and the quality it is written at, tried in this order: the last fits a picture of pure noise. */
const SIZES = [
  { width: 2560, height: 1440, quality: 80 },
  { width: 1920, height: 1080, quality: 80 },
  { width: 1600, height: 900, quality: 60 },
  { width: 1280, height: 720, quality: 60 },
  { width: 960, height: 540, quality: 50 },
  { width: 640, height: 360, quality: 40 },
] as const;

/**
 * Whether a picture asked as a preview is answered as itself or as a smaller one, by what is known of it.
 * @public tsverify proves it through this export.
 */
export const previewOf: PreviewOf = ({ drawable, bytes, frames }) => (drawable && frames === 1 && bytes > MOST ? 'smaller' : 'itself');

/**
 * Whether the preview just made is served, or a smaller one tried.
 * @param at Its place in the list of sizes, the largest first.
 * @param count How many sizes there are.
 * @param bytes How many bytes it came to.
 * @public tsverify proves it through this export.
 */
export const previewTried: PreviewTried = (at, count, bytes) => (bytes <= MOST || at === count - 1 ? 'serve' : 'smaller');

/** sharp, loaded once and kept from holding what it has decoded. */
const loaded = Effect.promise(async () => {
  const { default: sharp } = await import('sharp');
  sharp.cache(false);
  sharp.concurrency(1);
  return (file: Uint8Array) => sharp(file, { limitInputPixels: MOST_PIXELS } satisfies SharpOptions);
});

/** Whether a small picture is made of a file of this type. */
const drawable = (mediaType: string) => TYPES.has(mediaType);

/** A picture as a preview is made of it: its facts, and its size once it stands as its camera held it. */
type Read = PictureFacts & { readonly picture: Sharp; readonly width: number; readonly height: number };

/** The picture `file`, read; null for a file no small picture is made of, or one that does not read. */
const pictureRead = Effect.fnUntraced(function* ({ mediaType, file }: TypedFile) {
  if (!drawable(mediaType)) return null;
  const picture = (yield* loaded)(file);
  return yield* Effect.tryPromise(() => picture.metadata()).pipe(
    Effect.map(
      ({ autoOrient, pages = 1 }) => ({ drawable: true, bytes: file.length, frames: pages, picture, ...autoOrient }) satisfies Read,
    ),
    Effect.orElseSucceed(() => null),
  );
});

/** A WebP in an SVG of the original's size, by which an `<img>` of the preview reports the size of the file and not its own. */
const drawnAt = ({ width, height }: Read, webp: Buffer) =>
  new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<image width="${width}" height="${height}" preserveAspectRatio="none" href="data:image/webp;base64,${webp.toString('base64')}"/></svg>`,
  );

/**
 * The preview of `own`, or null where it is served as it is. The picture it stands beside, a still one, is made small with it, by the one
 * scale and at the one quality, the first at which both are within the bound: so a pair is compared like for like, whichever of its two is
 * asked.
 */
const previewMade = Effect.fnUntraced(function* (own: TypedFile, other: TypedFile | null) {
  const read = yield* pictureRead(own);
  if (read === null) return null;
  const still = other === null ? null : yield* pictureRead(other);
  const beside = still?.frames === 1 ? still : null;
  if (previewOf({ ...read, bytes: Math.max(read.bytes, beside?.bytes ?? 0) }) === 'itself') return null;
  const box = { width: Math.max(read.width, beside?.width ?? 0), height: Math.max(read.height, beside?.height ?? 0) };
  for (const [at, size] of SIZES.entries()) {
    const scale = Math.min(1, size.width / box.width, size.height / box.height);
    const made = ({ picture, width, height }: Read) =>
      Effect.tryPromise(() =>
        picture
          .clone()
          .autoOrient()
          .resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), fit: 'fill' })
          .webp({ quality: size.quality })
          .toBuffer(),
      );
    const small = yield* made(read);
    if (previewTried(at, SIZES.length, small.length) === 'smaller') continue;
    const smallBeside =
      beside === null
        ? 0
        : yield* made(beside).pipe(
            Effect.map(({ length }) => length),
            Effect.orElseSucceed(() => 0),
          );
    if (previewTried(at, SIZES.length, smallBeside) === 'serve') return drawnAt(read, small);
  }
  return null;
});

/** Makes the small pictures the app is asked for, null where none is made of the file: its thumbnail, a WebP, or its preview, an SVG. */
export class SmallPictures extends Context.Service<
  SmallPictures,
  {
    readonly thumbnail: (file: TypedFile) => Effect.Effect<Uint8Array | null>;
    readonly preview: (file: TypedFile, beside: TypedFile | null) => Effect.Effect<Uint8Array | null>;
  }
>()('api/SmallPictures') {
  static readonly live: Layer.Layer<SmallPictures> = Layer.sync(SmallPictures)(() => {
    const turns = Semaphore.makeUnsafe(AT_ONCE);
    const thumbnailMade = Effect.fnUntraced(function* (file: Uint8Array) {
      const picture = (yield* loaded)(file);
      return yield* Effect.tryPromise(() =>
        picture
          .autoOrient()
          .resize({ width: WIDTH, height: HEIGHT, fit: 'cover', position: 'top', withoutEnlargement: true })
          .webp()
          .toBuffer(),
      ).pipe(Effect.orElseSucceed(() => null));
    });
    return {
      thumbnail: ({ mediaType, file }) => (drawable(mediaType) ? turns.withPermits(1)(thumbnailMade(file)) : Effect.succeed(null)),
      preview: (file, beside) =>
        drawable(file.mediaType)
          ? turns.withPermits(1)(previewMade(file, beside).pipe(Effect.orElseSucceed(() => null)))
          : Effect.succeed(null),
    };
  });
}

/** What a request asks of a file: a small picture of it, none for the file; and the address of the picture a preview stands beside. */
export type PictureAsked = { readonly as?: 'thumbnail' | 'preview'; readonly beside?: string };

/**
 * The file `name` served as the request asked it: the small picture it asked where one can be made, the file itself otherwise. A preview
 * whose picture beside it was not had is asked again each time, since the next may have it.
 * @param s The request's services.
 * @param name The file's name or path.
 * @param file The file's bytes.
 * @param asked What the request asked of it.
 * @param cacheControl How long the answer may be kept, whichever it is.
 */
export const servedAs = async (
  s: Pick<Served, 'inRequest' | 'memo'>,
  name: string,
  file: Uint8Array,
  asked: PictureAsked,
  cacheControl: CacheControl,
) => {
  const { as, beside } = asked;
  if (as === undefined) return servedFile(name, file, cacheControl);
  const { type: mediaType } = typeOf(name);
  if (as === 'thumbnail') {
    const small = await s.inRequest(Effect.flatMap(SmallPictures, ({ thumbnail }) => thumbnail({ mediaType, file })));
    return small === null ? servedFile(name, file, cacheControl) : servedFile(name, small, cacheControl, { type: 'image/webp' });
  }
  const other = beside === undefined ? null : await pictureBeside(s, beside);
  const kept = beside !== undefined && other === null ? 'private, no-cache' : cacheControl;
  const small = await s.inRequest(Effect.flatMap(SmallPictures, ({ preview }) => preview({ mediaType, file }, other)));
  return small === null ? servedFile(name, file, kept) : servedFile(name, small, kept, PREVIEW_MADE);
};
