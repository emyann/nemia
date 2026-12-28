/**
 * `nemia say`: tell a step's running session something, through the engine, which journals the words; and why an ask cannot be written
 * where a file that is not one stands (`strayAsk`), which `nemia retry` and `nemia retry --round` say. A verb, reaching the runtime
 * through the client (`runtime-client.ts`): an Effect program that requires the engine as a service (`sayRun`, over `EngineService`), run
 * by a caller with `runWith`.
 */
import { Cause, Effect, Exit } from 'effect';
import { actorWords } from 'objects';
import { EngineService, asked, type Engine } from '../runtime-client.ts';
import { tryOf, type Run, type SaidBefore } from '../record/record.ts';
import { saidAhead, sayRefusal, type Said } from './say.ts';
import { actorOf, type Caller } from '../caller/index.ts';
import { framedForStep, stepSpeaker, type Speaker } from '../chat/index.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { phaseOfView } from '../views/views-words.ts';
import { Conflict, Invalid, NotFound, isRefusal } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';

/**
 * What `nemia say` did: the step's task the words were said to, the try that task is, the engine's `said` entry, as it journalled it, and
 * who the words are from (`from`).
 */
export type Told = { run: Run; taskId: string; try: number; said: Said; from: Speaker };

/**
 * What `nemia say` did with words for a step whose session has not begun: kept them for the brief of the try named (`try`), with when and
 * the words as kept (`kept`, an agent's in its frame), and who they are from (`from`). They are on that try's task (`taskId`), or, where
 * nothing of the step is filed yet, beside the run's record (`taskId: null`, its first try). Nothing was delivered yet.
 */
export type Kept = { run: Run; try: number; taskId: string | null; kept: SaidBefore; from: Speaker };

/**
 * Who says words to a step: the `caller` the request's token says — the person under any token of theirs, an agent by a standing token
 * minted for it, or a session by its run's token — which is who the words are from (`stepSpeaker`).
 */
export type SaidWho = { readonly caller: Caller };

/**
 * Tell a step's running session something — `nemia say` — through the engine's `say`, on the step's current try's task: the one `retry`
 * would replace, as `run.steps[step].taskId` names it. Who the words are from is the caller `by` names (`stepSpeaker`): the
 * person's words are said as they are, an agent's in the frame that names it (`framedForStep`), never as the person's. The engine hands the
 * words to the session through its harness, then journals them as a `said` entry on the task, which is the record: this verb writes nothing
 * of its own, and `nemia get runs` and `nemia decide` read the words back off the engine's view of the task. Only the step's own task is
 * read: the engine's `say` observes its harness again, and a run's other tasks have no part in it.
 *
 * A step nothing of which is filed yet — waiting on `--after`, a hold, the store's pause or an earlier step — has no session to hear
 * anything, and its words are kept instead, beside the run's record (`keptFor`, answered as `Kept`): its first try's brief carries them.
 * The engine is not asked. A pass that files the step while the words are being kept may compose its brief before
 * they are there: the record is the tick's, and a person's file beside it is read on the next filing, which for that step is no first try.
 *
 * A step filed whose session has not begun, waiting for a slot for instance, has its words kept too, by the engine on its task (`ahead`),
 * and answered as `Kept` with that task: the session reads them in its brief as it begins. Words kept for a try whose session never began
 * go to the next try (`unheardFor`). Every word is recorded with who said it (`actorWords`), which the brief names.
 *
 * Refused before the engine is asked, with what to do instead (`sayRefusal`): a step the run does not have, a `NotFound`; a cancelled
 * run, a pruned run's step not filed, a step whose tries are behind it with none filed now, and
 * one whose task has settled — each a `Conflict`, naming the run and the step with its cause code (`RunCancelled`, `RunPruned`,
 * `NoSession`, `SessionEnded`); and empty words for a step not filed, an `Invalid`, as the engine refuses them of a session. Then the
 * engine's refusals, each a refusal of its own kind in the engine's words — empty words, a harness with no way in, a session its harness
 * does not list running — and a failure to deliver, as the engine throws it, which journals nothing and has no exit code: ask again. Fails
 * with a refusal, the verb's, the engine's (`toldBy`) or one a read threw; dies of anything else, a failure to deliver included (`asked`).
 */
