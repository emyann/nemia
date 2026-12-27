/**
 * The reads of a factory's repository, which the api calls by their names (`volumes.files`, `lines`, `content`, `search` and
 * `commits`): the volume found, the commit worked out (`located`: the base branch, fetched first, a ref, or a run's one branch), then the
 * place asked at that commit, so nothing uncommitted is read. A writable volume is a repository, and so is a read-only one with an origin;
 * any other folder is refused. A place that was not heard in time answers `unheard`, its words, to be asked again.
 */
import path from 'node:path';
import { ByteSize, Data, Effect, Schema } from 'effect';
import {
  DEFAULT_NAMESPACE,
  FILE_LIMIT,
  REPOSITORY_COMMITS_PAGE,
  REPOSITORY_FILES_PAGE,
  REPOSITORY_LINES_PAGE,
  REPOSITORY_MATCHES_PAGE,
  type RepositoryAt,
  type RepositoryCommits,
  type RepositoryFiles,
  type RepositoryLines,
  type RepositoryMatches,
  type StatusCause,
} from 'objects';
import type { BaseFileVerdict } from '../../contracts/base-file.contract.ts';
import { baseFileVerdict } from '../base-file/base-file.ts';
import { MOST, noRunNamed, runNamed, seenIn } from '../base-file/base-file.verb.ts';
import { resultBranchesOf } from '../branches/index.ts';
import type { Handled, Kept } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryFiled } from '../factory/object/factory.verb.ts';
import { factoryVolumesNamed } from '../factory/volume/volume.ts';
import { badLimit, listPage, pageSizeOf } from '../object/page.ts';
import type { PlaceOutcome, PlaceRequests, PlaceVerb } from '../place/place.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun } from '../record/record.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { refusedPath } from '../resource/files.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { freshened, freshnessOf } from './fetched.verb.ts';
import { contentAddress, cutAt, isTextFile, pageToken, pageTokenRead, repositoryAsked, runBranchRead } from './repository.ts';

/** How long the place may take over one question of a read, in milliseconds. */
const READ_MS = 30_000;

/** The most characters answered of a line of a file, of a line that matches, and of a commit's message. */
const CUT = { line: 2000, match: 500, message: 10_000 };

/** The place gave no answer in time: its words. A read's own, answered as `unheard` and never thrown past it. */
class Unheard extends Data.TaggedError('Unheard')<{ readonly said: string }> {}

/** A read's answer, or `unheard` where the place was not heard. */
const heard = <A, E, R>(read: Effect.Effect<A, E | Unheard, R>) =>
  Effect.catchIf(
    read,
    (err): err is Unheard => err instanceof Unheard,
    ({ said }) => Effect.succeed({ unheard: said }),
  );

/** What each read is asked: the factory and its volume, and the commit, by a ref or a run. */
const AT = {
  namespace: Schema.String,
  name: Schema.String,
  ref: Schema.optionalKey(Schema.String),
  run: Schema.optionalKey(Schema.String),
};

/** The page of a read that a token reads on from. */
const PAGE = { limit: Schema.optionalKey(Schema.String), continue: Schema.optionalKey(Schema.String) };

/** What names a volume. */
type Named = { readonly namespace: string; readonly name: string };

/** What says which commit is read. */
type AskedAt = Named & { readonly ref?: string; readonly run?: string };

/** The refusal of a read of a volume, in `message`, by its cause. */
const refusalOf = (kind: typeof Invalid | typeof NotFound, { name }: Named, message: string, cause: StatusCause) =>
  Effect.fail(new kind({ message, details: { kind: 'Volume', name, causes: [cause] } }));

/** `verb` asked of the place within a read's deadline: its answer or its refusal, `Unheard` where there is neither. */
const placeAsked = Effect.fnUntraced(function* <V extends PlaceVerb>(verb: V, request: PlaceRequests[V]) {
  const outcome: PlaceOutcome<V> = yield* (yield* PlaceService).ask(verb, request, { deadlineMs: READ_MS });
  if ('unread' in outcome) return yield* new Unheard({ said: outcome.unread.said });
  return outcome;
});

