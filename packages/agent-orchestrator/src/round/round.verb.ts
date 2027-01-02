/**
 * `nemia retry --round` and `nemia approve`: go round a loop once more, and end a loop as it stands. Each refuses before anything is
 * written, and writes a person's own file — never the run's record, which the tick owns. A verb, reaching the runtime through the
 * client (`runtime-client.ts`): Effect programs that require the engine as a service (`roundRun` and `acceptRun`, over `EngineService`),
 * run by a caller with `runWith`.
 */
import { Effect } from 'effect';
import type { Actor, CauseCode, Decided } from 'objects';
import { tried } from '../runtime-client.ts';
import { type Acceptance, type Run } from '../record/record.ts';
import { type RoundAsk } from '../status/status.ts';
import { acceptAsk, acceptWordsRefusal, roundAsk } from './round.ts';
import { unansweredAtEnd } from '../question/asked.verb.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { strayAsk } from '../say/say.verb.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import { Conflict, NotFound } from '../refusal/refusal.ts';
import { broughtBack, unlessRaced } from '../setup/brought-back.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';

/** A round or an acceptance refused: its cause, the field it is about where it has one, and the words that name the fix. */
type Said = { readonly cause: CauseCode; readonly field?: string; readonly message: string };

/**
 * The run's refusal of a round or an acceptance, as a `Conflict` naming the run and its cause.
 * @param id The run.
 * @param said The cause the decider gave, with its field and words.
 */
const refused = (id: string, said: Said) =>
  new Conflict({
    message: said.message,
    details: { kind: 'Run', name: id, causes: [{ reason: said.cause, ...(said.field === undefined ? {} : { field: said.field }) }] },
  });

/** What `roundAsk` and `acceptAsk` refuse with, read as a `Said`. */
const saidOf = (now: { refusal: string; cause: CauseCode; field?: string }) =>
  ({
    cause: now.cause,
    message: now.refusal,
    ...(now.field === undefined ? {} : { field: now.field }),
  }) satisfies Said;

export type RoundAsked = { run: Run; ask: RoundAsk; file: string };

/**
 * Ask for one more round of a loop whose rounds are spent — `nemia retry --round` — by writing the ask, and nothing else. The next tick
 * honours it once.
 *
 * Refused before anything is written, with what to do instead (`roundAsk`): a round still running, one the run files itself, a loop that
 * ended without asking again, a step of the loop that stopped, a cancelled run, a round already asked for. Like `nemia retry`'s, the ask is
 * the person's own file, and the verb never writes the run's json, which the tick owns. `stepName` may be left out when the run has one
 * loop. `budget` raises the cap of each step of the loop over its budget, for a round held on it: the ask carries it, and the tick keeps
 * it. An ask written by someone else between the look and the write is refused as the look would have refused it, and a file at the ask's
 * name that does not read as one is named (`strayAsk`). Who asks (`actor`, the caller where it is known) is kept on the ask. Fails with
 * a refusal, the verb's or one a read threw; dies of anything else (`tried`).
 */
export const roundRun = Effect.fn('round')(function* (id: string, stepName?: string, budget?: number, actor?: Actor) {
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const answer = (asks: readonly RoundAsk[]) =>
    roundAsk(
      steps,
      run,
      stepName,
      phaseOf,
      closeoutReader(views, run, steps),
      closeoutAsked(views),
      asks,
      spendReader(views),
      budget,
      exitVerdicts(views, run, steps),
    );

  const first = answer((yield* (yield* RunDoor).asks.read(RunId.read(id))).rounds);
  if ('refusal' in first) return yield* Effect.fail(refused(id, saidOf(first)));
  const ask: RoundAsk = {
    step: first.step,
    round: first.round,
    ...(first.budget !== undefined ? { budget: first.budget } : {}),
    at: new Date().toISOString(),
    ...(actor ? { actor } : {}),
  };
  const mark = yield* broughtBack(run);
  const written = yield* unlessRaced(id, (yield* RunDoor).asks.write(RunId.read(id), { kind: 'retry', of: 'round', ask, ...mark }));
  const file = written.where;
  if (!written.written) {
    const now = answer((yield* (yield* RunDoor).asks.read(RunId.read(id))).rounds);
    if ('refusal' in now) return yield* Effect.fail(refused(id, saidOf(now)));
    const stray = strayAsk(
      file,
      written.stray,
      `round ${ask.round} of ${ask.step}'s loop`,
      `nemia retry ${id} ${ask.step} --round`,
      `nemia retry ${id} ${ask.step} --round --off`,
    );
    return yield* Effect.fail(
      refused(id, {
        cause: stray === undefined ? 'Raced' : 'NotWaiting',
        field: `steps[${ask.step}]`,
        message: stray ?? `round ${ask.round} of ${ask.step}'s loop is already asked for. Wait for it: nemia get runs ${id}.`,
      }),
    );
  }
  return { run, ask, file } satisfies RoundAsked;
});

