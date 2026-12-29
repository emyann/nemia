/**
 * The files group of the `Api` (`FilesGroup`): a file uploaded to a factory for a start to hand its run's steps, as a form of one part,
 * `file` (`multipart/form-data`), read as a stream and written to disk as it is read, never held whole in memory; and the one-use link
 * (`UploadLink`) by which a client that holds no token sends one, asked for by a caller who may upload. Served by the api's files handlers
 * (`apps/api/src/files/files.ts`).
 */
import { ByteSize, Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { BadRequest, Conflict, Forbidden, InternalError, Invalid, NotFound, RequestEntityTooLarge } from './api-errors.ts';
import { FILE_LIMIT, FileObject, PICTURE_TYPES } from './file.ts';

/**
 * What a form takes beside the file's bytes: its boundaries and the part's own headers, which the parser counts in the part's size, never a
 * second file. The handler holds the file's bytes to `FILE_LIMIT` itself.
 */
const FORM_FRAME = ByteSize.kibibytes(64);

/**
 * A file's upload: a form of one part, `file`, of `FILE_LIMIT` at most, its frame beside it; read as the stream of its parts, the handler
 * writing the file's bytes to disk as they come. A part with a file name is a file whatever its media type: no type is read as a field
 * (`fieldMimeTypes`, which effect sets to `application/json` unless told), so a `.json` file uploads as any other.
 */
const FileForm = Schema.Unknown.pipe(
  HttpApiSchema.asMultipartStream({
    maxParts: 1,
    fieldMimeTypes: [],
    maxFileSize: ByteSize.bytes(Number(FILE_LIMIT) + Number(FORM_FRAME)),
    maxTotalSize: ByteSize.bytes(Number(FILE_LIMIT) + Number(FORM_FRAME)),
  }),
);

/** The namespace a file is uploaded to, a factory's, where a start in it names the file by its id. */
const namespaceParams = {
  namespace: Schema.String.annotate({ description: 'The namespace, a factory (default for none), whose starts may name the file.' }),
};

/** One file of a namespace, by its id. */
const fileParams = {
  ...namespaceParams,
  id: Schema.String.annotate({ description: "The file's id, file_…." }),
};

/** What a link to upload one file is asked with: the address it is sent to, where the one the request came by is not the caller's. */
export const UploadLinkRequest = Schema.Struct({
  base: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The http or https address you reach this api at, https://nemia.example.org, which the link is made under. Left out, the address this request came by; give it where a proxy in front hides its public name and the link answered is one you cannot reach.',
    }),
  ),
}).annotate({ identifier: 'UploadLinkRequest', description: 'What an upload link is asked with.' });
export type UploadLinkRequest = typeof UploadLinkRequest.Type;

/** A link that uploads one file, answered once: where it is sent, when it lapses, and the command line that sends it. */
export const UploadLink = Schema.Struct({
  url: Schema.String.annotate({
    description: 'Where the file is sent, once, by POST as a form of one part, file, with no token: the address carries its own secret.',
  }),
  expiresAt: Schema.String.annotate({ description: 'When the link lapses, as an ISO 8601 time.' }),
  command: Schema.String.annotate({
    description:
      "The command line that sends a file to it: put the file's path in place of <path>. It prints the File, whose id names it afterwards.",
  }),
}).annotate({ identifier: 'UploadLink', description: 'A link that uploads one file to a namespace, once, before it lapses.' });
export type UploadLink = typeof UploadLink.Type;

/**
 * A file's bytes as they are kept, streamed: a picture as its own type, inline, or as an SVG where it is a preview; any other as an
 * attachment.
 */
const FileContent = HttpApiSchema.StreamUint8Array({ contentType: ['application/octet-stream', ...PICTURE_TYPES, 'image/svg+xml'] });

/** A factory's files: one uploaded, for a start or a card in the same namespace to name by its id, and a one-use link to upload one. */
export class FilesGroup extends HttpApiGroup.make('files').add(
  HttpApiEndpoint.post('upload', '/api/namespaces/:namespace/files', {
    params: namespaceParams,
    query: {
      link: Schema.optionalKey(
        Schema.String.annotate({ description: 'The secret of an upload link, in its url already, which stands in for a token once.' }),
      ),
    },
    payload: FileForm,
    success: FileObject.pipe(Schema.annotate({ httpApiStatus: 201 })),
    error: [BadRequest, NotFound, Forbidden, Conflict, Invalid, RequestEntityTooLarge],
  }).annotate(
    OpenApi.Description,
    "Keeps one file for a start in the namespace to hand its run's steps: a multipart/form-data body of one part, file, of 64 MiB at most, written to disk as it is read. A start then names it by its id as an input's file. Kept a day from its upload, or while an inbox card names it. Answers the File with a 201; a file past the cap is RequestEntityTooLarge, a 413. Sent to an upload link's url it needs no token: a link the store does not keep is NotFound, one of another namespace Forbidden, one used or lapsed Conflict, and whatever is answered to its own namespace spends it.",
  ),
  HttpApiEndpoint.post('link', '/api/namespaces/:namespace/files/link', {
    params: namespaceParams,
    payload: UploadLinkRequest,
    success: UploadLink,
    error: [BadRequest, NotFound, Invalid, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    'Makes a link that uploads one file of up to 64 MiB to the namespace, with no token, as whoever asks for it here: used once, within ten minutes, for this namespace alone. Answers UploadLink, once: its url, when it lapses, and the command line that sends a file to it, which prints the File. Name that File by its id, as file, on a card or among the inputs of a start in the same namespace.',
  ),
  HttpApiEndpoint.get('content', '/api/namespaces/:namespace/files/:id/content', {
    params: fileParams,
    query: {
      as: Schema.optionalKey(
        Schema.Literal('preview').annotate({
          description:
            'What to answer of a picture: preview, the whole picture as a WebP of at most 48 KiB, in an SVG of the original width and height; the file itself where not given, and where no such picture is made of it (a file of another type, a picture that does not read, moves or is within 48 KiB already).',
        }),
      ),
    },
    success: FileContent,
    error: [NotFound],
  }).annotate(
    OpenApi.Description,
    "Streams a kept file's bytes: a PNG, JPEG, GIF or WebP picture as its own type, inline, and any other as application/octet-stream, an attachment, never sniffed and never run. A picture is answered small where as asks a preview of it.",
  ),
) {}