/** The folder of the repository the volume mounts; refused where the factory has no such volume, or it is no repository to read. */
const repositoryOf = Effect.fnUntraced(function* (at: Named) {
  const { listing } = yield* factoryFiled(yield* StoreRoot, at.namespace);
  if (listing !== undefined && 'error' in listing)
    return yield* new Invalid({ message: listing.error, details: { kind: 'Factory', name: at.namespace } });
  const volumes = listing === undefined ? [] : factoryVolumesNamed(listing);
  const volume = volumes.find((one) => one.name === at.name);
  if (volume === undefined) {
    const has = volumes.length ? `its volumes are ${volumes.map((one) => one.name).join(', ')}` : 'it has none';
    return yield* new NotFound({
      message: `The factory '${at.namespace}' has no volume '${at.name}': ${has}.`,
      details: { kind: 'Volume', name: at.name },
    });
  }
  if (volume.readOnly && volume.origin === undefined)
    return yield* refusalOf(
      Invalid,
      at,
      `The volume '${at.name}' is a read-only folder with no origin, so it is read as no repository: read a writable volume, or one mounted from a git URL.`,
      { reason: 'FieldValueNotSupported', field: 'params.name' },
    );
  return path.resolve(volume.path);
});

/** The one branch the work of the run `id` is on; refused where it is no run of this factory on `repo`, or has none or several. */
const branchOfRun = Effect.fnUntraced(function* (at: Named, repo: string, id: string) {
  const run = yield* runNamed(id);
  if ((run.factory ?? DEFAULT_NAMESPACE) !== at.namespace) return yield* noRunNamed(id);
  if (!isRepositoryRun(run) || path.resolve(run.repo) !== repo)
    return yield* refusalOf(Invalid, at, `Run '${id}' does not work on the volume '${at.name}': ask a volume it works on.`, {
      reason: 'FieldValueNotSupported',
      field: 'query.run',
    });
  const results = resultBranchesOf(run, yield* stepsOf(run));
  const cut = [...new Set(Object.values(run.steps).flatMap((step) => (step.branch ? [step.branch] : [])))];
  const read = runBranchRead(results, cut);
  if ('branch' in read) return read.branch;
  if (read.refused === 'none')
    return yield* refusalOf(NotFound, at, `Run '${id}' has no branch yet: ask again once a step of it has started, or read a ref.`, {
      reason: 'FieldValueNotFound',
      field: 'query.run',
    });
  const several = (results.length ? results : cut).join(', ');
  return yield* refusalOf(Invalid, at, `Run '${id}' has its work on several branches, ${several}: read one of them as ref.`, {
    reason: 'FieldValueInvalid',
    field: 'query.run',
  });
});

/** The commit `ref` stands for in `repo`, the base branch's where it is null; refused where the repository has none by that name. */
const placed = Effect.fnUntraced(function* (at: AskedAt, repo: string, ref: string | null) {
  const outcome = yield* placeAsked('locate', { repo, ref });
  if ('refused' in outcome)
    return yield* refusalOf(NotFound, at, `The volume '${at.name}' cannot be read: ${outcome.refused}.`, {
      reason: 'FieldValueNotFound',
      field: 'params.name',
    });
  const { commit, ...found } = outcome.answer;
  if (commit !== null) return { commit, ...found };
  if (ref === null)
    return yield* refusalOf(NotFound, at, `The volume '${at.name}' has no commit yet: there is nothing to read.`, {
      reason: 'FieldValueNotFound',
      field: 'params.name',
    });
  return yield* refusalOf(
    NotFound,
    at,
    `The volume '${at.name}' has no branch, tag or commit '${ref}' in this machine's copy: a branch pushed since it was cloned is not in it.`,
    { reason: 'FieldValueNotFound', field: at.run === undefined ? 'query.ref' : 'query.run' },
  );
});

/**
 * The repository a read is of and the commit it reads: that of the page before (`pinned`), the run's branch, the ref, or the base branch.
 * The base branch alone is fetched first, where it follows a remote and was not in the last minute (`freshened`).
 */
