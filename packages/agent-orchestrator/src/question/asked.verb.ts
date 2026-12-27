/**
 * The questions a step asks now, read off its current closeout and its frozen step (`askedNow`), for the board's answers and the
 * terminal's alike, and those an act on it leaves (`unansweredBy`); and the words a person's `--answer`s at the terminal become
 * (`typedAnswers`), through the same refusal and the same words the board's answers go through. Programs over `EngineService`, run by a
 * caller with `runWith`. Beside them, the values `nemia retry` and `nemia approve` were typed as `--answer` (`typedOf`).
 */
import { Effect } from 'effect';
import { actorWords, OWNER_USER, type Actor } from 'objects';
import type { Args } from '../command/command.ts';
import { EngineService, asked, type TaskView } from '../runtime-client.ts';
import type { StepSpec } from '../step/step.ts';
import type { Run } from '../record/record.ts';
import { Invalid } from '../refusal/refusal.ts';
import { judgedSteps, stepsJudged, workflowsOf } from '../summary/reads.verb.ts';
import { closeoutOf } from '../views/views.verb.ts';
import type { StepAct } from '../../contracts/left-unanswered.contract.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import {
  answerRefusal,
  answersInOrder,
  answerText,
  approvedAnswerText,
  askedQuestions,
  leftUnanswered,
  numberedAnswers,
  type Answer,
  type Question,
} from './index.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { StoreRoot } from '../config/root.store.ts';

/** Who answered at the terminal, in-process: the person, and where. */
const AT_THE_TERMINAL = `${actorWords({ kind: 'user', user: OWNER_USER })}, at the terminal`;

/** How a person says what they mean to a step that asks no questions, at the terminal. */
const INSTEAD = 'with --message "<words>", without --answer';

/**
 * What `step`'s current closeout asks, field by field in the order its step's fields ask them (`askedQuestions`): none where it asks none,
 * or has not signed off. The step is read as it was frozen on the run, or from its workflow folder under `home`.
 */
const askedNow = Effect.fn('askedNow')(function* (home: string, run: Run, step: string) {
  const e = yield* EngineService;
  const taskId = run.steps[step]?.taskId;
  const views = new Map<string, TaskView>();
  if (taskId) views.set(taskId, yield* asked('view', e.view(taskId)));
  const folder = run.stepsFiles === undefined ? (yield* workflowsOf(run, home)).steps : null;
  const frozen = judgedSteps(run, yield* stepsJudged(run, folder)).find((s) => s.name === step);
  return askedQuestions(frozen, closeoutOf(views, run, step));
});

/** What an act on a step that asks `asked` leaves without an answer (`leftUnanswered`), as the act answers it: absent where none. */
const leftOf = (run: Run, step: string, act: Exclude<StepAct, 'approve'>, asked: ReturnType<typeof askedQuestions>) => {
  const titles = asked.flatMap((one) => one.questions.map((q) => q.title));
  const left = leftUnanswered(act, titles, approvalOf(run, step) !== undefined);
  return left.kind === 'none' ? {} : { unanswered: left.titles };
};

/**
 * The titles of the questions a loop ended as it stands leaves without an answer, in the order asked, off what ending it has already read.
 * @param run The run.
 * @param step The loop's step.
 * @param steps The run's steps, as they were read.
 * @param views The engine's views of the run's tasks, by task id.
 */
export const unansweredAtEnd = (run: Run, step: string, steps: readonly StepSpec[], views: ReadonlyMap<string, TaskView>) =>
  leftOf(
    run,
    step,
    'endLoop',
    askedQuestions(
      steps.find((s) => s.name === step),
      closeoutOf(views, run, step),
    ),
  );

/**
 * The titles of the questions a step asks now that an act on it leaves without an answer (`leftUnanswered`), in the order asked: none
 * where answers came with it, where an approval of its current try stands, and of a run or a step that is not there, which the act
 * refuses itself. Read before the act is written, since the next pass may move the step past the try that asked.
 * @param runId The run's id.
 * @param step The step acted on.
 * @param act What is done with it: another try, its work sent back, or its check run again.
 * @param answered Whether answers came with the act.
 */
export const unansweredBy = Effect.fn('unansweredBy')(function* (
  runId: string,
  step: string,
  act: Exclude<StepAct, 'approve' | 'endLoop'>,
  answered = false,
) {
  const { runs } = yield* RunDoor;
  if (answered || !(yield* runs.exists(RunId.read(runId)))) return {};
  const run = yield* runs.read(RunId.read(runId));
  if (run.steps[step] === undefined) return {};
  return leftOf(run, step, act, yield* askedNow(yield* StoreRoot, run, step));
});

