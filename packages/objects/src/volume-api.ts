/** A factory's volumes, and the code of its repositories, as a group of the `Api` (`api.ts`). */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { dryRunQuery, Forbidden, listQuery, objectErrors, ReadFailed } from './api-errors.ts';
import { cardParams, namespaceParams } from './api-params.ts';
import { RepositoryCommits, RepositoryFile, RepositoryFiles, RepositoryLines, RepositoryMatches } from './repository.ts';
import { Table } from './table.ts';
import { Volume, VolumeApply, VolumeList } from './volume.ts';

const VolumeObject = Volume.annotate({ identifier: 'Volume' });
const VolumeListObject = VolumeList.annotate({ identifier: 'VolumeList' });

/** A file of a factory's repository, by the volume that holds it and its path. */
const repositoryFileParams = {
  ...cardParams,
  file: Schema.String.annotate({
    description:
      "The file's path from the repository's root, given as it is (`docs/bar.md`) to a tool or a command, which encode it; a client that writes the request's path itself encodes it whole as one segment, its `/` as `%2F`. One that climbs out (`..`) or is absolute is refused, and a link is never followed.",
  }),
};

/** The commit a read of a repository is of: the base branch where neither is asked. */
const commitQuery = {
  ref: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The branch, tag or commit to read, any the machine's copy holds; absent, the base branch, fetched first where it was not in the last minute. Not taken with run.",
    }),
  ),
  run: Schema.optionalKey(
    Schema.String.annotate({
      description: "A run of this factory on this repository, to read its work at its one branch, by the run's id. Not taken with ref.",
    }),
  ),
};

/** The page of a read of a repository: how many items, and the token of the page before. */
const pageQuery = {
  limit: listQuery.limit,
  continue: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The token the page before answered, to read the page after it, at the same commit; absent, the first page.',
    }),
  ),
};

/**
 * The `match` query of a read of a repository's files.
 * @param does What the read does with the files the pattern names.
 */
const matchQuery = (does: string) =>
  Schema.optionalKey(
    Schema.String.annotate({
      description: `${does}, from the repository's root: * and ? stay within one folder, and ** crosses them (src/**/*.ts).`,
    }),
  );

/** What a read of a repository refuses with: an object's refusals, and a place that was not heard in time, to be asked again. */
const repositoryErrors = [...objectErrors, ReadFailed];

/** What every read of a repository says of the commit it reads. */
const READ_AT =
  "It reads what is committed, never a file changed and not committed: the base branch, fetched first, or the ref or the run asked, and the answer says the commit and when the base branch was last fetched. The factory's writable volumes are read, and its read-only ones that have an origin.";

