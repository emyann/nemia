/**
 * The answers people gave on a run, as the one-shots a pass offers the feed (`answerActs`): each yes said `Approved`, each answer that
 * sends work on with words `Answered`, and each with who gave it and whose decision they say it was. Pure; `word-feed.verb.ts` offers
 * them, and the feed's own lines say which have been written already (`oncePast`).
 */
import { tryOf, type Acceptance, type Approval, type Run } from '../record/record.ts';
import type { RetryAsk } from '../retry/retry-ask.ts';
import type { RoundAsk } from '../status/status.ts';
import { approvalsOf } from '../wait-point/wait-point.ts';
import type { Once } from './feed.ts';
import { LINE_WORDS } from './reason.ts';

/** What tells who answered, and whose decision they say it was, on an answer's record. */
type Said = Pick<Approval, 'actor' | 'decided'>;

/**
 * One answer as a one-shot of its step: the try it answered and the person's own moment are its note, which tells it from another.
 * @param word The line's word, `approved` or `answered`.
 * @param step The step answered.
 * @param tried The try of it the answer is about.
 * @param at When the person answered.
 * @param said Who answered, and whose decision they say it was.
 */
const answerOnce = (word: string, step: string, tried: number, at: string, said: Said) =>
  ({
    step,
    word,
    note: `try ${tried} · at ${at}`,
    try: tried,
    ...(said.actor ? { actor: said.actor } : {}),
    ...(said.decided ? { decided: said.decided } : {}),
  }) satisfies Once;

/** A yes: an approval at a gate, or a loop accepted as it stands. */
const yesOnce = (yes: Approval | Acceptance) => answerOnce(LINE_WORDS.Approved, yes.step, yes.try, yes.at, yes);

/**
 * Whether a retry answers the step with words of a person's, its answers to the step's questions among them: a bare retry and a recheck
 * say nothing, and the ask a pause wrote for the task it stopped is nobody's answer.
 */
const answers = (ask: RetryAsk) => ask.message !== undefined && ask.mode !== 'recheck' && ask.interrupted === undefined;

/** A no at a gate that lists files behind a loop, whose ask is a merge: the answer of the gate that sent the files back. */
const filesOnce = (run: Run, { merge, at, actor, decided }: RoundAsk) => {
  const back = merge?.files;
  if (back === undefined) return [];
  return [answerOnce(LINE_WORDS.Answered, back.gate, back.answer?.try ?? tryOf(run, back.gate), at, { actor, decided })];
};

/**
 * Every answer a person gave on `run`, in the order of their kinds: each approval at a gate and each loop accepted as it stands, said
 * `approved`; then each retry with words, of the try before the one it asks for, and each standing ask that sends a gate's files back,
 * said `answered`. A bare retry, a round and a recheck are no answer, and offer nothing.
 * @param run The run's record, its approvals and acceptances composed on it.
 * @param asks The run's asks as the pass read them: `answers`, every retry with a message, waiting or consumed; `roundAsks`, the rounds
 * and merges standing.
 */
export const answerActs = (run: Run, asks: { readonly answers: readonly RetryAsk[]; readonly roundAsks: readonly RoundAsk[] }) => [
  ...approvalsOf(run).map(yesOnce),
  ...(run.acceptances ?? []).map(yesOnce),
  ...asks.answers.filter(answers).map((ask) => answerOnce(LINE_WORDS.Answered, ask.step, ask.try - 1, ask.at, ask)),
  ...asks.roundAsks.flatMap((ask) => filesOnce(run, ask)),
];
