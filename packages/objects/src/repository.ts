/**
 * What a read of a factory's repository answers, at one commit: a folder's entries or the files a pattern names (`RepositoryFiles`), a
 * file's lines (`RepositoryLines`) or its bytes (`RepositoryFile`), the lines that match (`RepositoryMatches`) and the commits before it
 * (`RepositoryCommits`). Each says which commit it read and how fresh the machine's copy of the repository is (`RepositoryAt`).
 */
import { Schema } from 'effect';
import { HttpApiSchema } from 'effect/http-api';
import { describedNumber, ListMeta } from './meta.ts';
import { SERVED_FILE_HEADERS } from './served-file.ts';
import { REPOSITORY_ENTRY_KINDS } from './words.ts';

/** Which commit a read is of, and how fresh the copy it was read from is. */
export const RepositoryAt = Schema.Struct({
  commit: Schema.String.annotate({ description: 'The commit read, by its whole id: pass it as ref to read the same again.' }),
  ref: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The whole name of the branch or tag the commit was found by; absent where it was named by its id, as a later page is.',
    }),
  ),
  base: Schema.Boolean.annotate({
    description:
      'Whether it is the base branch that was read, the one a run starts from; false on a later page, which is read by its commit.',
  }),
  fetchedAt: Schema.optionalKey(
    Schema.String.annotate({
      description: 'When the base branch was last fetched from its origin, as an ISO 8601 time; absent where it is not known.',
    }),
  ),
  unfetched: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'Why the base branch could not be fetched just now, so that the answer is of the copy as it last stood; absent where it was fetched or needed no fetch.',
    }),
  ),
}).annotate({
  identifier: 'RepositoryAt',
  description: 'The commit a repository was read at, and when its base branch was last fetched.',
});
export type RepositoryAt = typeof RepositoryAt.Type;

/** Whether a text was cut, said only where it was. */
const cut = Schema.optionalKey(
  Schema.Boolean.annotate({ description: 'true where the text is only its start, being too long to answer whole; absent otherwise.' }),
);

/** The entries of a folder of a repository, or the files a pattern names, a page at a time. */
export const RepositoryFiles = Schema.Struct({
  at: RepositoryAt,
  metadata: ListMeta,
  total: describedNumber('How many entries there are, on every page together.'),
  items: Schema.Array(
    Schema.Struct({
      path: Schema.String.annotate({ description: "The entry's path from the repository's root." }),
      kind: Schema.Literals(REPOSITORY_ENTRY_KINDS).annotate({
        description: 'What it is: a file, a directory, a link, or other, as a repository inside this one.',
      }),
      size: Schema.optionalKey(describedNumber("A file's size in bytes; absent for what is no file.")),
    }),
  ).annotate({ description: "The page's entries, by path in order." }),
}).annotate({ identifier: 'RepositoryFiles' });
export type RepositoryFiles = typeof RepositoryFiles.Type;

/** A page of a text file's lines. */
export const RepositoryLines = Schema.Struct({
  at: RepositoryAt,
  file: Schema.String.annotate({ description: "The file's path from the repository's root." }),
  lines: Schema.Array(
    Schema.Struct({
      line: describedNumber("The line's number in the file, from 1."),
      text: Schema.String.annotate({ description: 'The line, with no line end.' }),
      cut,
    }),
  ).annotate({ description: 'The lines of the page, in order.' }),
  total: describedNumber('How many lines the file holds.'),
  next: Schema.optionalKey(
    describedNumber('The line to read on from, as from, with the commit as ref; absent where the page ends with the file.'),
  ),
}).annotate({ identifier: 'RepositoryLines' });
export type RepositoryLines = typeof RepositoryLines.Type;

/** The lines of a repository's text files that match, a page at a time. */
export const RepositoryMatches = Schema.Struct({
  at: RepositoryAt,
  metadata: ListMeta,
  total: describedNumber('How many lines match, on every page together.'),
  items: Schema.Array(
    Schema.Struct({
      path: Schema.String.annotate({ description: "The file's path from the repository's root." }),
      line: describedNumber("The line's number in the file, from 1."),
      text: Schema.String.annotate({ description: 'The line that matches, with no line end.' }),
      cut,
    }),
  ).annotate({ description: "The page's lines, by path then line." }),
}).annotate({ identifier: 'RepositoryMatches' });
export type RepositoryMatches = typeof RepositoryMatches.Type;

/** The commits before a commit, itself first, a page at a time. */
export const RepositoryCommits = Schema.Struct({
  at: RepositoryAt,
  metadata: ListMeta,
  items: Schema.Array(
    Schema.Struct({
      commit: Schema.String.annotate({ description: "The commit's whole id." }),
      author: Schema.String.annotate({ description: 'The name of who wrote it, never their address.' }),
      date: Schema.String.annotate({ description: 'When it was committed, as an ISO 8601 time.' }),
      message: Schema.String.annotate({ description: 'Its message, the first line its subject.' }),
      cut,
    }),
  ).annotate({ description: "The page's commits, the latest first." }),
}).annotate({ identifier: 'RepositoryCommits' });
export type RepositoryCommits = typeof RepositoryCommits.Type;

/** A file of a repository as its bytes, its headers saying what `RepositoryAt` says in an answer that is JSON. */
export const RepositoryFile = HttpApiSchema.WithHeaders(Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()), {
  ...SERVED_FILE_HEADERS,
  /** The address of the same bytes at the commit read, by its whole id. */
  'content-location': Schema.String,
  /** The file's own name (RFC 6266), since the address ends on another word. */
  'content-disposition': Schema.String,
  /** When the base branch was last fetched, where it is known. */
  'nemia-fetched-at': Schema.optionalKey(Schema.String),
  /** Why the base branch could not be fetched just now, percent-encoded, where it could not. */
  'nemia-unfetched': Schema.optionalKey(Schema.String),
});