/** A loop ended: its run, the acceptance and its file, and the titles of the questions its last round asked that it leaves open. */
export type Accepted = { run: Run; acceptance: Acceptance; file: string; unanswered?: readonly string[] };

/**
 * End a loop out of rounds on a person's word, with what they said — `nemia approve` — by writing the acceptance, and nothing else. From
 * the next tick the looping step reads as having handed on, and what waits on it is filed: a gated ending goes to its gate, `awaiting
 * approval`, and is approved or not as ever.
 *
 * Refused before anything is written, with what to do instead (`acceptAsk`): no words, a round the run files itself or that waits on a
 * budget, a round already asked for, a loop that ended `again: false`, a round still running, a try already accepted, a cancelled run. Like
 * `nemia retry --round`'s, the acceptance is the person's own file, and the verb never writes the run's json, which the tick owns.
 * `stepName` may be left out when the run has one loop. An acceptance written by someone else between the look and the write is refused as
 * the look would have refused it, and a file at the acceptance's name that ends no loop is named, with how to clear it.
 *
 * Who accepts (`actor`, the caller where it is known) is kept on the acceptance, one given in-process keeping none, and whose decision it
 * was (`decided`) where they say.
 *
 * Going round once more is not this verb's: `nemia retry <run> [<step>] --round` — and the two are offered side by side.
 * Fails with a refusal, the verb's or one a read threw; dies of anything else (`tried`).
 */
export const acceptRun = Effect.fn('accept')(function* (id: string, stepName?: string, message?: string, actor?: Actor, decided?: Decided) {
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia approve takes a run by its id, as nemia get runs lists it: nemia approve <runId> [<step>] --message "<why>".`,
      }),
    );
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const answer = (now: Run, rounds: readonly RoundAsk[]) =>
    acceptAsk(
      steps,
      now,
      stepName,
      message,
      phaseOf,
      closeoutReader(views, now, steps),
      closeoutAsked(views),
      rounds,
      spendReader(views),
      exitVerdicts(views, now, steps),
    );

  const first = answer(run, (yield* (yield* RunDoor).asks.read(RunId.read(id))).rounds);
  if ('refusal' in first) return yield* Effect.fail(refused(id, saidOf(first)));
  if (message === undefined)
    return yield* Effect.fail(
      refused(id, {
        cause: 'FieldValueRequired',
        field: 'payload.message',
        message: acceptWordsRefusal(message, `nemia approve ${id}`) ?? '',
      }),
    );
  const acceptance: Acceptance = {
    step: first.step,
    try: first.try,
    at: new Date().toISOString(),
    message,
    ...(actor ? { actor } : {}),
    ...(decided === undefined ? {} : { decided }),
  };
  const left = unansweredAtEnd(run, first.step, steps, views);
  const mark = yield* broughtBack(run);
  const written = yield* unlessRaced(
    id,
    (yield* RunDoor).asks.write(RunId.read(id), { kind: 'approve', of: 'loop', ask: acceptance, ...mark }),
  );
  const file = written.where;
  if (!written.written) {
    const { stray } = written;
    const door = yield* RunDoor;
    const now = yield* door.runs.read(RunId.read(id));
    const rounds = (yield* door.asks.read(RunId.read(id))).rounds;
    const why = yield* tried(() => acceptedAlready(file, stray, acceptance, answer(now, rounds), id));
    return yield* Effect.fail(refused(id, why));
  }
  return { run, acceptance, file, ...left } satisfies Accepted;
});

/**
 * Why `acceptance` could not be written at `file` of the run `id`, read again: the refusal the look would now give (`now`), else the
 * file there that is not an acceptance, named with why (`stray`) and how to clear it, else the acceptance someone else wrote first.
 */
function acceptedAlready(file: string, stray: string | null, acceptance: Acceptance, now: ReturnType<typeof acceptAsk>, id: string) {
  if ('refusal' in now) return saidOf(now);
  const field = `steps[${acceptance.step}]`;
  return stray !== null
    ? ({
        cause: 'NotWaiting',
        field,
        message: `try ${acceptance.try} of ${acceptance.step} cannot be accepted: ${file} is already there, and it is not an acceptance — ${stray}. It ends no loop, and no tick moves it, so waiting would be for ever. Take it back — nemia approve ${id} ${acceptance.step} --off, which sets it aside as it is — then accept again: nemia approve ${id} ${acceptance.step} --message "<why>".`,
      } satisfies Said)
    : ({
        cause: 'Raced',
        field,
        message: `try ${acceptance.try} of ${acceptance.step} is already accepted. What waits on it is filed on the next tick: nemia get runs ${id}.`,
      } satisfies Said);
}
