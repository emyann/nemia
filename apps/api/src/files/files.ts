/**
 * A factory's files (`objects`' `FilesGroup`): one uploaded for a start in its namespace to hand its run's steps, as the model APIs'
 * Files API takes one — a form of one part, `file` (`multipart/form-data`), read as the stream of its parts and written to the store as
 * its bytes come (the package's uploads, `begin`), hashed as they come and never held whole in memory, then kept (`keep`) and answered
 * as the file object, its digest sha256 of its bytes. A
 * start names it by its id (runs/start.ts, `withInputs`). The form's limits are its endpoint's (`FILE_LIMIT`, one part): a file past the
 * cap is `RequestEntityTooLarge`, a 413 naming it; a form with no file part, a second part or a file with no name, `Invalid`;
 * one that does not parse,
 * `BadRequest`. What was written of a file refused is let go of (`drop`).
 *
 * And the one-use link by which a client with no token sends one (`linked`): made here for a caller who may upload, claimed by the caller
 * gate (caller/caller.ts) as the upload it is sent with arrives, which is then answered as any other, as whoever asked for the link.
 */
import path from 'node:path';
import { ByteSize, Cause, Effect, Exit, Stream } from 'effect';
import { type HttpServerRequest, HttpServerResponse, Multipart } from 'effect/http';
import { type UploadBegun, type UploadHeld, UPLOAD_LINK, uploadBytes, Uploads } from 'agent-orchestrator';
import {
  Api,
  BadRequest,
  FILE_LIMIT,
  type FileObject,
  Invalid,
  NotFound,
  PICTURE_TYPES,
  type PictureMediaType,
  RequestEntityTooLarge,
} from 'objects';
import { reachedAt } from '../address/address.ts';
import { ServedNow } from '../objects/refused.ts';
import { SmallPictures } from '../objects/served-as.ts';
import { PREVIEW_MADE, servedHeaders } from '../objects/served-file.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answeredWriteIn } from '../objects/refused.ts';

/** The route, as a refusal names it. */
const ROUTE = 'POST /api/namespaces/<namespace>/files';

/** How a form is sent, as a refusal says it. */
const SEND = `Send one file as the form's part \`file\`, as \`curl -F file=@<path>\` sends it, or start with \`nemia start <brief> --input <file>\`, which uploads each.`;

/** A form whose parts are not one file, `file`, with a name: what it is refused as, in words that say what to send. */
class NotOneFile extends Error {}

/** A file whose bytes pass `FILE_LIMIT`, which the form's own limit leaves room past for the part's headers. */
class PastCap extends Error {}

/** What a form's failure is answered as: a file past the cap a 413, a form of other parts a 422, one that does not parse a 400. */
const refusalOf = (failure: unknown) => {
  if (failure instanceof NotOneFile)
    return new Invalid({
      message: `${ROUTE} ${failure.message} ${SEND}`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.file' }] },
    });
  const reason = Multipart.isMultipartError(failure) ? failure.reason._tag : undefined;
  if (failure instanceof PastCap || reason === 'FileTooLarge' || reason === 'BodyTooLarge')
    return new RequestEntityTooLarge({
      message: `${ROUTE} keeps a file of ${ByteSize.format(FILE_LIMIT)} (${Number(FILE_LIMIT)} bytes) at most, and this one is larger. Hand the run a smaller file; nothing was kept.`,
    });
  if (reason === 'TooManyParts')
    return new Invalid({
      message: `${ROUTE} takes a form of one part, the file, and was sent more. ${SEND}`,
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'payload.file' }] },
    });
  return new BadRequest({ message: `${ROUTE} was sent a body that does not read as a multipart/form-data form. ${SEND}` });
};

/** What a client that knows no type for a file says of it, `curl` and `nemia` among them, and what a file of no known type is kept as. */
const UNTYPED = 'application/octet-stream';

/** The media type of a file sent as `UNTYPED`, or with none, by its name's extension. */
const MEDIA_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.json': 'application/json',
};