export const sayRun = Effect.fn('say')(function* (id: string, stepName: string, text: string, by: SaidWho) {
  const from = stepSpeaker(by.caller);
  const e = yield* EngineService;
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const taskId = run.steps[stepName]?.taskId;
  const phase = taskId ? phaseOfView(yield* asked('view', e.view(taskId))) : 'unknown';
  const refused = sayRefusal(steps, run, stepName, phase);
  if (refused) {
    const details = { kind: 'Run', name: run.id, causes: [{ reason: refused.cause, field: `steps[${stepName}]` }] } as const;
    return yield* Effect.fail(
      refused.kind === 'NotFound'
        ? new NotFound({ message: refused.message, details })
        : new Conflict({ message: refused.message, details }),
    );
  }
  const who = actorWords(actorOf(by.caller));
  if (saidAhead(run, stepName)) return yield* keptFor(run, stepName, text, { from, who });
  if (!taskId)
    return yield* Effect.fail(
      new Conflict({
        message: `${stepName} has no task filed, so there is no session to hear anything: nemia get runs ${run.id}.`,
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'NoSession', field: `steps[${stepName}]` }] },
      }),
    );
  const said = yield* toldBy(e, taskId, framedForStep(from, text), who);
  const told = { run, taskId, try: tryOf(run, stepName), from };
  if (said.ahead) return { ...told, kept: { at: said.at, text: said.text, by: who } } satisfies Kept;
  return { ...told, said } satisfies Told;
});

/**
 * Words for a step nothing of which is filed yet, kept beside the run's record (`said.put`), framed as they would be said to its session
 * (`framedForStep`), for its first try's brief. Empty words are refused `Invalid`, as the engine refuses them of a session, and nothing
 * is kept.
 */
const keptFor = Effect.fnUntraced(function* (run: Run, stepName: string, text: string, by: { from: Speaker; who: string }) {
  if (!text.trim())
    return yield* Effect.fail(
      new Invalid({
        message: `\`text\` is empty: there is nothing to keep for ${stepName}. Give the words: nemia say ${run.id} ${stepName} "<words>".`,
        details: { kind: 'Run', name: run.id, causes: [{ reason: 'FieldValueRequired', field: 'text' }] },
      }),
    );
  const kept = yield* (yield* RunDoor).said.put(RunId.read(run.id), stepName, framedForStep(by.from, text), by.who);
  return { run, try: 1, taskId: null, kept, from: by.from } satisfies Kept;
});

/**
 * The engine's `say` of `text` to the task `taskId`, said by `who`, in `nemia say`'s program: the `said` entry it journalled, or its
 * refusal — the orchestrator's refusal `asked` died of (`isRefusal`), of the kind its code says — failed with as it is; anything else it
 * fails with, a failure to deliver among them, the program dies of.
 */
const toldBy = (e: Engine, taskId: string, text: string, who: string) =>
  Effect.exit(asked('say', e.say(taskId, text, { by: who }))).pipe(
    Effect.flatMap((exit) => {
      if (Exit.isSuccess(exit)) return Effect.succeed(exit.value);
      const err = Cause.squash(exit.cause);
      return isRefusal(err) ? Effect.fail(err) : Effect.failCause(exit.cause);
    }),
  );

/**
 * Why an ask cannot be written where a file that is not one already stands, in words that name it — or null, when there is none: the file
 * reads as an ask, or it is gone, consumed by a pass since the verb looked. `where` and `stray` are the store's answer to the write
 * (`AskWritten`): the file, and why it is no ask, read as the tick reads it.
 *
 * An ask is written under its try's name, exclusively, and never over a file there. One that does not read as an ask — `{}`, a hand edit, a
 * torn copy — is honoured by no pass, and `nemia get runs` shows nothing asked, so "already asked for, wait for it" would be a wait for
 * ever. The way out is a person's: take it back, which sets it aside as it is, and ask again.
 * @param where The file the ask would be written to.
 * @param stray Why the file there is no ask, as the tick reads it, or null where it reads as one or is gone.
 * @param what What was asked for, as the refusal names it: `try 2 of review`.
 * @param again The command that asks again once the record is taken back.
 * @param off The command that takes the record back (`--off`), setting it aside under the run's asks' `done/`.
 */
export function strayAsk(where: string, stray: string | null, what: string, again: string, off: string) {
  if (stray === null) return null;
  return `${what} cannot be asked for: ${where} is already there, and it is not an ask — ${stray}. No tick honours it, and nemia get runs shows nothing asked, so waiting would be for ever. Take it back — ${off}, which sets it aside as it is — then ask again: ${again}.`;
}
