/** How the api serves a file of a run's as its bytes, whichever read it is of: under the headers of the `Api`'s `ServedFile`. */
import { HttpApiSchema } from 'effect/http-api';
import { typeOf } from 'agent-orchestrator';
import type { ServedFile } from 'objects';

/** How long a file served may be kept, as the `Api` says it. */
export type CacheControl = (typeof ServedFile.Type)['headers']['cache-control'];

/**
 * The headers the file `name` is served under, whichever read it is of.
 * @param name The file's name or path, whose extension gives its type.
 * @param cacheControl How long it may be kept: read again on each request where not given.
 * @param type The type of the bytes where it is not the one of its name, as a thumbnail's is not.
 */
export const servedHeaders = (name: string, cacheControl: CacheControl = 'no-store', type = typeOf(name).type) => ({
  'content-type': type,
  'cache-control': cacheControl,
  'x-content-type-options': 'nosniff' as const,
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
});

/**
 * The file `name`, as the `Api`'s `ServedFile` serves it: never sniffed, and — an agent's text on the board's origin — never run.
 * @param name The file's name or path, whose extension gives its type.
 * @param file The file's bytes.
 * @param cacheControl How long it may be kept: read again on each request where not given.
 * @param type The type of `file` where it is not the one of its name, as a thumbnail's is not.
 */
export const servedFile = (name: string, file: Uint8Array, cacheControl?: CacheControl, type?: string) =>
  HttpApiSchema.withHeaders({ body: new Uint8Array(file), headers: servedHeaders(name, cacheControl, type) });