const located = Effect.fnUntraced(function* (at: AskedAt, pinned: string | null, kept: Kept | undefined) {
  const asked = repositoryAsked(at.run ?? null, at.ref ?? null, pinned);
  if ('refused' in asked)
    return yield* refusalOf(Invalid, at, 'A read takes ref or run, not both: drop one of them.', {
      reason: 'FieldValueInvalid',
      field: 'query.run',
    });
  const repo = yield* repositoryOf(at);
  const named = {
    commit: () => Effect.succeed(asked.at === 'commit' ? asked.commit : null),
    ref: () => Effect.succeed(asked.at === 'ref' ? asked.ref : null),
    run: () => branchOfRun(at, repo, asked.at === 'run' ? asked.run : ''),
    base: () => Effect.succeed(null),
  };
  const ref = yield* named[asked.at]();
  const first = yield* placed(at, repo, ref);
  const fetches = first.base && first.remote;
  const fresh = fetches ? yield* freshened(kept?.fetches, repo) : freshnessOf(kept?.fetches, repo);
  const { commit, base, ref: whole } = fetches ? yield* placed(at, repo, ref) : first;
  return { repo, at: { commit, base, ...(whole === null ? {} : { ref: whole }), ...fresh } satisfies RepositoryAt };
});

/** The path a read was given, from the root: none for the root itself, a closing `/` left out; refused where it is no path. */
const pathAsked = Effect.fnUntraced(function* (at: Named, given: string | undefined, field: string) {
  const rel = (given ?? '').replace(/\/+$/, '');
  if (rel === '' || rel === '.') return null;
  const why = refusedPath(rel, 'volume');
  return why === null ? rel : yield* refusalOf(Invalid, at, why, { reason: 'FieldValueInvalid', field });
});

/** Where a page starts and how many it holds, and the commit its token names; refused for a limit or a token a list does not take. */
const pageAsked = Effect.fnUntraced(function* (asked: { limit?: string; continue?: string }, bounds: typeof REPOSITORY_FILES_PAGE) {
  const limit = asked.limit === undefined ? null : Number(asked.limit);
  const most = pageSizeOf(limit, bounds);
  if (most === undefined) return yield* badLimit(limit);
  if (asked.continue === undefined) return { most, start: 0, pinned: null };
  const token = pageTokenRead(asked.continue);
  return token instanceof Invalid ? yield* token : { most, start: token.start, pinned: token.commit };
});

/** Where a page of `shown` items from `start` stands among `total`, its next page at the same commit. */
const standing = (commit: string, start: number, shown: number, total: number) => {
  const end = start + shown;
  return { remainingItemCount: Math.max(0, total - end), ...(shown > 0 && end < total ? { continue: pageToken(commit, end) } : {}) };
};

const FilesInput = Schema.Struct({
  ...AT,
  ...PAGE,
  path: Schema.optionalKey(Schema.String),
  match: Schema.optionalKey(Schema.String),
});
type FilesInput = typeof FilesInput.Type;

/** The entries of a folder of a repository, or the files a pattern names. */
export const REPOSITORY_FILES: Handled<RepositoryFiles | { unheard: string }, FilesInput> = {
  input: FilesInput,
  handler: (asked, kept) =>
    heard(
      Effect.gen(function* () {
        const folder = yield* pathAsked(asked, asked.path, 'query.path');
        if (folder !== null && asked.match !== undefined)
          return yield* refusalOf(
            Invalid,
            asked,
            `List a folder by path, or files by match, not both: match '${folder}/**' names all under it.`,
            {
              reason: 'FieldValueInvalid',
              field: 'query.match',
            },
          );
        const { most, start, pinned } = yield* pageAsked(asked, REPOSITORY_FILES_PAGE);
        const { repo, at } = yield* located(asked, pinned, kept);
        const match = asked.match ?? null;
        const outcome = yield* placeAsked('list', { repo, commit: at.commit, path: folder, match, skip: start, most });
        if ('refused' in outcome)
          return yield* refusalOf(Invalid, asked, `The files cannot be listed: ${outcome.refused}.`, {
            reason: 'FieldValueInvalid',
            field: 'query.match',
          });
        const listed = outcome.answer;
        if (listed.at !== 'directory')
          return yield* listed.at === 'absent'
            ? refusalOf(NotFound, asked, `'${folder}' is not in the volume '${asked.name}' at ${at.commit}: list its parent folder.`, {
                reason: 'FieldValueNotFound',
                field: 'query.path',
              })
            : refusalOf(Invalid, asked, `'${folder}' is no folder at ${at.commit}, but a ${listed.at}: read it as a file, by its path.`, {
                reason: 'FieldValueNotSupported',
                field: 'query.path',
              });
        const items = listed.items.map(({ path: entry, kind, size }) => ({ path: entry, kind, ...(size === null ? {} : { size }) }));
        return { at, metadata: standing(at.commit, start, items.length, listed.total), total: listed.total, items };
      }),
    ),
};

