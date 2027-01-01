/**
 * A command node (`run:`): a node of the workflow's graph that runs a shell line as a workload of its own on the command harness, with no
 * agent session, and signs off with a closeout the run writes for it (`commandCloseout`) off its task's last attempt — its exit code, and
 * the answer file its script left (`WF_ANSWER`, kept by the runtime at exit as the attempt's `terminationMessage`), which the node's
 * `output:` schema reads as any closeout's output is read. Every node signs off with a closeout: the session's own, a script condition's
 * answer, a command's exit. Pure.
 */
import { attemptVerdict } from '../check/index.ts';
import { summaryLine, type Closeout } from '../closeout/index.ts';
import type { CommandLine, CommandPrinted, CommandSaid } from '../../contracts/command-said.contract.ts';
import { stepTaskId, tryOf, type Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { TERMINATION_MESSAGE_BYTES } from 'agent-runtime/vocabulary';

/** The file a command node writes its answer to, in its files folder: its typed fields, as one JSON object. */
export const COMMAND_ANSWER_FILE = 'command-answer.json';

/**
 * Whether a step is a command node: it has a `run:` line.
 * @param step The step read, or undefined where there is none.
 */
export const isCommandNode = (step: Pick<StepSpec, 'run'> | undefined): step is StepSpec & { run: string } => step?.run !== undefined;

/**
 * The bytes the runtime kept of a command node's answer where they reach its cap on a termination message (`TERMINATION_MESSAGE_BYTES`):
 * an answer cut there, which reads as no JSON object and leaves the node `unsigned`. Undefined where it kept less, or nothing. The
 * runtime cuts it as Kubernetes does, saying nothing, so it is told here, where the answer is read whole.
 * @param text The answer the runtime kept, or undefined where it kept none.
 */
export const answerCut = (text: string | undefined) => {
  const bytes = text === undefined ? 0 : new TextEncoder().encode(text).length;
  return bytes >= TERMINATION_MESSAGE_BYTES ? bytes : undefined;
};

/**
 * What `nemia get runs` notes beside an `unsigned` command node whose answer was cut (`answerCut`): the cap, the bytes kept, and the fix.
 * @param bytes The bytes the runtime kept of the answer.
 */
export const answerCutWords = (bytes: number) =>
  `its answer was cut at the runtime's ${TERMINATION_MESSAGE_BYTES}-byte cap (${bytes} bytes kept), so it reads as no JSON object: have its command answer in fewer bytes`;

/** The last attempt of a task the pass viewed, by its id: its exit, why it ended, and the answer its script left. */
type AttemptOf = (taskId: string) => { exitCode?: number | null; reason?: string | null; terminationMessage?: string } | undefined;

/**
 * The closeout a command node signs off with, off its current try's last attempt: `done` on exit 0, its output the answer its script wrote
 * (none where it wrote no file), and what it printed pointed at in its body; nothing on any other end — a non-zero exit reads `failed` and
 * one with no exit `stopped`, off its task's phase — nor on exit 0 with an answer that is not one JSON object, which reads `unsigned`:
 * one the runtime cut at its cap is said so beside the word (`answerCut`).
 * @param step The command node read.
 * @param run The run whose record holds the node's current task.
 * @param attemptOf The last attempt of each task the pass viewed (`attemptIn`).
 * @param answerOf The answer a script wrote, read from its text: its fields as one JSON object, or undefined where the text is no JSON
 *   object.
 */
export function commandCloseout(
  step: StepSpec & { run: string },
  run: Run,
  attemptOf: AttemptOf,
  answerOf: (text: string) => Readonly<Record<string, unknown>> | undefined,
) {
  const taskId = run.steps[step.name]?.taskId;
  if (!taskId || taskId !== stepTaskId(run, step.name, tryOf(run, step.name))) return undefined;
  return commandSignedOff(run.id, step.name, attemptOf(taskId), answerOf, undefined);
}

/**
 * Which words a command says it did (the contract `command-said.contract.ts` proves it): its answer's own words where it gives them, else
 * its exit and the last line it printed on the stream its exit reads first (stdout on a clean exit, stderr on a failure), the other where
 * that one is silent.
 * @param exit The exit code its try ended with.
 * @param own The words its answer gave (`ownWords`), or undefined where it gave none.
 * @param printed The last line it printed on each stream.
 */
export const commandSaid: CommandSaid = (exit, own, printed) => {
  if (own !== undefined && own !== '') return { by: 'answer', line: own };
  const first = exit === 0 ? printed.stdout : printed.stderr;
  const other = exit === 0 ? printed.stderr : printed.stdout;
  return { by: 'exit', exit, printed: first !== undefined && first !== '' ? first : other !== undefined && other !== '' ? other : null };
};

/**
 * What a command said as the one line of its closeout's summary: its answer's own words, or `exit <code>` and, where it printed a line,
 * `: <that line>`; cut to a line (`summaryLine`).
 * @param line What the command said (`commandSaid`).
 */
export const commandWords = (line: CommandLine) =>
  summaryLine(line.by === 'answer' ? line.line : line.printed === null ? `exit ${line.exit}` : `exit ${line.exit}: ${line.printed}`);

/** The `summary` string an answer gives as its own words, cut to a line; undefined where it gives none. */
const ownWords = (answer: Readonly<Record<string, unknown>> | undefined) => {
  const given = answer?.summary;
  return typeof given === 'string' ? summaryLine(given) : undefined;
};

/**
 * The closeout a command try signed off with, off the last attempt of its task, whichever try it was: `commandCloseout`'s judgement of its
 * current try without the check that it is the current one.
 * @param runId The run's id, which its body names with the step to say where what it printed is read.
 * @param step The command node's name.
 * @param attempt The task's last attempt on the turn.
 * @param answerOf The answer a script wrote, read from its text (`commandCloseout`).
 * @param printed What it printed last on each stream, where that was read; the pass reads none.
 */
export function commandSignedOff(
  runId: string,
  step: string,
  attempt: ReturnType<AttemptOf>,
  answerOf: (text: string) => Readonly<Record<string, unknown>> | undefined,
  printed: CommandPrinted | undefined,
) {
  if (attemptVerdict(attempt) !== 0) return undefined;
  const text = attempt?.terminationMessage;
  const blank = text === undefined || text.trim() === '';
  const answer = blank ? undefined : answerOf(text);
  if (!blank && answer === undefined) return undefined;
  const output = answer === undefined ? undefined : { ...answer };
  const closeout: Closeout = {
    outcome: 'done',
    summary: commandWords(commandSaid(0, ownWords(answer), printed ?? { stdout: undefined, stderr: undefined })),
    body: `What its latest try printed, stdout and stderr: \`nemia logs ${runId} ${step}\`.`,
    artifacts: [],
    ...(output === undefined || Object.keys(output).length === 0 ? {} : { output }),
  };
  return closeout;
}
