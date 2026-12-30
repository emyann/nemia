/**
 * One file a gate asks a yes for, or was answered about, as it is at one of the two commits that list compared, which the api calls by
 * its name (`steps.gateFile`) and no command says: whether a list of the gate names it at that commit (`gateFileAsked`), then what the
 * run's place holds there (`fileAtCommit`), answered or refused in words of its own. A verb: it asks the place.
 */
import { Effect, Schema } from 'effect';
import type { GateFileAsked } from '../../contracts/gate-file-asked.contract.ts';
import { type Refusing, runNamed } from '../base-file/base-file.verb.ts';
import { fileAtCommit } from '../base-file/commit-file.verb.ts';
import type { Handled } from '../command/entry.verb.ts';
import { isRepositoryRun } from '../record/record.ts';
import { NotFound } from '../refusal/refusal.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { filesListsOf, gateFileAsked } from './gate-files.ts';

/** What a read of a gate's file takes: the run's id, the gated step, the file's path from its repository's root, and the commit. */
const GateFileInput = Schema.Struct({ name: Schema.String, step: Schema.String, file: Schema.String, at: Schema.String });
type GateFileInput = typeof GateFileInput.Type;

/** Each reason no list of the gate lets the file be read there, in its words. */
const REFUSING: {
  readonly [V in Exclude<GateFileAsked, 'asked'> | 'no-base']: (asked: GateFileInput) => Refusing;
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
};

/** The refusal of a read, as the client is answered it. */
const refusedAs = (reason: keyof typeof REFUSING, asked: GateFileInput) => {
  const { why, cause } = REFUSING[reason](asked);
  return new NotFound({ message: why, details: { kind: 'Run', name: asked.name, causes: [cause] } });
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
    return yield* fileAtCommit(run, { name, file, at });
  }),
};
