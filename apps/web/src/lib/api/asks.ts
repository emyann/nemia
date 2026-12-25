/**
 * What a person asks of a run from the board — a try, a round, an approval (a gate's, or a loop's as it stands), words to a session —
 * each a named action of the run in its namespace (`runs.retry`, `runs.approve`, `runs.say` of the objects' client), the namespace its
 * factory's, `default` for a run of none (`namespaceOf`).
 */

import { Schema } from 'effect';
import { RunConditionWritten, RunRefreshed, type RetryMode, type RunApprove, type RunStepStatus } from 'objects';
import { decoded } from './read.ts';
import { call, runs, write } from './objects.ts';

/**
 * Words a person said to a step's running session, when, to which attempt of its task, and the last event of the session's transcript
 * before they were handed over (`after`): `objects`' own, off a step's status.
 */
export type Said = RunStepStatus['said'][number];

/** A person's answer to one question a step asks, by its title — the labels they chose, and words of their own: `objects`' own. */
export type QuestionAnswer = NonNullable<RunApprove['answers']>[number];

/**
 * How the CLI's `retry` tries a step again (`objects`' `RetryMode`): continue its session, a new one, or its check run again and no
 * session.
 */
export type { RetryMode } from 'objects';

/**
 * What an ask of a try must answer of `RunAsked`, which keeps each key optional since a try's ask and a round's answer different ones: the
 * try asked for, its ask file, and whether the tick stops the step's blocked session first.
 */
const AskedTrySchema = Schema.Struct({ try: Schema.Number, file: Schema.String, stopFirst: Schema.Boolean });

/** What an ask of a round must answer of `RunAsked`: the looping step, the round asked for, and its ask file. */
const AskedRoundSchema = Schema.Struct({ step: Schema.String, round: Schema.Number, file: Schema.String });

/** The route an ask of `step` of the run `runId` is sent to, as an answer it does not read names it. */
const retryRoute = (namespace: string, runId: string, step: string) =>
  `POST /api/namespaces/${encodeURIComponent(namespace)}/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(step)}/retry`;

const TRY_MAY = "The ask may be written: look at the step's note on the run's page before asking again.";
const ROUND_MAY = "The ask may be written: look at the looping step's note on the run's page before asking again.";

/**
 * Ask for another try of a step, as the CLI's `retry` does: the api calls the package's `retry()`, which writes the ask and nothing else,
 * and the next tick files the try. Resolves with the try asked for, its ask file, and the package's `stopFirst` — the tick stops the step's
 * blocked session before it files the try; rejects with the api's refusal in full — the package's words for a message or a budget that
 * cannot ride on the ask, a step that may not be tried again that way, or a budget not above what its tries have cost — or the api's own
 * about the request; and an answer the board does not read, saying the ask may be written. `budget` is `--budget`: the cap a step over its
 * budget, or ended at it, is raised to. `answers` are a person's to the questions the step's closeout asks: the api refuses those that do
 * not fit, and writes the rest as the try's message.
 *
 * Sent as `application/json`, which the api requires of it, as of a start.
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step to try again.
 * @param how How it is tried: the mode, a model, words for the try, the budget raised to in dollars, and the answers to its questions.
 */
export async function askTry(
  namespace: string,
  runId: string,
  step: string,
  how: { mode: RetryMode; model?: string; message?: string; budget?: number; check?: string; answers?: readonly QuestionAnswer[] },
) {
  const asked = await runs.retry(namespace, runId, step, how, TRY_MAY);
  return decoded(retryRoute(namespace, runId, step), AskedTrySchema, asked, TRY_MAY);
}

/**
 * Ask for another round of the loop `step` closes, as the CLI's `retry --round` does — `POST …/retry` with `"round": true` — past a
 * cap, with `budget`, `--budget`: the api calls the package's `round()`, which writes the ask and nothing else, and the next tick files
 * the round. Resolves with the looping step, the round asked for, and its ask file; rejects with the api's refusal in full — the
 * package's words for a round the loop may not go, or a budget not above what its steps have cost — or the api's own about the request;
 * and an answer the board does not read, saying the ask may be written.
 *
 * Sent as `application/json`, which the api requires of it, as of a try.
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step that closes the loop.
 * @param how The budget the loop's cap is raised to, in dollars, or none.
 */
export async function askRound(namespace: string, runId: string, step: string, how: { budget?: number }) {
  const asked = await runs.retry(namespace, runId, step, { mode: 'continue', round: true, ...how }, ROUND_MAY);
  return decoded(retryRoute(namespace, runId, step), AskedRoundSchema, asked, ROUND_MAY);
}