/** What a read of one file refuses with, by its verdict: its class, its words and its cause. */
const fileRefused = (verdict: Exclude<BaseFileVerdict, 'served' | 'unheard'>, at: Named, file: string, commit: string) => {
  if (verdict === 'not-a-file')
    return refusalOf(
      Invalid,
      at,
      `'${file}' is no file at ${commit}: it is a folder, a link or a repository of its own. Ask for a file's own path.`,
      {
        reason: 'FieldValueNotSupported',
        field: 'params.file',
      },
    );
  if (verdict === 'too-large')
    return refusalOf(Invalid, at, `'${file}' at ${commit} is larger than the ${ByteSize.format(FILE_LIMIT)} a read serves.`, {
      reason: 'FieldValueInvalid',
      field: 'params.file',
    });
  return refusalOf(NotFound, at, `The volume '${at.name}' has no file '${file}' at ${commit}: list the folder it would be in.`, {
    reason: 'FieldValueNotFound',
    field: 'params.file',
  });
};

/** The path and the bytes of the file `given` names at the commit asked, and which commit that is. */
const fileAt = Effect.fnUntraced(function* (asked: AskedAt, given: string, kept: Kept | undefined) {
  const file = (yield* pathAsked(asked, given, 'params.file')) ?? '.';
  const { repo, at } = yield* located(asked, null, kept);
  const { commit } = at;
  const seen = seenIn(yield* placeAsked('read', { repo, at: [commit], paths: [file], most: MOST }), commit, file);
  const verdict = baseFileVerdict(seen.looked, MOST);
  if (verdict === 'unheard') return yield* new Unheard({ said: seen.said ?? 'the place gave no answer' });
  if (verdict !== 'served') return yield* fileRefused(verdict, asked, file, commit);
  if (seen.at?.kind !== 'file' || seen.at.bytes === null)
    return yield* Effect.die(new Error(`the place read '${file}' at ${commit} and gave no bytes of it`));
  return { at, file, bytes: seen.at.bytes };
});

const LinesInput = Schema.Struct({
  ...AT,
  file: Schema.String,
  from: Schema.optionalKey(Schema.String),
  limit: Schema.optionalKey(Schema.String),
});
type LinesInput = typeof LinesInput.Type;

/** A page of the lines of a text file; a binary file is refused, naming where its bytes are served. */
export const REPOSITORY_LINES: Handled<RepositoryLines | { unheard: string }, LinesInput> = {
  input: LinesInput,
  handler: (asked, kept) =>
    heard(
      Effect.gen(function* () {
        const from = asked.from === undefined ? 1 : Number(asked.from);
        if (!Number.isInteger(from) || from < 1)
          return yield* refusalOf(Invalid, asked, `from ${asked.from} is no line: give a whole number from 1.`, {
            reason: 'FieldValueInvalid',
            field: 'query.from',
          });
        const { at, file, bytes } = yield* fileAt(asked, asked.file, kept);
        if (!isTextFile(bytes))
          return yield* refusalOf(
            Invalid,
            asked,
            `'${file}' is a binary file, which has no lines: GET ${contentAddress(asked, file, at.commit)} serves its bytes.`,
            {
              reason: 'FieldValueNotSupported',
              field: 'params.file',
            },
          );
        const text = Buffer.from(bytes).toString('utf8');
        const all = text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/);
        const limit = asked.limit === undefined ? null : Number(asked.limit);
        const page = listPage(all.length, Math.min(from - 1, all.length), limit, REPOSITORY_LINES_PAGE);
        if ('refused' in page) return yield* badLimit(limit);
        const lines = all.slice(page.from, page.to).map((line, i) => ({ line: page.from + i + 1, ...cutAt(line, CUT.line) }));
        return { at, file, lines, total: all.length, ...(page.more ? { next: page.to + 1 } : {}) };
      }),
    ),
};

