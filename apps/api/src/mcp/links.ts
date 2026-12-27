/**
 * A file the api serves as its bytes (`objects`' `READS` calls its read `bytes`: a step's artifact or file, a kept file's content) as the
 * MCP port hands it over: never its bytes in a tool's answer, but an MCP `resource_link` to `nemia://<its path>` with its media type and
 * size (`linkOf`), so a list or a read of one stays data and the file is reached by a path of its own. `resources/read` of such a URI
 * (`fileUriOf`) answers the file, read through the app with the caller's own `Authorization` (`fileRead`): a text type as its text,
 * any other as base64. Past `ANSWER_BOUND` the file is served in parts, each a note and a slice, the note naming the URI of the next:
 * the part rides in the URI as `answerPart` (a read takes nothing but a URI), which the port takes out before it calls the api, and the
 * port keeps nothing between parts: each read fetches the file again and cuts the part its token names (`bound.ts`'s `answerPartOf`).
 */
import { Api, type ApiGetName, READS } from 'objects';
import {
  ANSWER_BOUND,
  ANSWER_PART_KEY,
  PART_NOTE_ROOM,
  answerDigestOf,
  answerFit,
  answerPartOf,
  partTokenOf,
  partTokenRead,
} from './bound.ts';
import { SCHEME } from './resources.ts';
import type { Fetching } from './port.ts';

/** A path of the `Api` as a pattern of the paths it serves: each `:name` one segment, the last of a file's path any. */
const patternOf = (path: string) =>
  new RegExp(
    `^${path
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:[A-Za-z]+$/, '.+')
      .replace(/:[A-Za-z]+/g, '[^/]+')}$`,
  );

/** The patterns of the paths of every GET endpoint of the `Api` that serves a file's bytes. */
const BYTES_PATHS: readonly RegExp[] = Object.values(Api.groups).flatMap((group) =>
  Object.entries(group.endpoints)
    .filter(([name, e]) => e.method === 'GET' && READS[`${group.identifier}.${name}` as ApiGetName].shape === 'bytes')
    .map(([, e]) => patternOf(e.path)),
);

/** Whether a media type is text a host reads as it is: `text/*`, JSON, YAML, XML, or one that says its charset. */
const isText = (mimeType: string) => /^text\/|[/+](json|yaml|xml)\b|^application\/(javascript|x-yaml|x-sh)\b|charset=/i.test(mimeType);

/**
 * The file name an answer's `content-disposition` says (RFC 6266), its `filename*` in UTF-8, as the api writes every one, or undefined
 * where it says none that reads.
 */
const dispositionName = (header: string | null) => {
  const said = /(?:^|;)\s*filename\*=UTF-8''([^;\s]+)/i.exec(header ?? '')?.[1];
  if (said === undefined) return undefined;
  try {
    return decodeURIComponent(said);
  } catch {
    return undefined;
  }
};

/**
 * The resource link a file the api answered is handed over as: its `nemia://` URI (its path and query under the scheme), its name (the
 * one the answer's `content-disposition` says, else the path's last segment), its media type and, where the answer says it, its size in
 * bytes.
 * @param url The URL the file was read at.
 * @param headers The headers the api answered it with.
 */
export const linkOf = (url: URL, headers: Headers) => {
  const size = Number(headers.get('content-length') ?? Number.NaN);
  const name =
    dispositionName(headers.get('content-disposition')) ??
    decodeURIComponent(
      url.pathname
        .split('/')
        .filter((part) => part !== '')
        .at(-1) ?? url.pathname,
    );
  return {
    type: 'resource_link' as const,
    uri: `${SCHEME}://${url.pathname}${url.search}`,
    name,
    mimeType: headers.get('content-type') ?? 'application/octet-stream',
    ...(Number.isInteger(size) && size >= 0 ? { size } : {}),
  };
};

/**
 * What a `nemia://` URI names, where it names a file the api serves as its bytes: the api's path and query without `answerPart`, the
 * part token it held (undefined where none), and the URI without it; undefined where it names no such file.
 * @param uri The URI a read names.
 */
export const fileUriOf = (uri: string) => {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return undefined;
  }
  if (url.protocol !== `${SCHEME}:` || url.host !== '') return undefined;
  if (!BYTES_PATHS.some((pattern) => pattern.test(url.pathname))) return undefined;
  const part = url.searchParams.get(ANSWER_PART_KEY) ?? undefined;
  url.searchParams.delete(ANSWER_PART_KEY);
  const path = `${url.pathname}${url.search}`;
  return { path, part, whole: `${SCHEME}://${path}` };
};

/**
 * The URI of the part of a file that `token` names: `whole` with `answerPart` set in its query, its other keys kept.
 * @param whole The file's URI without `answerPart` (`fileUriOf`).
 * @param token The part's token.
 */
const partUriOf = (whole: string, token: string) => {
  const url = new URL(whole);
  url.searchParams.set(ANSWER_PART_KEY, token);
  return `${SCHEME}://${url.pathname}${url.search}`;
};

/**
 * What an answer of a file read at one commit of a repository says of it in its headers, as the note a host reads before the file, since
 * it reads no header: the commit, when the base branch was last fetched, and why it could not be just now. Undefined where the answer names
 * no address of the file for good (`content-location`).
 * @param headers The headers the api answered the file with.
 */
