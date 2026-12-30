/**
 * A file the api serves as its bytes: one a step of a run wrote (`steps.file`), one of the run's repository, as it was at the run's base
 * (`runs.baseFile`), as a step's gate compared it (`steps.gateFile`) or as a branch changed it (`runs.changedFile`), or an add-on's picture
 * (`addOns.icon`).
 */
import { Schema } from 'effect';
import { HttpApiSchema } from 'effect/http-api';

/** The headers that serve an agent's or a repository's file on the board's origin: its type, how long it is kept, never run. */
export const SERVED_FILE_HEADERS = {
  /** Its type by its name's extension: HTML and other markup a browser would run are served as text. */
  'content-type': Schema.String,
  /**
   * `private, no-cache` for a run's file and an add-on's picture, kept by the browser and asked again each time, a 304 where it is the
   * same: a step that runs again writes its files again, and a run's base moves as it is merged in. Kept for a day, and not asked again,
   * for one read at a commit its address names (`steps.gateFile`, `runs.changedFile`), which never changes. `no-store` for a file of a
   * factory's repository (`volumes.content`), never kept.
   */
  'cache-control': Schema.Literals(['no-store', 'private, no-cache', 'private, max-age=86400, immutable']),
  'x-content-type-options': Schema.Literal('nosniff'),
  /** An SVG or an HTML file opened in a tab runs no script of its own. */
  'content-security-policy': Schema.String,
};

/** A file's bytes as they are kept, under the headers that serve an agent's or a repository's file on the board's origin. */
export const ServedFile = HttpApiSchema.WithHeaders(Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()), SERVED_FILE_HEADERS);

/** How a run's file is asked for: as it is where neither is given, or as a small picture of it. */
export const servedAs = {
  as: Schema.optionalKey(
    Schema.Literals(['thumbnail', 'preview']).annotate({
      description:
        'What to answer of a picture: thumbnail, a WebP of at most 320 by 200 pixels cut from its top; preview, the whole picture as a WebP of at most 48 KiB, in an SVG of the original width and height; the file itself where not given, and where no such picture is made of it (a text, an SVG, a picture that does not read; for a preview, one that moves or is within 48 KiB already).',
    }),
  ),
  beside: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The address of the picture a preview is shown beside, the before of an after or the after of a before, as the api gave it: the two are made at one scale and quality, so they differ only where the originals do. Read with as=preview alone; one that is not there is left out.',
    }),
  ),
};