const ContentInput = Schema.Struct({ ...AT, file: Schema.String });
type ContentInput = typeof ContentInput.Type;

/** The bytes of a file, with its path and the address they are served at for good, at the commit read. */
export const REPOSITORY_CONTENT: Handled<
  { at: RepositoryAt; file: string; bytes: Uint8Array; address: string } | { unheard: string },
  ContentInput
> = {
  input: ContentInput,
  handler: (asked, kept) =>
    heard(Effect.map(fileAt(asked, asked.file, kept), (read) => ({ ...read, address: contentAddress(asked, read.file, read.at.commit) }))),
};

const SearchInput = Schema.Struct({
  ...AT,
  ...PAGE,
  pattern: Schema.String,
  fixed: Schema.optionalKey(Schema.String),
  ignoreCase: Schema.optionalKey(Schema.String),
  match: Schema.optionalKey(Schema.String),
});
type SearchInput = typeof SearchInput.Type;

/** The lines of a repository's text files that match. */
export const REPOSITORY_SEARCH: Handled<RepositoryMatches | { unheard: string }, SearchInput> = {
  input: SearchInput,
  handler: (asked, kept) =>
    heard(
      Effect.gen(function* () {
        const { most, start, pinned } = yield* pageAsked(asked, REPOSITORY_MATCHES_PAGE);
        const { repo, at } = yield* located(asked, pinned, kept);
        const outcome = yield* placeAsked('search', {
          repo,
          commit: at.commit,
          pattern: asked.pattern,
          fixed: asked.fixed === 'true',
          ignoreCase: asked.ignoreCase === 'true',
          match: asked.match ?? null,
          skip: start,
          most,
        });
        if ('refused' in outcome)
          return yield* refusalOf(
            Invalid,
            asked,
            `The pattern was not searched: ${outcome.refused}. To search for the text itself, ask fixed.`,
            {
              reason: 'FieldValueInvalid',
              field: 'query.pattern',
            },
          );
        const { items, total } = outcome.answer;
        return {
          at,
          metadata: standing(at.commit, start, items.length, total),
          total,
          items: items.map(({ path: file, line, text }) => ({ path: file, line, ...cutAt(text, CUT.match) })),
        };
      }),
    ),
};

const CommitsInput = Schema.Struct({ ...AT, ...PAGE, path: Schema.optionalKey(Schema.String) });
type CommitsInput = typeof CommitsInput.Type;

/** The commits before a commit of a repository, those that touched a path alone where one is given. */
export const REPOSITORY_COMMITS: Handled<RepositoryCommits | { unheard: string }, CommitsInput> = {
  input: CommitsInput,
  handler: (asked, kept) =>
    heard(
      Effect.gen(function* () {
        const touched = yield* pathAsked(asked, asked.path, 'query.path');
        const { most, start, pinned } = yield* pageAsked(asked, REPOSITORY_COMMITS_PAGE);
        const { repo, at } = yield* located(asked, pinned, kept);
        const outcome = yield* placeAsked('log', { repo, commit: at.commit, path: touched, skip: start, most });
        if ('refused' in outcome)
          return yield* refusalOf(Invalid, asked, `The commits cannot be read: ${outcome.refused}.`, {
            reason: 'FieldValueInvalid',
            field: 'query.path',
          });
        const { items, more } = outcome.answer;
        return {
          at,
          metadata: more ? { continue: pageToken(at.commit, start + items.length) } : {},
          items: items.map(({ commit, author, date, message }) => {
            const { text, ...cut } = cutAt(message, CUT.message);
            return { commit, author, date, message: text, ...cut };
          }),
        };
      }),
    ),
};
