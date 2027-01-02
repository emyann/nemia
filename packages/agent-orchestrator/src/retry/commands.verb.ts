/**
 * `nemia retry`, an entry of the command table: another try of a step asked for, or another round of a loop out of rounds (`--round`),
 * and the file the ask is written to.
 */
import { Effect, Schema } from 'effect';
import { type Actor, type Decided, RunRetry, RETRY_WORDS } from 'objects';
import { CallerGiven } from '../caller/caller.model.ts';
import { decidedInvalid, actorOf } from '../caller/index.ts';
import { givenAnswers, recheckAnswerRefusal, typedAnswers, typedOf, unansweredBy } from '../question/asked.verb.ts';
import { messageRefusal, type RetryHow } from './index.ts';
import { retryRun, takeBackTry } from './retry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { roundRun } from '../round/round.verb.ts';
import { budgetRefusal } from '../status/status.ts';
import { roundBudgetRefusal } from '../round/round.ts';
import { amountIn, commandLine, renamedValues, type Args } from '../command/command.ts';
import { checked, type Served } from '../command/entry.verb.ts';
import { writerText as textOf } from '../yours/yours.ts';
import { retryAtGate } from '../gate-files/answers.verb.ts';
import { takeBackAsk } from '../take-back/take-back.verb.ts';
import { retryRefusal as wordsRefusal } from 'objects';

/** What `nemia retry`'s how is read off: its parsed flags, or its typed input. */
type HowGiven = {
  readonly mode?: unknown;
  readonly model?: unknown;
  readonly message?: unknown;
  readonly budget?: unknown;
  readonly check?: unknown;
};

/** `nemia retry`'s how, off its arguments: its way, the model a fresh session runs on, the answer, the cap and the check to run again. */
function howOf({ mode, model, message, budget, check }: HowGiven) {
  return {
    mode: mode === 'fresh' || mode === 'recheck' ? mode : 'continue',
    ...(typeof model === 'string' ? { model } : {}),
    ...(typeof message === 'string' ? { message } : {}),
    ...(typeof budget === 'number' ? { budget } : {}),
    ...(typeof check === 'string' ? { check } : {}),
  } satisfies RetryHow;
}

/** The refusal of `nemia retry --round` given what another round does not take: answers, words, or a way to try a step. */
function roundRefusal(args: Args) {
  const line = commandLine(RETRY, args, { round: true, budget: amountIn(args, 'budget') });
  if (typedOf(args).length || textOf(args, 'message') !== undefined || textOf(args, 'model') !== undefined)
    return `nemia retry --round asks for another round of a loop, which takes no answers, words or model: ${line}. To try one step again with them, name it without --round: nemia retry <runId> <step> --message "<answer>".`;
  return null;
}

/** The refusal of `nemia retry` naming no step and no round: the step to try again, or `--round` for a loop's. */
function stepRefusal(args: Args) {
  if (textOf(args, 'step') !== undefined) return null;
  const runId = textOf(args, 'runId') ?? '<runId>';
  return `nemia retry takes the step to try again: nemia retry ${runId} <step>. For another round of a loop out of rounds, say --round: nemia retry ${runId} [<step>] --round.`;
}

/**
 * What `nemia retry` takes: the run and the step (none for a run's only loop, with `round`), and the ask as the api is sent it
 * (`objects`' `RunRetry`) — its way, a fresh session's model, the words, a raise of its cap, a person's `answers` by title and label, or
 * `round` — with `answer`, the `--answer`s typed at the command line by number and letter; and who asks (`caller`), which
 * the api hands and the ask keeps as its `actor` — none from the command line.
 */
export const RetryInput = Schema.Struct({
  runId: Schema.String,
  step: Schema.optionalKey(Schema.String),
  ...RunRetry.fields,
  answer: Schema.optionalKey(Schema.Array(Schema.String)),
  caller: Schema.optionalKey(CallerGiven),
});
export type RetryInput = typeof RetryInput.Type;

/** The refusal of `nemia retry`'s arguments, before anything is read (`RETRY.check`). */
const retryRefusal = (args: Args) =>
  args.round === true
    ? roundRefusal(args)
    : (stepRefusal(args) ??
      messageRefusal(howOf(args), commandLine(RETRY, args)) ??
      recheckAnswerRefusal(args, commandLine(RETRY, args)) ??
      budgetRefusal(howOf(args), commandLine(RETRY, args)));

/**
 * What a typed ask carries that the command line cannot say, refused before anything is read: a blank `model`, which `--model` refuses as
 * no name, a `model` beside a way that is not fresh (`--model` sets it), a person's `answers` on a recheck, which files no session to
 * read them, and a `check` on a try that is no recheck.
 */
function askRefusal({ mode, model, answers, check }: RetryInput) {
  const how = howOf({ mode });
  if (check !== undefined && how.mode !== 'recheck')
    return `\`check\` names the one refused check a recheck runs again, as \`nemia retry --recheck --check <name>\` does, so it goes with "mode": "recheck". This ask said "${how.mode}".`;
  if (model !== undefined && !model.trim())
    return '`model` is blank, and names no model to run the new session on. Name one, as `nemia retry --model <m>` does — "model": "<m>" — or leave it out for the model the step runs on.';
  if (model !== undefined && how.mode !== 'fresh')
    return `\`model\` names the model a new session runs on, as \`nemia retry --model <m>\` does, so it goes with "mode": "fresh" — "continue" continues a session on the model it has, and a recheck files no session. This ask said "${how.mode}".`;
  if (answers !== undefined && how.mode === 'recheck')
    return '`answers` are carried into the step\'s next try, as `nemia retry --message` carries an answer, and a recheck files no session to read them. Send them with "mode": "continue" or "fresh".';
  return null;
}

