/**
 * One file of a run's repository as it was at the run's recorded base, an entry of the command table the api alone serves: the run found,
 * its place asked what its base holds at the path (`read`), and what that comes to (`baseFileVerdict`) answered or refused in words of
 * its own. The base is the record's, whichever it is as the read is asked, and no caller names another.
 */
import { ByteSize, Effect, Schema } from 'effect';
import { FILE_LIMIT, type StatusCause } from 'objects';
import type { BaseFileVerdict, BaseLooked } from '../../contracts/base-file.contract.ts';
import type { Command } from '../command/entry.verb.ts';
import type { PathAt, PlaceOutcome } from '../place/place.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun, type RepositoryRun } from '../record/record.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { runFound } from '../runs/runs.store.ts';
import { baseFileVerdict } from './base-file.ts';

/** What a read of a base file takes: the run's id, and the file's path from its repository's root, its parts split at `/`. */
const BaseFileInput = Schema.Struct({ name: Schema.String, file: Schema.String });
type BaseFileInput = typeof BaseFileInput.Type;

/** The most bytes a read serves: what a file given to Nemia may be. */
const MOST = Number(FILE_LIMIT);

/** What a run's place said of the file: how the base stood, what is at the path where it was read, and its words where it was not. */
type Seen = { readonly looked: BaseLooked; readonly at?: PathAt; readonly said?: string };

/** What the place's `outcome` says of `file` at the base of `run`. */
const seenIn = (outcome: PlaceOutcome<'read'>, run: RepositoryRun, file: string) => {
  if ('unread' in outcome) return { looked: { base: 'unheard' }, said: outcome.unread.said } satisfies Seen as Seen;
  if ('refused' in outcome) return { looked: { base: 'unreadable' }, said: outcome.refused } satisfies Seen as Seen;
  const at = outcome.answer.at[run.baseRef]?.[file];
  if (at === undefined) return { looked: { base: 'unreadable' } } satisfies Seen as Seen;
  return { looked: { base: 'read', at: at.kind, size: at.kind === 'file' ? at.size : 0 }, at } satisfies Seen as Seen;
};

/** What the refusal of a read that serves nothing says, and its cause. */
type Refusing = { readonly why: string; readonly cause: StatusCause };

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
export const BASE_FILE: Command<{ file: Uint8Array } | { unheard: string }, BaseFileInput> = {
  name: 'base file',
  served: [{ endpoint: 'runs.baseFile' }],
  usage: '<runId> <file>',
  help: ["one file of a run's repository, as it was at the run's base"],
  spec: {
    positionals: [
      { key: 'name', takes: 'required', kind: 'name' },
      { key: 'file', takes: 'required', kind: 'name' },
    ],
    flags: [],
    unknown: (arg) => `the read of a file at a run's base takes no ${arg}.`,
  },
  writes: false,
  class: 'read',
  only: {
    side: 'api',
    why: 'a page shows what a changed file was before the run; at the command line a person reads it in the repository, at the base nemia decide names',
  },
  input: BaseFileInput,
  handler: Effect.fnUntraced(function* ({ name, file }: BaseFileInput) {
    const run = yield* runFound(name);
    if (!run)
      return yield* Effect.fail(
        new NotFound({
          message: `No run '${name}' in this store: nemia get runs lists the runs it has.`,
          details: { kind: 'Run', name },
        }),
      );
    const seen: Seen = isRepositoryRun(run)
      ? seenIn(yield* (yield* PlaceService).ask('read', { repo: run.repo, at: [run.baseRef], paths: [file], most: MOST }), run, file)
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
  print: () => [],
};