/** The media type the file `name` is kept as: the one its part said, `said`, else its extension's, so every client's upload agrees. */
const mediaTypeOf = (name: string, said: string) =>
  said !== '' && said !== UNTYPED ? said : (MEDIA_TYPES[path.extname(name).toLowerCase()] ?? UNTYPED);

/** What a form's file part is kept as: its name and media type. */
type Sent = { readonly name: string; readonly mediaType: string };

/**
 * The form `parts`' one file written to the file `begun` as its bytes come, its part closed once the form ends however it ends: what it
 * was sent as and how many bytes were written. Fails with the form's own error, `PastCap` for bytes past `FILE_LIMIT`, or `NotOneFile`
 * for a part that is no file named `file`, a second one, or a file with no name.
 */
const written = (parts: Stream.Stream<Multipart.Part, Multipart.MultipartError>, begun: UploadBegun) =>
  Effect.gen(function* () {
    let sent: Sent | undefined;
    let size = 0;
    yield* Stream.runForEach(parts, (each) => {
      if (each.key !== 'file')
        return Effect.fail(new NotOneFile(`takes the file as the form's part \`file\`, and was sent the part \`${each.key}\`.`));
      if (!Multipart.isFile(each)) return Effect.fail(new NotOneFile('was sent the part `file` as a field, not a file.'));
      if (sent !== undefined) return Effect.fail(new NotOneFile('takes one file a request, and was sent two.'));
      const name = path.basename(each.name.replaceAll('\\', '/'));
      if (name === '' || name === '.' || name === '..')
        return Effect.fail(new NotOneFile("names each file by its own name, and this part's file has none."));
      sent = { name, mediaType: mediaTypeOf(name, each.contentType) };
      return Stream.runForEach(each.content, (chunk) => {
        size += chunk.length;
        if (size > Number(FILE_LIMIT)) return Effect.fail(new PastCap());
        return Effect.sync(() => begun.write(chunk));
      });
    });
    if (sent === undefined) return yield* Effect.fail(new NotOneFile('was sent a form with no file in it.'));
    return { ...sent, size };
  }).pipe(Effect.ensuring(Effect.sync(() => begun.close())));

/**
 * The file the form `parts` sends, kept in `namespace`'s files and answered as its file object; refused as `refusalOf` says, what was
 * written of it let go of.
 * @param namespace The namespace it is uploaded to, a factory's or `default`.
 * @param parts The form's parts, as they are read.
 */
const uploaded = (namespace: string, parts: Stream.Stream<Multipart.Part, Multipart.MultipartError>) =>
  Effect.gen(function* () {
    const now = Date.now();
    const begun = yield* answeredWriteIn(namespace, (s) =>
      s.inRequest(Effect.flatMap(Uploads, (door) => door.uploads.begin(namespace, now))),
    );
    if (begun === undefined)
      return yield* Effect.fail(
        new Invalid({
          message: `${ROUTE} keeps files for a factory, and \`${namespace}\` names none: upload it to a namespace nemia get factories lists, or to default.`,
          details: { causes: [{ reason: 'FieldValueNotFound', field: 'params.namespace' }] },
        }),
      );
    const { id } = begun;
    const exit = yield* Effect.exit(written(parts, begun));
    if (Exit.isFailure(exit)) {
      yield* answeredWriteIn(namespace, (s) => s.inRequest(Effect.flatMap(Uploads, (door) => door.uploads.drop(namespace, id))));
      const failure = exit.cause.reasons.find((r) => r._tag === 'Fail');
      if (failure === undefined) return yield* Effect.die(Cause.squash(exit.cause));
      return yield* Effect.fail(refusalOf(failure.error));
    }
    const file: FileObject = { id, ...exit.value, digest: begun.digest(), createdAt: new Date(now).toISOString() };
    return yield* answeredWriteIn(namespace, (s) => s.inRequest(Effect.flatMap(Uploads, (door) => door.uploads.keep(namespace, file))));
  });

/**
 * A one-use link that uploads one file to `namespace` as the request's caller (`UPLOAD_LINK`), its url under `base` where one is given,
 * else the address the request itself reached the api by (`reachedAt`), which its caller can reach again. Refused as an upload is where the
 * namespace names no factory.
 * @param namespace The namespace the file is to be sent to.
 * @param base The address the caller says it reaches the api at, or undefined where it says none.
 * @param request The request, whose url and forwarded headers are read.
 */