const commitNote = (headers: Headers) => {
  const location = headers.get('content-location');
  if (location === null) return undefined;
  const commit = new URL(location, `${SCHEME}://`).searchParams.get('ref');
  const fetchedAt = headers.get('nemia-fetched-at');
  const unfetched = headers.get('nemia-unfetched');
  const said = [
    `The file that follows was read at commit ${commit}.`,
    ...(fetchedAt === null ? [] : [`The base branch was last fetched at ${fetchedAt}.`]),
    ...(unfetched === null ? [] : [`It could not be fetched just now, so newer commits may be missing: ${decodeURIComponent(unfetched)}`]),
  ];
  return { location: `${SCHEME}://${location}`, text: said.join(' ').slice(0, PART_NOTE_ROOM) };
};

/**
 * What opens the answer of a file read: the note of its commit, where the answer says one, the characters left for the file beside it, and
 * the URI its next part is read at, the file's for good where it has one.
 * @param headers The headers the api answered the file with.
 * @param uri The URI the read names, answered beside the note.
 * @param whole The file's URI without `answerPart`.
 */
const openedBy = (headers: Headers, uri: string, whole: string) => {
  const read = commitNote(headers);
  return read === undefined
    ? { opening: [], bound: ANSWER_BOUND, address: whole }
    : { opening: [{ uri, mimeType: 'text/plain', text: read.text }], bound: ANSWER_BOUND - PART_NOTE_ROOM, address: read.location };
};

/**
 * The note that opens a part of a long file: which characters it holds, of how many, and where the next part is read; the next URI is
 * alone on the last line and never cut.
 * @param size The file's length as sent, in characters.
 * @param from Where the part starts.
 * @param to Where the part ends, exclusive.
 * @param next The URI of the next part, undefined where this is the last.
 * @param path The api's path and query of the file, which reads it whole over HTTP.
 */
const filePartNote = (size: number, from: number, to: number, next: string | undefined, path: string) => {
  const held = `This file is ${size} characters, too long to send at once (this port sends ${ANSWER_BOUND}, note and part together): this part holds characters ${from} to ${to} of them.`;
  if (next === undefined) return `${held} This is the last part.`;
  const more = ` Read the next part with resources/read of the URI on the last line, or GET ${path} with your token for the whole.`;
  return `${`${held}${more}`.slice(0, Math.max(0, PART_NOTE_ROOM - next.length - 1))}\n${next}`;
};

/**
 * The words of the refusal of a part cut from a file that has since changed: how to read it again from its start.
 * @param whole The file's URI without `answerPart`.
 */
const fileChanged = (whole: string) =>
  `That file changed since the part was read: read ${whole} with resources/read again, with no ${ANSWER_PART_KEY}, which answers its first part.`;

/**
 * The words of the refusal of an `answerPart` that names no part of the file.
 * @param whole The file's URI without `answerPart`.
 */
const unknownFilePart = (whole: string) =>
  `That ${ANSWER_PART_KEY} names no part of the file: read ${whole} with resources/read, with no ${ANSWER_PART_KEY}, which answers its first part.`;

/**
 * The file read through `app` with `from`'s `Authorization`, as `resources/read` answers it: its text for a text type, else its bytes as
 * base64, in one content within `ANSWER_BOUND`, else in parts (a note, then a slice), and before either the note of the commit it was read
 * at where the answer says one (`commitNote`), the next part then read at that commit; a refusal in words where the api refuses it, the
 * file changed since the part's token was cut, or the token names no part.
 * @param uri The URI the read names, answered beside each content.
 * @param file What `fileUriOf` read from the URI.
 * @param from The request to the port that carried the read, whose `Authorization` the read presents.
 * @param app The app whose fetch reads the file.
 */
export async function fileRead(uri: string, file: NonNullable<ReturnType<typeof fileUriOf>>, from: Request, app: Fetching) {
  const { path, part, whole } = file;
  const headers = new Headers();
  const authorization = from.headers.get('authorization');
  if (authorization !== null) headers.set('authorization', authorization);
  const res = await app.fetch(new Request(new URL(path, from.url), { method: 'GET', headers }));
  if (!res.ok) {
    const text = await res.text();
    return { kind: 'refused' as const, message: `GET ${path} answered ${res.status}${text === '' ? '' : `: ${text}`}` };
  }
  const mimeType = res.headers.get('content-type') ?? 'application/octet-stream';
  const bytes = Buffer.from(await res.arrayBuffer());
  const asText = isText(mimeType);
  const payload = asText ? bytes.toString('utf8') : bytes.toString('base64');
  const slice = (text: string) => (asText ? { uri, mimeType, text } : { uri, mimeType, blob: text });
  const token = part === undefined ? undefined : partTokenRead(part);
  if (part !== undefined && token === undefined) return { kind: 'refused' as const, message: unknownFilePart(whole) };
  const digest = answerDigestOf(payload);
  const { opening, bound, address } = openedBy(res.headers, uri, whole);
  if (token === undefined && answerFit(payload.length, bound, null).kind === 'answer')
    return { kind: 'read' as const, contents: [...opening, slice(payload)] };
  if (token !== undefined && (payload.length <= bound || digest !== token.digest))
    return { kind: 'refused' as const, message: fileChanged(whole) };
  const start = token?.from ?? 0;
  const cut = answerPartOf(payload, bound - PART_NOTE_ROOM, start);
  if (cut.kind === 'refused') return { kind: 'refused' as const, message: unknownFilePart(whole) };
  const next = cut.next === null ? undefined : partUriOf(address, partTokenOf(cut.next, digest));
  const note = { uri, mimeType: 'text/plain', text: filePartNote(payload.length, start, cut.to, next, path) };
  return { kind: 'read' as const, contents: [...opening, note, slice(payload.slice(start, cut.to))] };
}