/** What a person's answers come to: the words a session or the steps after a gate read, and the answers and the note as data. */
export type AnswersSaid = { readonly message: string; readonly answers: readonly Answer[]; readonly note?: string };

/** The answers and the note as data beside `message`, the words they became: the note trimmed, and left out where blank. */
const saidWith = (message: string, questions: readonly Question[], answers: readonly Answer[], note: string | undefined) => {
  const words = note?.trim();
  return { message, answers: answersInOrder(questions, answers), ...(words ? { note: words } : {}) } satisfies AnswersSaid;
};

/**
 * What `typed`, a person's `--answer`s to the questions `step` of run `runId` asks now, come to (`AnswersSaid`), `note` their note: the
 * answers as data, and their words, the try's message (`answerText`), or with `approval` the approval's words (`approvedAnswerText`), each
 * saying who gave them (`actor`, the caller where it is known) or, for answers typed in-process, that they were given at the terminal.
 * Fails `Invalid` with why they cannot be: a value `numberedAnswers` cannot resolve, or answers `answerRefusal` refuses — a step that asks
 * none now among them.
 */
export const typedAnswers = Effect.fn('typedAnswers')(function* (
  runId: string,
  step: string,
  typed: readonly string[],
  { note, approval = false, actor }: { note?: string; approval?: boolean; actor?: Actor | undefined } = {},
) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const questions = (yield* askedNow(yield* StoreRoot, run, step)).flatMap((a) => a.questions);
  const answers = numberedAnswers(questions, typed, `nemia decide ${runId}`);
  const wrong = Array.isArray(answers) ? answerRefusal(questions, answers, INSTEAD) : answers.error;
  if (wrong !== null || !Array.isArray(answers))
    return yield* Effect.fail(
      new Invalid({
        message: wrong ?? '',
        details: { kind: 'Run', name: runId, causes: [{ reason: 'FieldValueInvalid', field: 'payload.answers' }] },
      }),
    );
  const by = actor === undefined ? AT_THE_TERMINAL : actorWords(actor);
  const message = approval ? approvedAnswerText(step, questions, answers, note, by) : answerText(questions, answers, note, by);
  return saidWith(message, questions, answers, note);
});

/**
 * What `answers`, a person's answers to the questions `step` of run `runId` asks now as the board sends them (by title and label), come to
 * (`AnswersSaid`), `note` their note: the answers as data, and their words, the try's message (`answerText`), or with `approval` the
 * approval's words (`approvedAnswerText`), each saying who gave them (`actor`, the caller where it is known; else the person, on the
 * board). Fails `Invalid` where they do not fit the questions the step's current closeout asks (`answerRefusal`) — a step that asks none
 * now among them, as one whose closeout moved on since the page was read. The step is read from its workflow folder under `home` where the
 * run froze none.
 */
export const givenAnswers = Effect.fn('givenAnswers')(function* (
  runId: string,
  step: string,
  answers: readonly Answer[],
  {
    note,
    approval = false,
    home,
    actor,
  }: { note?: string | undefined; approval?: boolean; home?: string | undefined; actor?: Actor | undefined } = {},
) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(runId));
  const questions = (yield* askedNow(home ?? (yield* StoreRoot), run, step)).flatMap((a) => a.questions);
  const wrong = answerRefusal(questions, answers);
  if (wrong !== null)
    return yield* Effect.fail(
      new Invalid({
        message: wrong,
        details: { kind: 'Run', name: runId, causes: [{ reason: 'FieldValueInvalid', field: 'payload.answers' }] },
      }),
    );
  const by = actor === undefined ? undefined : actorWords(actor);
  const message = approval ? approvedAnswerText(step, questions, answers, note, by) : answerText(questions, answers, note, by);
  return saidWith(message, questions, answers, note);
});

/**
 * The `--answer` values typed, in the order given: none where none were.
 * @param args The command line's parsed arguments.
 */
export const typedOf = (args: Args) => {
  const value = args.answer;
  return (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []) satisfies readonly string[] as readonly string[];
};

/**
 * The refusal of `--answer` beside `--recheck`, which files no session to read the answers, or null.
 * @param args The command line's parsed arguments.
 * @param command The command as typed, which the refusal's fixes repeat.
 */
export const recheckAnswerRefusal = (args: Args, command: string) =>
  args.mode === 'recheck' && typedOf(args).length
    ? `--answer carries your answers into the try's brief, and --recheck files no session to read them — it runs the check again, and nothing else. Recheck without answers (${command} --recheck), or give them to a session: ${command} --answer <n>=<letter>.`
    : null;
