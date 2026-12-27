/**
 * One file of a run's repository as it was at the run's recorded base, which the api calls by its name (`runs.baseFile`) and no command
 * says: the run found, its place asked what its base holds at the path (`read`), and what that comes to (`baseFileVerdict`) answered or
 * refused in words of its own. The base is the record's, whichever it is as the read is asked, and no caller names another.
 */
import { ByteSize, Effect, Schema } from 'effect';
import { FILE_LIMIT, type StatusCause } from 'objects';
import type { BaseFileVerdict, BaseLooked } from '../../contracts/base-file.contract.ts';
import type { Handled } from '../command/entry.verb.ts';
import type { PathAt, PlaceOutcome } from '../place/place.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun } from '../record/record.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { runFound } from '../runs/runs.store.ts';
import { baseFileVerdict } from './base-file.ts';

/** What a read of a base file takes: the run's id, and the file's path from its repository's root, its parts split at `/`. */
const BaseFileInput = Schema.Struct({ name: Schema.String, file: Schema.String });
type BaseFileInput = typeof BaseFileInput.Type;

/** The most bytes a read serves: what a file given to Nemia may be. */
export const MOST = Number(FILE_LIMIT);

/** What a run's place said of the file: how the commit stood, what is at the path where it was read, and its words where it was not. */
type Seen = { readonly looked: BaseLooked; readonly at?: PathAt; readonly said?: string };

/**
 * What the place's answer says of one path at one commit.
 * @param outcome What the place answered to a `read` that asked that path at that commit.
 * @param commit The commit it was asked at.
 * @param file The path, from the repository's root.
 */
export const seenIn = (outcome: PlaceOutcome<'read'>, commit: string, file: string) => {
  if ('unread' in outcome) return { looked: { base: 'unheard' }, said: outcome.unread.said } satisfies Seen as Seen;
  if ('refused' in outcome) return { looked: { base: 'unreadable' }, said: outcome.refused } satisfies Seen as Seen;
  const at = outcome.answer.at[commit]?.[file];
  if (at === undefined) return { looked: { base: 'unreadable' } } satisfies Seen as Seen;
  return { looked: { base: 'read', at: at.kind, size: at.kind === 'file' ? at.size : 0 }, at } satisfies Seen as Seen;
};

/**
 * The refusal of a run the store has none of by that name, or none the caller may be told of.
 * @param name The run's id, as it was asked.
 */
export const noRunNamed = (name: string) =>
  new NotFound({ message: `No run '${name}' in this store: nemia get runs lists the runs it has.`, details: { kind: 'Run', name } });

/**
 * The run `name`, or `NotFound` where the store has none.
 * @param name The run's id.
 */
export const runNamed = Effect.fnUntraced(function* (name: string) {
  const run = yield* runFound(name);
  if (run) return run;
  return yield* Effect.fail(noRunNamed(name));
});

/** What the refusal of a read that serves nothing says, and its cause. */
export type Refusing = { readonly why: string; readonly cause: StatusCause };

/** Each verdict that refuses, in its words: `base` the run's recorded base, `said` the place's own words where it gave any. */
const REFUSING: {
  readonly [V in Exclude<BaseFileVerdict, 'served' | 'unheard'>]: (name: string, file: string, base: string, said?: string) => Refusing;
} = {
  'no-base': (name) => ({
    why: `Run '${name}' works in folders, not in a repository, so it has no base to read a file at. GET /api/runs/${name} gives the \`url\` of each file its steps' folders hold.`,
    cause: { reason: 'FieldValueRequired', field: 'spec.baseRef' },
  }),
  'base-unreadable': (name, _file, base, said) => ({
    why: `The base of run '${name}', ${base}, can no longer be read in its repository${said === undefined ? '' : ` (${said})`}: bring that commit back there, then ask again. The run's own files are still read under its steps.`,
    cause: { reason: 'FieldValueNotFound', field: 'spec.baseRef' },
  }),
  absent: (name, file, base) => ({
    why: `The base of run '${name}', ${base}, has no file '${file}': the run may have added it, or the path passes through a link. Ask for a path from the repository's root that the base has.`,
    cause: { reason: 'FieldValueNotFound', field: 'params.file' },
  }),
  'not-a-file': (name, file, base) => ({
    why: `'${file}' is no file at the base of run '${name}', ${base}: it is a directory, a link or a repository of its own, and none is followed. Ask for a file's own path.`,
    cause: { reason: 'FieldValueNotSupported', field: 'params.file' },
  }),
  'too-large': (name, file, base) => ({
    why: `'${file}' at the base of run '${name}', ${base}, is larger than the ${ByteSize.format(FILE_LIMIT)} a read serves: read it in the repository itself.`,
    cause: { reason: 'FieldValueInvalid', field: 'params.file' },
  }),
};

/**
 * The bytes of the file at the path `file` of the repository of the run `name`, as they were at the run's recorded base; or `unheard`, the
 * place's words where it gave no answer in time, to be asked again. `NotFound` for no such run, a run in folders, a base that can no longer
 * be read, and a path with no file there, each told by its cause; `Invalid` for a file past `FILE_LIMIT`.
 */
export const BASE_FILE: Handled<{ file: Uint8Array } | { unheard: string }, BaseFileInput> = {
  input: BaseFileInput,
  handler: Effect.fnUntraced(function* ({ name, file }: BaseFileInput) {
    const run = yield* runNamed(name);
    const seen: Seen = isRepositoryRun(run)
      ? seenIn(
          yield* (yield* PlaceService).ask('read', { repo: run.repo, at: [run.baseRef], paths: [file], most: MOST }),
          run.baseRef,
          file,
        )
      : { looked: { base: 'none' } };
    const verdict = baseFileVerdict(seen.looked, MOST);
    if (verdict === 'unheard') return { unheard: seen.said ?? 'its place gave no answer' };
    if (verdict === 'served') {
      if (seen.at?.kind === 'file' && seen.at.bytes !== null) return { file: seen.at.bytes };
      return yield* Effect.die(new Error(`the place read '${file}' at the base of run '${name}' and gave no bytes of it`));
    }
    const { why, cause } = REFUSING[verdict](name, file, isRepositoryRun(run) ? run.baseRef : '', seen.said);
    const details = { kind: 'Run', name, causes: [cause] } as const;
    return yield* Effect.fail(verdict === 'too-large' ? new Invalid({ message: why, details }) : new NotFound({ message: why, details }));
  }),
};
