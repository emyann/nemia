/**
 * A script condition's answer file, decoded, and what its task said (`scriptRead`, `scriptCloseouts`): the text the runtime kept of the
 * file at exit (the attempt's `terminationMessage`) read strictly as the design's answer, `{ route, why?, evidence? }` or
 * `{ unsure, evidence? }`, before `scriptRoute` reads it. Fields it does not name are ignored.
 */
import { Ajv, type ValidateFunction } from 'ajv';
import { Result, Schema } from 'effect';
import { attemptVerdict } from '../check/index.ts';
import { summaryLine, type Closeout } from '../closeout/index.ts';
import { stepTaskId, tryOf, type Run } from '../record/record.ts';
import { routeWords, type StepSpec } from '../step/step.ts';
import { scriptRoute, type ScriptAnswer } from '../route/index.ts';
import { commandCloseout, isCommandNode } from '../command-node/index.ts';

/** A task's last attempt, as far as a script condition reads it: its exit and the answer file the runtime kept. */
export type AttemptOf = (taskId: string) => { exitCode?: number | null; reason?: string | null; terminationMessage?: string } | undefined;

const CommandAnswer = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));

const ajv = new Ajv({ strict: false });

const validators = new WeakMap<object, ValidateFunction>();

/** The validator of an `output:` schema, compiled once for the schema the step was read with. */
const validatorOf = (schema: object) => {
  const known = validators.get(schema);
  if (known) return known;
  const compiled = ajv.compile(schema);
  validators.set(schema, compiled);
  return compiled;
};

/**
 * The reader of a command node's answer: its fields as one JSON object that the node's `output:` schema accepts, as a session's structured
 * output is held to it; undefined where its text is no JSON object or the schema refuses it, which leaves the node unsigned.
 * @param step The command node, whose `output:` schema the answer is held to where it declares one.
 */
export const commandAnswer = (step: StepSpec) => (text: string) => {
  const answer = Result.getOrUndefined(Schema.decodeUnknownResult(CommandAnswer)(text));
  if (answer === undefined || step.output === undefined) return answer;
  return validatorOf(step.output.schema)(answer) ? answer : undefined;
};

/**
 * The last attempt of each task the pass viewed.
 * @param views The views of the tasks the pass viewed, by task id: their attempts.
 */
export const attemptIn = (views: ReadonlyMap<string, { state: { attempts: readonly NonNullable<ReturnType<AttemptOf>>[] } }>) =>
  ((taskId) => views.get(taskId)?.state.attempts.at(-1)) satisfies AttemptOf;

/**
 * A condition whose eval is a script.
 * @param step The step read, or undefined where there is none.
 */
export const isScript = (step: StepSpec | undefined): step is StepSpec & { routes: Record<string, string[]> } =>
  step?.routes !== undefined && step.route?.kind === 'script';

const AnswerSchema = Schema.Struct({
  route: Schema.optional(Schema.String.check(Schema.isNonEmpty())),
  why: Schema.optional(Schema.String),
  unsure: Schema.optional(Schema.String.check(Schema.isNonEmpty())),
  evidence: Schema.optional(Schema.Unknown),
});

/**
 * The answer a script left, or undefined where it left none the run can use: no text, text that is not one JSON object, an answer with
 * both `route` and `unsure` or with neither, or a field of the wrong type.
 * @param text The text of the script's answer file, or undefined where it left none.
 */
export function scriptAnswerOf(text: string | undefined) {
  if (text === undefined) return undefined;
  const decoded = Schema.decodeUnknownResult(Schema.fromJsonString(AnswerSchema))(text);
  if (Result.isFailure(decoded)) return undefined;
  const { route, why, unsure } = decoded.success;
  if (route !== undefined && unsure === undefined)
    return { kind: 'route', route, ...(why === undefined ? {} : { why }) } satisfies ScriptAnswer | undefined;
  if (unsure !== undefined && route === undefined) return { kind: 'unsure', unsure } satisfies ScriptAnswer | undefined;
  return undefined;
}

/**
 * What a script condition's task said, off its last attempt: its exit verdict and its answer file, decoded (`scriptRoute`).
 * @param step The condition read.
 * @param run The run whose record holds the condition's current task.
 * @param attemptOf The last attempt of each task the pass viewed (`attemptIn`).
 */
export function scriptRead(step: StepSpec, run: Run, attemptOf: AttemptOf) {
  const taskId = run.steps[step.name]?.taskId;
  if (!isScript(step) || !taskId || taskId !== stepTaskId(run, step.name, tryOf(run, step.name))) return undefined;
  const attempt = attemptOf(taskId);
  return scriptRoute(attemptVerdict(attempt), scriptAnswerOf(attempt?.terminationMessage), routeWords(step));
}

/**
 * The pass's closeouts, with each command node's exit read as its closeout (`commandCloseout`), and each script condition's answer read
 * as its closeout: a route as a `done` one whose output is the route, an
 * unsure answer as a `blocked` one that needs its words, so the step reads as one that signed so (`unverified`, `blocked`). Every other
 * read (no answer, an undeclared route, a failed or stopped script) leaves it none, and its task's phase says the rest.
 * @param steps The workflow's steps: which of them are script conditions.
 * @param attemptOf The last attempt of each task the pass viewed (`attemptIn`).
 * @param run The run whose record holds each condition's current task.
 * @param closeoutOf How each step signed off as the pass read it, or undefined where it has not: what every other step reads.
 */
export const scriptCloseouts =
  (steps: readonly StepSpec[], attemptOf: AttemptOf, run: Run, closeoutOf: (step: string) => Closeout | undefined) => (name: string) => {
    const step = steps.find((s) => s.name === name);
    if (isCommandNode(step)) return commandCloseout(step, run, attemptOf, commandAnswer(step)) satisfies Closeout | undefined;
    if (!isScript(step)) return closeoutOf(name) satisfies Closeout | undefined;
    const read = scriptRead(step, run, attemptOf);
    if (read?.kind === 'route')
      return { outcome: 'done', summary: `route ${read.route}`, artifacts: [], output: { route: read.route } } satisfies
        | Closeout
        | undefined;
    if (read?.kind === 'blocked')
      return { outcome: 'blocked', summary: summaryLine(read.unsure), artifacts: [], needs: read.unsure } satisfies Closeout | undefined;
    return undefined;
  };
