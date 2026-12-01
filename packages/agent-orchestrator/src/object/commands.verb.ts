/**
 * The run object's reads at the command line, entries of the command table: what a step's check printed (`nemia check-output`) and `nemia
 * logs`
 * (a step's session output); and the run's record, read as `nemia record` prints it.
 */
import { RunId } from '../record/record.model.ts';
import { Effect, Schema } from 'effect';
import { CHECK_OUTPUT_WORDS, type CheckOutput, LOGS_WORDS, OUTPUT_STREAMS } from 'objects';
import { EngineService, asked } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { stepCheckOutput } from '../check-output/check-output.verb.ts';
import type { Run } from '../record/record.ts';
import type { Served } from '../command/entry.verb.ts';

/** The record as `nemia record` prints it: its brief cut at 120 characters and each frozen step's body at 60. */
const rawOf = (run: Run) => {
  const workflow = run.workflow?.map(({ body, ...keys }) => ({ ...keys, body: `${body.slice(0, 60)}…` }));
  return { ...run, brief: `${run.brief.slice(0, 120)}…`, workflow };
};

/**
 * The run `runId`'s record as `nemia record` prints it (`rawOf`): its brief cut at 120 characters and each frozen step's body at 60. The
 * api serves it as the record read's `record` part, `GET /api/runs/:name/record`.
 * @param runId The run's id.
 */
export const recordOf = (runId: string) =>
  Effect.map(
    Effect.flatMap(RunDoor, (door) => door.runs.read(RunId.read(runId))),
    rawOf,
  );

/** What a read of a run's step takes: the run's id and the step's name, as the CLI's positionals and the api's path name them. */
export const StepInput = Schema.Struct({ runId: Schema.String, step: Schema.String });
export type StepInput = typeof StepInput.Type;

/**
 * What `nemia check-output` takes: the step's, the try's number (none for its latest), the stream (stdout where none), the page — the line
 * to read on from and how many lines, or the last lines — and the text the lines answered contain.
 */
export const CheckOutputInput = Schema.Struct({
  ...StepInput.fields,
  try: Schema.optionalKey(Schema.String),
  stream: Schema.optionalKey(Schema.Literals(OUTPUT_STREAMS)),
  from: Schema.optionalKey(Schema.String),
  before: Schema.optionalKey(Schema.String),
  limit: Schema.optionalKey(Schema.String),
  last: Schema.optionalKey(Schema.String),
  match: Schema.optionalKey(Schema.String),
  check: Schema.optionalKey(Schema.String),
});
export type CheckOutputInput = typeof CheckOutputInput.Type;

/**
 * `nemia check-output <run> <step> [--try n]`, whose words the client holds (`objects`' `CHECK_OUTPUT_WORDS`): a page of what a try's
 * check printed, its latest try's by default (`CheckOutput`, `stepCheckOutput`); the api's `steps` group serves it (`checkOutput`),
 * calling this handler.
 */
export const CHECK_OUTPUT: Served<CheckOutput, CheckOutputInput> = {
  ...CHECK_OUTPUT_WORDS,
  input: CheckOutputInput,
  handler: ({ runId, step, try: n, ...ask }) => stepCheckOutput(runId, step, n, ask),
};

/**
 * `nemia logs`: the session output of a step's current task, read from the engine whole, or nothing for a step with no task filed — one not
 * run yet, or one the run does not have. The api's `steps` group serves its end (`log`), calling this handler.
 */
export const LOGS: Served<{ taskId?: string; output?: string }, StepInput> = {
  ...LOGS_WORDS,
  input: StepInput,
  handler: Effect.fnUntraced(function* ({ runId, step }: StepInput) {
    const e = yield* EngineService;
    const taskId = (yield* (yield* RunDoor).runs.read(RunId.read(runId))).steps[step]?.taskId;
    return taskId ? { taskId, output: yield* asked('logs', e.logs(taskId)) } : {};
  }),
};