/** Whether the ask answers its step: a try that carries words or answers, and neither a round, a recheck nor a take-back. */
const answersStep = ({ off, round, mode, message, answers, answer }: RetryInput) =>
  off !== true && round !== true && mode !== 'recheck' && (message !== undefined || Boolean(answers?.length) || Boolean(answer?.length));

/**
 * `nemia retry --off`, and with `--round`: the try asked of the step, or the round asked of its loop, and not yet filed, taken back
 * (`takeBackAsk`), with who took it back (`actor`) where the caller was handed. What a take-back does not take is refused by objects'
 * words as typed (`retryRefusal`), and sent to the api the answers and a way that is not continue's are refused here.
 */
const takenBackOf = Effect.fnUntraced(function* (input: RetryInput) {
  const { runId, step, caller } = input;
  yield* checked(
    wordsRefusal({
      runId,
      ...(step === undefined ? {} : { step }),
      off: true,
      ...(input.round === true ? { round: true } : {}),
      ...(input.mode === undefined ? {} : { mode: input.mode }),
      ...(input.model === undefined ? {} : { model: input.model }),
      ...(input.check === undefined ? {} : { check: input.check }),
      ...(input.message === undefined ? {} : { message: input.message }),
      ...(input.budget === undefined ? {} : { budget: input.budget }),
      ...(input.answers?.length || input.answer?.length ? { answer: 'given' } : {}),
    }),
  );
  if (input.round === true) {
    const taken = yield* takeBackAsk(runId, 'round', step, caller);
    return {
      step: taken.step,
      round: taken.key.n,
      file: taken.file,
      takenBack: taken.takenBack,
      ...(taken.stray ? { stray: true as const } : {}),
    };
  }
  const taken = yield* takeBackTry(runId, step, caller);
  return {
    step: taken.step,
    try: taken.key.n,
    file: taken.file,
    takenBack: taken.takenBack,
    ...(taken.stray ? { stray: true as const } : {}),
  };
});

/**
 * `nemia retry`: another try of a step asked for, the next tick files it once, and the file the ask is written to; or, with `--round`,
 * another round of a loop out of rounds (what `nemia round` was, decision 7), its cap raised with `--budget`. A person's `answers` are
 * checked against the questions the step's current closeout asks and written as the try's message (`givenAnswers`), as `--answer`s are
 * (`typedAnswers`), and where none came the questions left are named (`unanswered`); a former spelling of the
 * way is taken as the one it now is, and `hint` names the one to send. Whose decision an answer was (`decided`), where its caller says, is
 * judged before anything is written (`decidedInvalid`) and kept on the ask.
 */
export const RETRY: Served<
  {
    try?: number;
    file: string;
    stopFirst?: boolean;
    step?: string;
    round?: number;
    budget?: number;
    hint?: string;
    takenBack?: { at: string; actor?: Actor };
    stray?: true;
    unanswered?: readonly string[];
    decided?: Decided;
  },
  RetryInput
> = {
  ...RETRY_WORDS,
  input: RetryInput,
  handler: Effect.fnUntraced(function* (input: RetryInput) {
    const home = yield* StoreRoot;
    const { answers, caller, decided, ...flags } = input;
    const actor = caller && actorOf(caller);
    yield* checked(retryRefusal(flags) ?? askRefusal(input));
    const { runId, step } = input;
    const unfit = decidedInvalid({ kind: 'Run', name: runId }, answersStep(input), caller, decided);
    if (unfit) return yield* unfit;
    if (input.off === true) return yield* takenBackOf(input);
    const { hint } = renamedValues('retry', input);
    const hinted = hint === undefined ? {} : { hint };
    if (input.round === true) {
      yield* checked(roundBudgetRefusal(runId, input.budget));
      const { ask, file } = yield* roundRun(runId, step, input.budget, actor);
      return { step: ask.step, round: ask.round, file, ...(ask.budget !== undefined ? { budget: ask.budget } : {}), ...hinted };
    }
    const at = step ?? '';
    const said = decided === undefined ? {} : { decided };
    const how = { ...howOf(input), ...said };
    const typed = input.answer ?? [];
    const message =
      answers !== undefined
        ? { message: (yield* givenAnswers(runId, at, answers, { note: how.message, home, actor })).message }
        : typed.length
          ? { message: (yield* typedAnswers(runId, at, typed, { note: how.message, actor })).message }
          : {};
    const left = yield* unansweredBy(runId, at, how.mode === 'recheck' ? 'recheck' : 'retry', 'message' in message).pipe(
      Effect.provideService(StoreRoot, home),
    );
    const back = yield* retryAtGate(runId, at, { ...how, ...message }, caller).pipe(Effect.provideService(StoreRoot, home));
    if (back !== undefined) return { step: back.to.step, try: back.to.try, file: back.file, stopFirst: false, ...said, ...left, ...hinted };
    const { ask, file, stopFirst } = yield* retryRun(runId, at, { ...how, ...message }, { stopBlocked: true, caller }).pipe(
      Effect.provideService(StoreRoot, home),
    );
    return { try: ask.try, file, stopFirst, ...said, ...left, ...hinted };
  }),
};
