/**
 * A file the api serves off a run as its bytes: one a step wrote (`steps.file`), or one of the run's repository, as it was at the run's
 * base (`runs.baseFile`) or as a step's gate compared it (`steps.gateFile`).
 */
import { Schema } from 'effect';
import { HttpApiSchema } from 'effect/http-api';

/** The headers that serve an agent's or a repository's file on the board's origin: its type, never cached, never sniffed, never run. */
export const SERVED_FILE_HEADERS = {
  /** Its type by its name's extension: HTML and other markup a browser would run are served as text. */
  'content-type': Schema.String,
  /** Read on each request and never kept: a step that runs again writes its files again, and a run's base moves as it is merged in. */
  'cache-control': Schema.Literal('no-store'),
  'x-content-type-options': Schema.Literal('nosniff'),
  /** An SVG or an HTML file opened in a tab runs no script of its own. */
  'content-security-policy': Schema.String,
};

/** A file's bytes as they are kept, under the headers that serve an agent's or a repository's file on the board's origin. */
export const ServedFile = HttpApiSchema.WithHeaders(Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()), SERVED_FILE_HEADERS);
