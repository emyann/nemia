/** How the api serves a file of a run's as its bytes, whichever read it is of: under the headers of the `Api`'s `ServedFile`. */
import { HttpApiSchema } from 'effect/http-api';
import { typeOf } from 'agent-orchestrator';

/**
 * The headers the file `name` is served under, whichever read it is of.
 * @param name The file's name or path, whose extension gives its type.
 */
export const servedHeaders = (name: string) => ({
  'content-type': typeOf(name).type,
  'cache-control': 'no-store' as const,
  'x-content-type-options': 'nosniff' as const,
  'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
});

/**
 * The file `name`, as the `Api`'s `ServedFile` serves it: never cached, never sniffed, and — an agent's text on the board's origin —
 * never run.
 * @param name The file's name or path, whose extension gives its type.
 * @param file The file's bytes.
 */
export const servedFile = (name: string, file: Uint8Array) =>
  HttpApiSchema.withHeaders({
    body: new Uint8Array(file),
    headers: servedHeaders(name),
  });