const linked = (namespace: string, base: string | undefined, request: HttpServerRequest.HttpServerRequest) =>
  answeredWriteIn(namespace, (s) =>
    s.inRequest(
      UPLOAD_LINK.handler({
        namespace,
        base: base ?? reachedAt(request.headers['x-forwarded-proto'], request.headers['x-forwarded-host'], request.originalUrl),
        by: s.caller,
      }),
    ),
  );

/**
 * The kept file `id` of `namespace`, and the path of its bytes: `NotFound` where it was never kept there, or let go of.
 * @param namespace The namespace it was kept in.
 * @param id Its id.
 */
const keptAt = (namespace: string, id: string) =>
  Effect.gen(function* () {
    const served = yield* ServedNow;
    const at = yield* Effect.promise(() => served.inRequest(Effect.flatMap(Uploads, (door) => door.uploads.read(namespace, id))));
    if (at === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `No file ${id} is kept in the namespace ${namespace}: it was never uploaded there, or was let go of a day after its last write with no inbox card naming it. Upload it again: POST /api/namespaces/${namespace}/files, or by a link the tool upload_link answers.`,
          details: { causes: [{ reason: 'FieldValueNotFound', field: 'params.id' }] },
        }),
      );
    return at;
  });

/** Whether `mediaType` is a picture the board draws inline. */
const isPicture = (mediaType: string): mediaType is PictureMediaType => (PICTURE_TYPES as readonly string[]).includes(mediaType);

/**
 * The preview of the kept picture `held`, as a run's is made (`SmallPictures`), or null where it is served as it is. It is kept for a
 * day as the file is: the bytes of an id never change.
 */
const previewAt = Effect.fnUntraced(function* (held: UploadHeld) {
  const served = yield* ServedNow;
  const bytes = Buffer.concat(yield* Stream.runCollect(Stream.fromAsyncIterable(uploadBytes(held), (cause) => cause)).pipe(Effect.orDie));
  const made = yield* Effect.promise(() =>
    served.inRequest(Effect.flatMap(SmallPictures, ({ preview }) => preview({ mediaType: held.file.mediaType, file: bytes }, null))),
  );
  if (made === null) return null;
  const headers = servedHeaders(held.file.name, 'private, max-age=86400, immutable', PREVIEW_MADE);
  return HttpServerResponse.uint8Array(made, { contentType: PREVIEW_MADE.type, headers });
});

/**
 * The bytes of the kept file `id` of `namespace`, streamed from disk: a picture as its own type, inline, any other as
 * `application/octet-stream`, an attachment; never sniffed, never run. A picture asked as a preview is answered as one where it can be
 * made.
 * @param namespace The namespace it was kept in.
 * @param id Its id.
 * @param as What was asked of a picture, none for the file itself.
 */
const contentOf = (namespace: string, id: string, as: 'preview' | undefined) =>
  Effect.gen(function* () {
    const held = yield* keptAt(namespace, id);
    const { file } = held;
    const picture = isPicture(file.mediaType);
    const preview = picture && as === 'preview' ? yield* previewAt(held) : null;
    if (preview !== null) return preview;
    const body = Stream.fromAsyncIterable(uploadBytes(held), (cause) => cause);
    return HttpServerResponse.stream(body, {
      contentType: picture ? file.mediaType : UNTYPED,
      headers: {
        'content-length': String(file.size),
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
        'content-security-policy': 'sandbox',
        'content-disposition': `${picture ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      },
    });
  });

/** The files group's handlers: a file uploaded, a link made to upload one, and a kept one's bytes streamed, or its preview. */
export const filesHandlers = readsBounded(Api, 'files', (handlers) =>
  handlers
    .handle('upload', ({ params: { namespace }, payload }) => uploaded(namespace, payload))
    .handle('link', ({ params: { namespace }, payload, request }) => linked(namespace, payload.base, request))
    .handle('content', ({ params: { namespace, id }, query }) => contentOf(namespace, id, query.as)),
);