/** A factory's volumes, in its namespace, by their stored names: mounted or rewritten (`put`), taken off, and their code read. */
export class VolumesGroup extends HttpApiGroup.make('volumes').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/volumes', {
    params: namespaceParams,
    query: listQuery,
    success: [VolumeListObject, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's volumes in its namespace, a page at a time, each with the runs in play that mount it. Answers a VolumeList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    success: VolumeObject,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's volumes by its stored name, with the runs in play that mount it. Answers the Volume.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    query: {
      noTrust: Schema.optionalKey(
        Schema.String.annotate({
          description: 'true to leave a new writable volume untrusted, which a harness that keeps a trust is otherwise asked for.',
        }),
      ),
      dryRun: dryRunQuery,
    },
    payload: VolumeApply,
    success: VolumeObject,
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    'Writes a volume of a factory: one it does not have is mounted, its path a folder of this machine by its whole path or a git URL it clones, and a writable one is trusted unless ?noTrust=true; one it has is given the mark and switches the body gives, and a path other than the one it mounts is Invalid. A write that changes which repository the factory reads its instruction in, its first, or that changes a setting the instruction is written from, as the first writable volume sets those that follow a host, is refused to a caller who does not hold factory-instruction (Forbidden, reason Ungranted). Answers the Volume as it reads after, with the file written. With ?dryRun=All every check runs and nothing is cloned, written or trusted: the answer is the Volume as it would read, or the same refusal; whether a git URL clones is not checked.',
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/volumes/:name', {
    params: cardParams,
    success: VolumeObject,
    error: [...objectErrors, Forbidden],
  }).annotate(
    OpenApi.Description,
    'Takes a volume off a factory, by its stored name; the repository its instruction is read in, only for a caller who holds factory-instruction (Forbidden, reason Ungranted). Answers the Volume as it was, with the file written.',
  ),
  HttpApiEndpoint.get('files', '/api/namespaces/:namespace/volumes/:name/files', {
    params: cardParams,
    query: {
      path: Schema.optionalKey(
        Schema.String.annotate({
          description: "The folder to list, by its path from the repository's root; absent, the root. Not taken with match.",
        }),
      ),
      match: matchQuery('Lists, across every folder, the files whose path this pattern names'),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryFiles,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Lists the files of a factory's repository at one commit, a page at a time: the entries of one folder, folders among them, or, by match, every file a pattern names. ${READ_AT} Answers RepositoryFiles, each entry with its kind and a file's size.`,
  ),
  HttpApiEndpoint.get('lines', '/api/namespaces/:namespace/volumes/:name/files/:file', {
    params: repositoryFileParams,
    query: {
      from: Schema.optionalKey(Schema.String.annotate({ description: 'The line to read from, counted from 1; absent, the first.' })),
      limit: pageQuery.limit,
      ...commitQuery,
    },
    success: RepositoryLines,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads the lines of one text file of a factory's repository at one commit, a page at a time, each under its number. ${READ_AT} Answers RepositoryLines, with the line to read on from. NotFound where the commit has no file at the path; Invalid for a binary file, whose bytes its content address serves, and for one past 64 MiB.`,
  ),
  HttpApiEndpoint.get('content', '/api/namespaces/:namespace/volumes/:name/files/:file/content', {
    params: repositoryFileParams,
    query: commitQuery,
    success: RepositoryFile,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads one file of a factory's repository at one commit as its bytes, any kind of file up to 64 MiB. An MCP client reads it as the resource nemia:///api/namespaces/<factory>/volumes/<volume>/files/<file>/content, the file's path encoded as one segment, so a host can mount it. ${READ_AT} The headers say so here: content-location the address at the commit read, nemia-fetched-at when the base branch was last fetched, and nemia-unfetched, percent-encoded, why it could not be just now.`,
  ),
  HttpApiEndpoint.get('search', '/api/namespaces/:namespace/volumes/:name/search', {
    params: cardParams,
    query: {
      pattern: Schema.String.annotate({
        description:
          "What a line holds to match: an extended regular expression as git's grep -E reads it, where \\d, \\b and lookarounds do not work as elsewhere ([0-9] for a digit); or the text itself with fixed.",
      }),
      fixed: Schema.optionalKey(Schema.String.annotate({ description: 'true to read pattern as the text itself, no character special.' })),
      ignoreCase: Schema.optionalKey(Schema.String.annotate({ description: 'true to match upper and lower case alike.' })),
      match: matchQuery('Searches only the files whose path this pattern names'),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryMatches,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Searches the text files of a factory's repository at one commit for the lines that match, a page at a time, binary files and links left out. The regular expressions are git's extended ones: \\d and lookarounds do not work. ${READ_AT} Answers RepositoryMatches, each line with its path and number, a long one cut, and how many match in all.`,
  ),
  HttpApiEndpoint.get('commits', '/api/namespaces/:namespace/volumes/:name/commits', {
    params: cardParams,
    query: {
      path: Schema.optionalKey(
        Schema.String.annotate({ description: 'Answers only the commits that touched this file or folder; absent, every commit.' }),
      ),
      ...commitQuery,
      ...pageQuery,
    },
    success: RepositoryCommits,
    error: repositoryErrors,
  }).annotate(
    OpenApi.Description,
    `Reads the history of a factory's repository back from one commit, the latest first, a page at a time. ${READ_AT} Answers RepositoryCommits, each with its author's name, its date and its message, and no email address.`,
  ),
) {}
