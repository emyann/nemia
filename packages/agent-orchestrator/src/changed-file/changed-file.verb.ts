/**
 * One picture a branch of a run's result changed, as it is at one of the two commits the branch's change lies between, which the api calls
 * by its name (`runs.changedFile`) and no command says: whether a branch lists it at that commit (`gateFileAsked`), then what the run's
 * place holds there (`fileAtCommit`). The lists are those kept of the run (`changed-lists.verb.ts`). A verb: it asks the place.
 *
 * A list kept may only say yes: what lies between two commits never changes, while a branch moves on. Anything else asks the place again
 * before it refuses.
 */
import { Cache, Effect, Option, Schema } from 'effect';
import type { GateFileAsked } from '../../contracts/gate-file-asked.contract.ts';
import { runNamed, type Refusing } from '../base-file/base-file.verb.ts';
import { fileAtCommit } from '../base-file/commit-file.verb.ts';
import type { Handled } from '../command/entry.verb.ts';
import { gateFileAsked } from '../gate-files/gate-files.ts';
import { isRepositoryRun } from '../record/record.ts';
import { NotFound } from '../refusal/refusal.ts';
import { type ChangedMemo, changedMemo } from './changed-lists.verb.ts';

/** What a read of a changed picture takes: the run's id, the picture's path from its repository's root, and the commit. */
const ChangedFileInput = Schema.Struct({ name: Schema.String, file: Schema.String, at: Schema.String });
type ChangedFileInput = typeof ChangedFileInput.Type;

/** Each reason no branch lets the picture be read there, in its words: `unknown` why a branch is not known, where one is not. */
const REFUSING: {
  readonly [V in Exclude<GateFileAsked, 'asked'> | 'in-folders']: (asked: ChangedFileInput, unknown?: string) => Refusing;
} = {
  'in-folders': ({ name }) => ({
    why: `Run '${name}' works in folders, not in a repository, so it changed no branch. GET /api/runs/${name} gives the \`url\` of each file its steps' folders hold.`,
    cause: { reason: 'FieldValueRequired', field: 'spec.baseRef' },
  }),
  unread: ({ name }, unknown) => ({
    why: `No branch of run '${name}' can be read${unknown === undefined ? '' : ` (${unknown})`}. GET /api/runs/${name}/record?include=changed says what each branch changed, or why that is not known.`,
    cause: { reason: 'FieldValueRequired', field: 'params.name' },
  }),
  unlisted: ({ name, file }, unknown) => ({
    why: `No branch of run '${name}' changed a picture '${file}'${unknown === undefined ? '' : `, of those that can be read (${unknown})`}. GET /api/runs/${name}/record?include=changed lists each branch's \`pictures\`.`,
    cause: { reason: 'FieldValueNotFound', field: 'params.file' },
  }),
  moved: ({ name, file, at }) => ({
    why: `No branch of run '${name}' that changed '${file}' lies between ${at} and another commit: the branch may have moved. Ask at the \`before\` or the \`after\` GET /api/runs/${name}/record?include=changed gives.`,
    cause: { reason: 'FieldValueInvalid', field: 'query.at' },
  }),
};

/** The refusal of a read no branch lets, as the client is answered it. */
const refusedAs = (reason: keyof typeof REFUSING, asked: ChangedFileInput, unknown?: string) => {
  const { why, cause } = REFUSING[reason](asked, unknown);
  return new NotFound({ message: why, details: { kind: 'Run', name: asked.name, causes: [cause] } });
};

/** The pictures of the run that let `asked` be read: those `memo` keeps where they do, else those its place reports now. */
const listsFor = Effect.fnUntraced(function* (memo: ChangedMemo, { name, file, at }: ChangedFileInput) {
  const kept = Option.getOrUndefined(yield* Cache.getSuccess(memo, name));
  if (kept !== undefined) {
    if (gateFileAsked(kept.lists, file, at) === 'asked') return kept;
    yield* Cache.invalidateWhen(memo, name, (now) => now === kept);
  }
  return yield* Cache.get(memo, name);
});

/**
 * The bytes of the picture at the path `file` that a branch of the run `name` changed, as they are at the commit `at`, the one the branch
 * is measured from or the one it is at; or `unheard`, the place's words where it gave no answer in time, to be asked again. `NotFound` for
 * no such run, a run in folders, one with no branch to read, a picture no branch changed, a commit that is neither of the two of one that
 * did, one that can no longer be read, and a path with no file there, each told by its cause; `Invalid` for a file past `FILE_LIMIT`.
 */
export const CHANGED_FILE: Handled<{ file: Uint8Array } | { unheard: string }, ChangedFileInput> = {
  input: ChangedFileInput,
  handler: Effect.fnUntraced(function* (input: ChangedFileInput, kept) {
    const run = yield* runNamed(input.name);
    if (!isRepositoryRun(run)) return yield* Effect.fail(refusedAs('in-folders', input));
    const { lists, unknown, unheard } = yield* listsFor(kept?.changed ?? (yield* changedMemo()), input);
    const asked = gateFileAsked(lists, input.file, input.at);
    if (asked === 'asked') return yield* fileAtCommit(run, input);
    if (unheard && unknown !== undefined) return { unheard: unknown };
    return yield* Effect.fail(refusedAs(asked, input, unknown));
  }),
};
