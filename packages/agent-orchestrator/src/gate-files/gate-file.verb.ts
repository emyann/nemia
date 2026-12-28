/**
 * One file a gate asks a yes for, or was answered about, as it is at one of the two commits that list compared, which the api calls by
 * its name (`steps.gateFile`) and no command says: whether a list of the gate names it at that commit (`gateFileAsked`), then what the
 * run's place holds there (`baseFileVerdict`), answered or refused in words of its own. A verb: it asks the place.
 */
import { ByteSize, Effect, Schema } from 'effect';
import { FILE_LIMIT } from 'objects';
import type { BaseFileVerdict } from '../../contracts/base-file.contract.ts';
import type { GateFileAsked } from '../../contracts/gate-file-asked.contract.ts';
import { baseFileVerdict } from '../base-file/base-file.ts';
import { MOST, type Refusing, runNamed, seenIn } from '../base-file/base-file.verb.ts';
import type { Handled } from '../command/entry.verb.ts';
import { PlaceService } from '../place/place.store.ts';
import { isRepositoryRun } from '../record/record.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { filesListsOf, gateFileAsked } from './gate-files.ts';

/** What a read of a gate's file takes: the run's id, the gated step, the file's path from its repository's root, and the commit. */
const GateFileInput = Schema.Struct({ name: Schema.String, step: Schema.String, file: Schema.String, at: Schema.String });
type GateFileInput = typeof GateFileInput.Type;

/** Each reason a file is not served, in its words: `said` the place's own where it gave any. */
const REFUSING: {
  readonly [V in Exclude<GateFileAsked | BaseFileVerdict, 'asked' | 'served' | 'unheard'>]: (
    asked: GateFileInput,
    said?: string,
  ) => Refusing;
} = {
  unread: ({ name, step }) => ({
    why: `The gate of step '${step}' of run '${name}' has no files read. GET /api/runs/${name} gives the step's \`gate.files\`, whose \`message\` says why: ask again once it lists them.`,
    cause: { reason: 'FieldValueRequired', field: 'params.step' },
  }),
  unlisted: ({ name, step, file }) => ({
    why: `The gate of step '${step}' of run '${name}' does not list '${file}', and no answer it was given names it. GET /api/runs/${name} gives the files it lists, under the step's \`gate.files\`, and GET /api/runs/${name}/steps/${step} those answered, under each try's \`filesAnswered\`.`,
    cause: { reason: 'FieldValueNotFound', field: 'params.file' },
  }),
  moved: ({ name, step, at }) => ({
    why: `The gate of step '${step}' of run '${name}' read no list that names this file at '${at}': the branch may have moved with no answer given there. Read the run again, GET /api/runs/${name}, or its answers, GET /api/runs/${name}/steps/${step}, and ask at the \`before\` or the \`after\` given.`,
    cause: { reason: 'FieldValueInvalid', field: 'query.at' },
  }),
  'no-base': ({ name }) => ({
    why: `Run '${name}' works in folders, not in a repository, so no gate of it lists a file. GET /api/runs/${name} gives the \`url\` of each file its steps' folders hold.`,
    cause: { reason: 'FieldValueRequired', field: 'spec.baseRef' },
  }),
  'base-unreadable': ({ name, at }, said) => ({
    why: `The commit ${at} can no longer be read in the repository of run '${name}'${said === undefined ? '' : ` (${said})`}: bring it back there, then ask again.`,
    cause: { reason: 'FieldValueNotFound', field: 'query.at' },
  }),
  absent: ({ file, at }) => ({
    why: `There is no file '${file}' at ${at}: a file the branch added has none before, and one it removed has none after. Ask at the address the gate's list gives.`,
    cause: { reason: 'FieldValueNotFound', field: 'params.file' },
  }),
  'not-a-file': ({ file, at }) => ({
    why: `'${file}' is no file at ${at}: it is a directory, a link or a repository of its own, and none is followed. Look at it in the repository itself.`,
    cause: { reason: 'FieldValueNotSupported', field: 'params.file' },
  }),
  'too-large': ({ file, at }) => ({
    why: `'${file}' at ${at} is larger than the ${ByteSize.format(FILE_LIMIT)} a read serves: read it in the repository itself.`,
    cause: { reason: 'FieldValueInvalid', field: 'params.file' },
  }),
};

/** The refusal of a read, as the client is answered it. */
const refusedAs = (reason: keyof typeof REFUSING, asked: GateFileInput, said?: string) => {
  const { why, cause } = REFUSING[reason](asked, said);
  const details = { kind: 'Run', name: asked.name, causes: [cause] } as const;
  return reason === 'too-large' ? new Invalid({ message: why, details }) : new NotFound({ message: why, details });
};

/**
 * The bytes of the file at the path `file` that the gate of `step` lists, or was answered about, as they are at the commit `at`; or
 * `unheard`, the place's words where it gave no answer in time, to be asked again. `NotFound` for no such run or step, a gate whose files
 * are not read, a file no list of it names, a commit that is neither of the two of such a list, one that can no longer be read, and a
 * path with no file there, each told by its cause; `Invalid` for a file past `FILE_LIMIT`.
 */
export const GATE_FILE: Handled<{ file: Uint8Array } | { unheard: string }, GateFileInput> = {
  input: GateFileInput,
  handler: Effect.fnUntraced(function* (input: GateFileInput) {
    const { name, step, file, at } = input;
    const run = yield* runNamed(name);
    const asked = gateFileAsked(filesListsOf(run.steps[step], approvalOf(run, step)), file, at);
    if (asked !== 'asked') return yield* Effect.fail(refusedAs(asked, input));
    if (!isRepositoryRun(run)) return yield* Effect.fail(refusedAs('no-base', input));
    const seen = seenIn(yield* (yield* PlaceService).ask('read', { repo: run.repo, at: [at], paths: [file], most: MOST }), at, file);
    const verdict = baseFileVerdict(seen.looked, MOST);
    if (verdict === 'unheard') return { unheard: seen.said ?? 'its place gave no answer' };
    if (verdict !== 'served') return yield* Effect.fail(refusedAs(verdict, input, seen.said));
    if (seen.at?.kind === 'file' && seen.at.bytes !== null) return { file: seen.at.bytes };
    return yield* Effect.die(new Error(`the place read '${file}' at ${at} for run '${name}' and gave no bytes of it`));
  }),
};
