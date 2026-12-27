/**
 * A file the api serves off a run as its bytes: one a step wrote (`steps.file`), or one of the run's repository, as it was at the run's
 * base (`runs.baseFile`) or as a step's gate compared it (`steps.gateFile`).
 */
import { Schema } from 'effect';
import { HttpApiSchema } from 'effect/http-api';

/** The headers that serve an agent's or a repository's file on the board's origin: its type, how long it is kept, never run. */
export const SERVED_FILE_HEADERS = {
  /** Its type by its name's extension: HTML and other markup a browser would run are served as text. */
  'content-type': Schema.String,
  /**
   * `no-store` for a file read afresh on each request: a step that runs again writes its files again, and a run's base moves as it is
   * merged in. Kept by the browser for a day for one read at a commit its address names (`steps.gateFile`), which never changes.
   */
  'cache-control': Schema.Literals(['no-store', 'private, max-age=86400, immutable']),
  'x-content-type-options': Schema.Literal('nosniff'),
  /** An SVG or an HTML file opened in a tab runs no script of its own. */
  'content-security-policy': Schema.String,
};

/** A file's bytes as they are kept, under the headers that serve an agent's or a repository's file on the board's origin. */
export const ServedFile = HttpApiSchema.WithHeaders(Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()), SERVED_FILE_HEADERS);