/**
 * Send a run's work back to the loop `step` closes, as the CLI's `refresh --base --message` does: the loop's first step brings its base in
 * and fixes what `message` says, on the same round, and every step after it goes again. Resolves with the ask, which the next tick files;
 * rejects with the api's refusal in full, or, for an answer the board does not read, saying the ask may be written.
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step that closes the loop.
 * @param message What the work is sent back for.
 */
export const askSendBack = (namespace: string, runId: string, step: string, message: string) =>
  call(
    (c) => c.runs.refresh({ params: { namespace, name: runId }, payload: { base: true, step, message } }),
    write(RunRefreshed, ROUND_MAY),
  );

/**
 * Approve a step waiting at its gate, as the CLI's `approve` does — with `message`, `--message`, the words every step after the gate is
 * handed: the api calls the package's `approve()`, which writes the approval and nothing else, and the next tick files what waits on the
 * step. Resolves with the try approved, when, the words and the approval's file; rejects with the api's refusal in full — the package's
 * words for a step that may not be approved, or for empty words — or the api's own about the request; and an answer the board does not
 * read, saying the approval may be written.
 *
 * With `answers`, a person's answers to the questions the step asks at its gate: the api checks them against what the step asks now and
 * writes them, `message` their note, as the approval's words — or refuses them, and nothing is approved.
 *
 * With `budgets`, the caps a person set at the gate for the later steps the gated step proposed budgets for — only the rows changed
 * from the proposal, each `{ step, usd }`: the api hands them to the package's `approve()`, which writes the proposal's caps with these
 * over them into the approval, or refuses one, and nothing is approved. Left out where the person changed none.
 *
 * With `files`, an answer to each file the gate asks about, at the content it was seen at: a declined one approves nothing and sends the
 * work back, and `sentBack` says to which step and try.
 *
 * On a loop out of rounds it takes the loop's work as it stands, as the CLI's `approve` of a loop does: `message` is then required, why
 * the work is good enough with its findings open, and the package refuses it missing or empty.
 *
 * Sent as `application/json`, which the api requires of it, as of an ask. Sending the step back is an ask for a try with words (`askTry`).
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step waiting at its gate, or the loop's step out of rounds.
 * @param how The approval's words, the answers to the step's questions, the caps changed at the gate, and the answers to its files.
 */
export const approveStep = (
  namespace: string,
  runId: string,
  step: string,
  how: {
    message?: string;
    answers?: readonly QuestionAnswer[];
    budgets?: readonly { step: string; usd: number }[];
    declined?: readonly { node: string; name: string }[];
    accepted?: readonly { node: string; name: string }[];
    files?: RunApprove['files'];
  },
) =>
  runs
    .approve(namespace, runId, step, how, "The approval may be written: look at the step on the run's page before approving again.")
    .then(({ try: n, at, message, file, sentBack }) => ({ try: n, at, message, file, ...(sentBack === undefined ? {} : { sentBack }) }));

/**
 * Say that a thing a step asks a person to do is done, or open it again, as the CLI's `condition` does (`PUT …/conditions/:ask`): the api
 * writes it for the try the step is on, with who and when, and takes it from a person alone. Resolves with the condition as it stands;
 * rejects with the api's refusal in full, or an answer the board does not read, saying it may be written. It is no part of an approval.
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step that asks it.
 * @param ask The ask's name.
 * @param how The try the step is on, and whether the thing is done.
 */
export const tickAsk = (namespace: string, runId: string, step: string, ask: string, how: { try: number; done: boolean }) =>
  call(
    (c) =>
      c.runs.condition({
        params: { namespace, name: runId, step, condition: ask },
        payload: { status: how.done ? 'True' : 'Unknown', try: how.try, message: '' },
      }),
    write(RunConditionWritten, 'It may be written. Read the step first.'),
  );

/**
 * Tell a step's running session something, as the CLI's `say` does: the api calls the package's `say()`, which hands the words to the
 * session through the engine, and the engine journals them on the step's task. Resolves with that entry; rejects with the api's refusal in
 * full — the package's words or the engine's, verbatim — or the api's own about the request; and an answer the board does not read, saying
 * the words may have been said.
 *
 * Sent as `application/json`, which the api requires of it, as of a start and an ask.
 * @param namespace The namespace of the run: its factory's, `default` for a run of none.
 * @param runId The run's id.
 * @param step The step whose running session is told.
 * @param text The words handed to the session.
 */
export const sayToStep = (namespace: string, runId: string, step: string, text: string) =>
  runs.say(
    namespace,
    runId,
    step,
    text,
    "The words may have been said: read the step's conversation on its page before saying them again.",
  );
