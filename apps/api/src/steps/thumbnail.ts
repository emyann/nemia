/**
 * A step's file answered as it was asked (`?as=thumbnail` of `steps.file` and `steps.gateFile`): the file, or a small picture of it for a
 * strip or a row, made with sharp on each request and kept by nobody here (a picture takes about 11 ms, and its thumbnail 2 KB).
 *
 * sharp is loaded at the first thumbnail asked, so a process nobody asks for one never holds its library. The pictures it decodes are held
 * outside the JavaScript heap, so what it takes is bounded here: two at a time for the app (`Thumbnails`), one thread each, none of them
 * kept after, and none past `MOST_PIXELS`.
 */
import { Context, Effect, Layer, Semaphore } from 'effect';
import { typeOf } from 'agent-orchestrator';
import { type CacheControl, servedFile } from '../objects/served-file.ts';
import type { Served } from '../layer.ts';

/** The most a thumbnail is, in pixels: twice the 160 by 100 of the widest plate, for a dense screen. */
const WIDTH = 320;
const HEIGHT = 200;

/** How many thumbnails are made at once for the whole app. */
const AT_ONCE = 2;

/** The most pixels a picture may have to be decoded: 8,192 by 8,192, 256 MB of them. A larger one is served whole. */
const MOST_PIXELS = 8192 * 8192;

/** The types a thumbnail is made of: an SVG is small already, and is drawn by the browser at any size. */
const TYPES: ReadonlySet<string> = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif']);

/** sharp, loaded once and kept from holding what it has decoded. */
const loaded = Effect.promise(async () => {
  const { default: sharp } = await import('sharp');
  sharp.cache(false);
  sharp.concurrency(1);
  return sharp;
});

/** Makes the thumbnails the app is asked for: a WebP of the picture `name`, or null where none can be made of its bytes. */
export class Thumbnails extends Context.Service<
  Thumbnails,
  { readonly make: (name: string, file: Uint8Array) => Effect.Effect<Uint8Array | null> }
>()('api/Thumbnails') {
  static readonly live: Layer.Layer<Thumbnails> = Layer.sync(Thumbnails)(() => {
    const turns = Semaphore.makeUnsafe(AT_ONCE);
    const made = Effect.fnUntraced(function* (file: Uint8Array) {
      const sharp = yield* loaded;
      return yield* Effect.tryPromise(() =>
        sharp(file, { limitInputPixels: MOST_PIXELS })
          .autoOrient()
          .resize({ width: WIDTH, height: HEIGHT, fit: 'cover', position: 'top', withoutEnlargement: true })
          .webp()
          .toBuffer(),
      ).pipe(Effect.orElseSucceed(() => null));
    });
    return { make: (name, file) => (TYPES.has(typeOf(name).type) ? turns.withPermits(1)(made(file)) : Effect.succeed(null)) };
  });
}

/**
 * The file `name` served as the request asked it: its thumbnail where it asked one and one can be made, the file itself otherwise.
 * @param s The request's services.
 * @param name The file's name or path.
 * @param file The file's bytes.
 * @param as What the request asked: a thumbnail, or none for the file.
 * @param cacheControl How long the answer may be kept, whichever it is.
 */
export const servedAs = async (
  s: Pick<Served, 'inRequest'>,
  name: string,
  file: Uint8Array,
  as: 'thumbnail' | undefined,
  cacheControl: CacheControl,
) => {
  const small = as === undefined ? null : await s.inRequest(Effect.flatMap(Thumbnails, ({ make }) => make(name, file)));
  return small === null ? servedFile(name, file, cacheControl) : servedFile(name, small, cacheControl, 'image/webp');
};
