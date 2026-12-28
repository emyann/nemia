/**
 * The volumes group's reads of a factory's repository (`objects`' `Api`), each its package entry called with the request's keys: a
 * folder's entries or the files a pattern names, a file's lines, its bytes, the lines that match and the commits. The app's memory of
 * fetches (`ReadMemo.fetches`) is handed to each, so reads that come together fetch a base branch once. A place that was not heard in
 * time is `ReadFailed`, to be asked again. The bytes say in headers what the others say in `at`: the address at the commit read, when the
 * base branch was last fetched and why it could not be.
 */
import path from 'node:path';
import { HttpApiSchema } from 'effect/http-api';
import {
  REPOSITORY_COMMITS,
  REPOSITORY_CONTENT,
  REPOSITORY_FILES,
  REPOSITORY_LINES,
  REPOSITORY_SEARCH,
  type Handled,
} from 'agent-orchestrator';
import { ReadFailed, type RepositoryAt } from 'objects';
import { answered } from '../../objects/refused.ts';
import { servedHeaders } from '../../objects/served-file.ts';
import type { Served } from '../../layer.ts';
import { factoryNamed } from './parts.ts';

/** What names the volume read. */
type Named = { readonly namespace: string; readonly name: string };

/** A file as its entry reads it: the commit, its path, its bytes and the address they stay at. */
type ContentRead = { readonly at: RepositoryAt; readonly file: string; readonly bytes: Uint8Array; readonly address: string };

/** What `entry` answers of `input`, on the request's services; `ReadFailed` where the place was not heard. */
async function readOf<D extends object, I extends Named>(s: Served, entry: Pick<Handled<D | { unheard: string }, I>, 'handler'>, input: I) {
  const { namespace, name } = input;
  factoryNamed(`GET /api/namespaces/${namespace}/volumes/${name}`, namespace, 'params.namespace');
  const read = await s.inRequest(entry.handler(input, { fetches: s.memo.fetches }));
  if ('unheard' in read)
    throw new ReadFailed({
      message: `Could not read the volume '${name}' of '${namespace}': ${read.unheard}. Nothing is known of what was asked: ask again.`,
      details: { kind: 'Volume', name },
    });
  return read as D;
}

/**
 * A page of a repository's files.
 * @param input The volume, the folder or the pattern, the commit and the page, as the request gives them.
 */
export const repositoryFiles = (input: Parameters<typeof REPOSITORY_FILES.handler>[0]) =>
  answered((s) => readOf(s, REPOSITORY_FILES, input));

/**
 * A page of a file's lines.
 * @param input The volume, the file, the commit and the lines, as the request gives them.
 */
export const repositoryLines = (input: Parameters<typeof REPOSITORY_LINES.handler>[0]) =>
  answered((s) => readOf(s, REPOSITORY_LINES, input));

/**
 * A page of the lines that match.
 * @param input The volume, the pattern, the commit and the page, as the request gives them.
 */
export const repositoryMatches = (input: Parameters<typeof REPOSITORY_SEARCH.handler>[0]) =>
  answered((s) => readOf(s, REPOSITORY_SEARCH, input));

/**
 * A page of a repository's commits.
 * @param input The volume, the path, the commit and the page, as the request gives them.
 */
export const repositoryCommits = (input: Parameters<typeof REPOSITORY_COMMITS.handler>[0]) =>
  answered((s) => readOf(s, REPOSITORY_COMMITS, input));

/**
 * A file's bytes, under the headers of the `Api`'s `RepositoryFile`.
 * @param input The volume, the file and the commit, as the request gives them.
 */
export const repositoryContent = (input: Parameters<typeof REPOSITORY_CONTENT.handler>[0]) =>
  answered(async (s) => {
    const { at, file, bytes, address } = await readOf<ContentRead, typeof input>(s, REPOSITORY_CONTENT, input);
    return HttpApiSchema.withHeaders({
      body: new Uint8Array(bytes),
      headers: {
        ...servedHeaders(file, 'no-store'),
        'content-location': address,
        'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(path.posix.basename(file)).replace(/['()*]/g, escaped)}`,
        ...(at.fetchedAt === undefined ? {} : { 'nemia-fetched-at': at.fetchedAt }),
        ...(at.unfetched === undefined ? {} : { 'nemia-unfetched': encodeURIComponent(at.unfetched) }),
      },
    });
  });

/** A character `encodeURIComponent` leaves and a header's `filename*` does not take, percent-encoded. */
const escaped = (char: string) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`;
