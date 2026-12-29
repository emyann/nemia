/**
 * How the api serves a file of a run's, or an add-on's picture, as its bytes, whichever read it is of: under the headers of the `Api`'s
 * `ServedFile`.
 */
import { HttpApiSchema } from 'effect/http-api';
import { typeOf } from 'agent-orchestrator';
import type { ServedFile } from 'objects';

/** How long a file served may be kept, as the `Api` says it. */
export type CacheControl = (typeof ServedFile.Type)['headers']['cache-control'];

/**
 * What a small picture is served under in place of its file's own: its type, and where a picture inside it is read from, `data:` for a
 * preview, which holds its own. What a run wrote is never given it.
 */
type MadePicture = { readonly type?: string; readonly images?: 'data:' };

/** What a preview is served under: the SVG that holds its picture, which alone may draw `data:`. */
export const PREVIEW_MADE = { type: 'image/svg+xml', images: 'data:' } as const satisfies MadePicture;

/**
 * The headers the file `name` is served under, whichever read it is of.
 * @param name The file's name or path, whose extension gives its type.
 * @param cacheControl How long it may be kept.
 * @param made What a small picture made of the file is served under, none for the file itself.
 */
export const servedHeaders = (name: string, cacheControl: CacheControl, made: MadePicture = {}) => ({
  'content-type': made.type ?? typeOf(name).type,
  'cache-control': cacheControl,
  'x-content-type-options': 'nosniff' as const,
  'content-security-policy': `default-src 'none'; img-src ${made.images ?? "'self'"}; style-src 'unsafe-inline'; sandbox`,
});

/**
 * The file `name`, as the `Api`'s `ServedFile` serves it: never sniffed, and — an agent's text on the board's origin — never run.
 * @param name The file's name or path, whose extension gives its type.
 * @param file The file's bytes.
 * @param cacheControl How long it may be kept.
 * @param made What `file` is served under where it is a small picture made of the one named.
 */
export const servedFile = (name: string, file: Uint8Array, cacheControl: CacheControl, made?: MadePicture) =>
  HttpApiSchema.withHeaders({ body: new Uint8Array(file), headers: servedHeaders(name, cacheControl, made) });
