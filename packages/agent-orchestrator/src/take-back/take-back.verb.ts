/**
 * A person's ask taken back (`takeBackAsk`): a try, a round, a merge of the base, a loop's acceptance or a stray at a gate's key, set
 * aside under the run's asks' `done/` by the Run door, never deleted. A verb over the door, run by a caller with `runWith`.
 */
import { Effect } from 'effect';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import { answerJudged } from '../gate/answer.verb.ts';
import type { AskKey, Run, TakenBack } from '../record/record.ts';
import type { RetryAsk } from '../retry/index.ts';
import type { RoundAsk } from '../status/status.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { Conflict, NotFound } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { askTakeBackJudged, askTakenAt, takeBackCommand, type AskTakenOf } from './take-back.ts';

const ASK_CAUSES = { unknown: 'FieldValueNotFound', loopless: 'NoLoop', unasked: 'NotAsked', 'handed-on': 'HandedOn' } as const;

/**
 * The refusal of a take-back, by the stop `askTakeBackJudged` decided.
 * @param id The run.
 * @param stepName The step named, or undefined where none was.
 * @param judged What `askTakeBackJudged` refused: the stop and its words.
 */
const askRefused = (id: string, stepName: string | undefined, judged: { refused: string; stop: keyof typeof ASK_CAUSES }) =>
  new Conflict({
    message: judged.refused,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: ASK_CAUSES[judged.stop], ...(stepName === undefined ? {} : { field: `steps[${stepName}]` }) }],
    },
  });

/**
 * What a take-back did: the run as it was read, the key set aside and the step it is of, where it was set aside, whether it was a stray,
 * when and by whom; and the ask as it was read before it was moved, a try's or a round's (a merge is a round's), where one was.
 */
type TakenBackAsk = {
  run: Run;
  key: AskKey;
  step: string;
  file: string;
  stray: boolean;
  takenBack: TakenBack;
  ask?: RetryAsk;
  round?: RoundAsk;
};

/**
 * Take back the ask of `of` of the step `stepName` — left out of a loop's ask on a run with one loop — by setting the record at its key
 * aside under the run's asks' `done/`, with when and by whom (`actor`) written on it: never deleted. A record there that reads as no ask
 * (a stray) is set aside too, its text kept whole.
 *
 * Refused before anything is moved, exit 2, with what to do instead: a run not there (`NotFound`); and what `askTakeBackJudged` refuses
 * (`Conflict`) — a step the run does not have, a loop's ask of a step that closes no loop, nothing asked, and an acceptance that has
 * handed on. An ask the pass spent between the look and the move is refused as the look then refuses it.
 * @param id The run's id.
 * @param of The kind of ask taken back.
 * @param stepName The step the person named, or undefined where they named none.
 * @param caller Who takes it back, where the caller is known. An ask that sends work back from a gate of files is an answer of that gate,
 * so its take-back is taken only from who may answer it (`answerJudged`).
 */
export const takeBackAsk = Effect.fn('take-back')(function* (
  id: string,
  of: AskTakenOf,
  stepName: string | undefined,
  caller?: ProposalCaller,
) {
  const door = yield* RunDoor;
  if (!(yield* door.runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. A take-back takes a run by its id, as nemia get runs lists it: ${takeBackCommand(of, '<runId>', '<step>')}.`,
      }),
    );
  const run = yield* door.runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const at = askTakenAt(of, steps, run, stepName);
  const held = at === undefined ? 'none' : yield* door.asks.held(RunId.read(id), at.key);
  const judged = askTakeBackJudged(of, steps, run, stepName, held);
  if ('refused' in judged) return yield* Effect.fail(askRefused(id, stepName, judged));
  const { key, step } = judged;
  const read = yield* door.asks.read(RunId.read(id));
  const ask = key.of === 'try' ? read.asks.find((a) => a.step === key.step && a.try === key.n) : undefined;
  const round =
    key.of === 'round'
      ? read.rounds.find((a) => !a.merge && a.step === key.step && a.round === key.n)
      : key.of === 'base'
        ? read.rounds.find((a) => a.merge?.target === key.step && a.merge.try === key.n)
        : undefined;
  const gate = ask?.files?.gate ?? round?.merge?.files?.gate;
  if (gate !== undefined)
    yield* answerJudged(
      run,
      steps.find((s) => s.name === gate),
      caller,
    );
  const actor = caller && actorOf(caller);
  const takenBack: TakenBack = { at: new Date().toISOString(), ...(actor ? { actor } : {}) };
  const moved = yield* door.asks.takeBack(RunId.read(id), key, takenBack);
  if (moved === null) {
    const now = yield* door.runs.read(RunId.read(id));
    const again = askTakeBackJudged(of, steps, now, stepName, 'none');
    return yield* Effect.fail(
      'refused' in again
        ? askRefused(id, stepName, again)
        : new Conflict({
            details: { kind: 'Run', name: id, causes: [{ reason: 'Raced', field: `steps[${step}]` }] },
            message: `the ask of ${step} was set aside while it was being taken back. See where the run stands: nemia get runs ${id}.`,
          }),
    );
  }
  return {
    run,
    key,
    step,
    file: moved.where,
    stray: moved.stray,
    takenBack,
    ...(ask ? { ask } : {}),
    ...(round ? { round } : {}),
  } satisfies TakenBackAsk;
});
