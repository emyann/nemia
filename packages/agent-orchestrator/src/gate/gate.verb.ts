/**
 * `nemia approve`: approve a step waiting at its gate, by writing the person's approval and nothing else, refused before anything is
 * written. A verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program that requires the engine as a
 * service (`approveRun`, over `EngineService`), run by a caller with `runWith`.
 */
import { Effect } from 'effect';
import type { Actor, CauseCode } from 'objects';
import { tried } from '../runtime-client.ts';
import { tryOf, type Approval, type AsksRead, type Run, type TakenBack } from '../record/record.ts';
import { approvalRefusal, takeBackJudged } from './gate.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { aboveTheWorkflow, approvedCaps, ceilingsOf, laterSteps, proposedBudgets, type StepBudget } from '../budget/budget.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { gateWait } from '../wait-point/wait-point.ts';
import { declineRefused } from '../changes/index.ts';
import { gateChanges } from '../gate-changes/gate-changes.ts';
import { WaitPoint, type GateResult } from '../wait-point/wait-point.store.ts';

/**
 * The refusal an approval's decider gave, as the run's: its cause and the field it is about, and the words.
 * @param id The run.
 * @param refused What `approvalRefusal` said.
 */
const approvalRefused = (id: string, refused: { readonly cause: CauseCode; readonly field?: string; readonly message: string }) =>
  new Conflict({
    message: refused.message,
    details: {
      kind: 'Run',
      name: id,
      causes: [{ reason: refused.cause, ...(refused.field !== undefined ? { field: refused.field } : {}) }],
    },
  });

/**
 * What `nemia approve` did: the run, the approval as written, and its file; the caps it set for the steps after the gate, in the order the
 * file holds them (`approvedCaps`), and the steps among them whose cap is above their own `budget:` (`aboveTheWorkflow`).
 */
export type Approved = { run: Run; approval: Approval; file: string; caps: StepBudget[]; above: string[] };

/**
 * Why an approval could not be written at `file`, read again once the look finds nothing to refuse: the file there that is not an approval,
 * named with why (`stray`) and how to clear it, else the approval someone else wrote first.
 * @param id The run.
 * @param stepName The step approved.
 * @param tryNo The try the approval was for.
 * @param file Where the approval was to go.
 * @param stray Why the file there is not an approval, or null where it is one.
 */
function approvedAlready(id: string, stepName: string, tryNo: number, file: string, stray: string | null) {
  const field = `steps[${stepName}]`;
  return stray !== null
    ? ({
        cause: 'NotWaiting',
        field,
        message: `try ${tryNo} of ${stepName} cannot be approved: ${file} is already there, and it is not an approval — ${stray}. It opens no gate, and no tick moves it, so waiting would be for ever. Take it back — nemia approve ${id} ${stepName} --off, which sets it aside as it is — then approve again: nemia approve ${id} ${stepName}.`,
      } as const)
    : ({
        cause: 'Raced',
        field,
        message: `try ${tryNo} of ${stepName} is already approved. What waits on it is filed on the next tick: nemia get runs ${id}.`,
      } as const);
}

/**
 * The refusal of a decline that names no change listed behind the gate.
 * @param id The run.
 * @param stepName The gated step.
 * @param unlisted The decline that names none.
 */
const declineRefusal = (id: string, stepName: string, unlisted: { node: string; name: string }) =>
  new Invalid({
    details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'payload.declined' }] },
    message: `${unlisted.node}/${unlisted.name} is no change listed behind ${stepName}'s gate. Decline one \`nemia decide ${id}\` lists, as --decline <node>/<name>: nemia approve ${id} ${stepName} --decline <node>/<name>.`,
  });

/**
 * Approve a step waiting at its gate — `nemia approve` — by writing the approval, and nothing else: the run's ask
 * record `approve-<step>-<try>`, created and never written over, beside the retry asks, with the time and the words given (`message`).
 * The next tick reads it with the run (`runRecord`) and files what waits on the step, handing each step after the gate the words under
 * `## Approved`. Like a retry ask it is the person's own record, and the verb never writes the run's.
 *
 * Refused before anything is written, exit 2, with what to do instead: a run not there; and what `approvalRefusal` refuses — empty words, a
 * step the run does not have, a cancelled run, a step not gated, not signed off yet, or already approved, and a send-back already asked
 * for. An approval written by someone else
 * between the look and the write is refused as the look would have refused it, and a file at the approval's name that is not one is
 * named, with how to clear it.
 *
 * The approval carries the caps it sets for the steps after the gate (`budgets`): the budgets the step's closeout proposes (`"x-shape":
 * "budgets"`), with each amount the person gave (`given`, `nemia approve --budget <step>=<amount>`) over them (`approvedCaps`). A given
 * amount that names no step after the gate, is given twice, or is no amount is refused `Invalid`, exit 2, before anything is written.
 *
 * The approval carries the changes it declines (`declined`, each an applying node and an item's name, `nemia approve --decline`): each must
 * name an item listed behind the gate (`gateChanges`), else it is refused `Invalid`, exit 2, before anything is written (`declineRefused`);
 * every item not named stands as a yes, and declining all of them still approves the step.
 *
 * Who approves (`actor`, the caller where it is known) is kept on the approval; an approval given in-process keeps none.
 *
 * Sending back is not this verb's: `nemia retry <run> <step> --message "<objection>"` — the try it files is one this approval does not
 * name. Fails with a refusal, the verb's or one a read threw; dies of anything else (`tried`).
 */
export const approveRun = Effect.fn('approve')(function* (
  id: string,
  stepName: string,
  message?: string,
  given: readonly StepBudget[] = [],
  actor?: Actor,
  declined: readonly { node: string; name: string }[] = [],
) {
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia approve takes a run by its id, as nemia get runs lists it: nemia approve <runId> <step>.`,
      }),
    );
  const run = yield* (yield* RunDoor).runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const { views, phaseOf } = yield* taskPhasesRead(run);
  const door = yield* RunDoor;
  const asksNow = () => Effect.map(door.asks.read(RunId.read(id)), (read) => read.asks);
  const refusal = (now: Run, asks: AsksRead['asks']) =>
    approvalRefusal(
      steps,
      now,
      stepName,
      message,
      phaseOf,
      closeoutReader(views, now, steps),
      closeoutAsked(views),
      exitVerdicts(views, now, steps),
      asks,
      spendReader(views),
    );
  const asksThen = yield* asksNow();
  const refused = yield* tried(() => refusal(run, asksThen));
  if (refused) return yield* Effect.fail(approvalRefused(id, refused));
  const proposed = proposedBudgets(
    steps.find((s) => s.name === stepName),
    closeoutReader(views, run, steps)(stepName),
  ).map((p) => ({ step: p.step, usd: p.usd }));
  const set = approvedCaps(proposed, given, laterSteps(steps, stepName));
  if ('refused' in set) {
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'payload.budgets' }] },
        message: `${set.refused}. Give each step after ${stepName} at most one amount: nemia approve ${id} ${stepName} --budget <step>=<amount>, once for each step.`,
      }),
    );
  }
  const gated = steps.find((s) => s.name === stepName);
  const listed = gated ? (gateChanges(run, gated, steps, closeoutReader(views, run, steps)) ?? []) : [];
  const unlisted = declineRefused(listed, declined);
  if (unlisted !== null) return yield* Effect.fail(declineRefusal(id, stepName, unlisted));
  const caps = set.caps.map((c) => ({ step: c.step, usd: c.usd }));
  const wait = gateWait(run, stepName, tryOf(run, stepName));
  const granted: GateResult = {
    at: new Date().toISOString(),
    ...(message !== undefined ? { message } : {}),
    ...(caps.length ? { budgets: Object.fromEntries(caps.map((c) => [c.step, c.usd])) } : {}),
    ...(declined.length ? { declined: declined.map((d) => ({ node: d.node, name: d.name })) } : {}),
    ...(actor ? { actor } : {}),
  };
  const approval: Approval = { step: wait.step, try: wait.try, ...granted };
  const written = yield* (yield* WaitPoint).approve(wait, granted);
  const file = written.where;
  if (!written.written) {
    const { stray } = written;
    const now = yield* door.runs.read(RunId.read(id));
    const asksAfter = yield* asksNow();
    const again = yield* tried(() => refusal(now, asksAfter));
    if (again) return yield* Effect.fail(approvalRefused(id, again));
    return yield* Effect.fail(approvalRefused(id, approvedAlready(id, stepName, approval.try, file, stray)));
  }
  return { run, approval, file, caps, above: aboveTheWorkflow(caps, ceilingsOf(steps)) } satisfies Approved;
});

const TAKE_BACK_CAUSES = { unknown: 'FieldValueNotFound', unapproved: 'NotApproved', 'handed-on': 'HandedOn' } as const;

/**
 * The refusal of a take-back, by the stop `takeBackJudged` decided.
 * @param id The run.
 * @param stepName The step whose approval is taken back.
 * @param judged What `takeBackJudged` refused: the stop and its words.
 */
const takeBackRefused = (id: string, stepName: string, judged: { refused: string; stop: keyof typeof TAKE_BACK_CAUSES }) =>
  new Conflict({
    message: judged.refused,
    details: { kind: 'Run', name: id, causes: [{ reason: TAKE_BACK_CAUSES[judged.stop], field: `steps[${stepName}]` }] },
  });

/** What `nemia approve --off` did: the run, the approval as given, where it was set aside, and when and by whom it was taken back. */
type TakenBackApproval = { run: Run; approval: Approval; file: string; takenBack: TakenBack };

/**
 * Take back the approval of a step that stands approved while nothing it approved has been filed — `nemia approve <run> <step> --off` — by
 * setting its record aside under the run's asks' `done/` as the pass sets a spent approval aside, with when and by whom (`actor`) written
 * on it (`asks.takeBack`): never deleted. The step then waits at its gate again.
 *
 * Refused before anything is moved, exit 2, with what to do instead: a run not there (`NotFound`); and what `takeBackJudged` refuses
 * (`Conflict`) — a step the run does not have, one not approved, and one anything of which is filed, its session or its check. An approval
 * set aside between the look and the move (a pass found it spent) is refused as the look then refuses it.
 */
export const takeBackRun = Effect.fn('approve-off')(function* (id: string, stepName: string, actor?: Actor) {
  const door = yield* RunDoor;
  if (!(yield* door.runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia approve --off takes a run by its id, as nemia get runs lists it: nemia approve <runId> <step> --off.`,
      }),
    );
  const run = yield* door.runs.read(RunId.read(id));
  const steps = yield* stepsOf(run);
  const judged = takeBackJudged(steps, run, stepName);
  if ('refused' in judged) return yield* Effect.fail(takeBackRefused(id, stepName, judged));
  const { approval } = judged;
  const takenBack: TakenBack = { at: new Date().toISOString(), ...(actor ? { actor } : {}) };
  const moved = yield* (yield* WaitPoint).takeBack(gateWait(run, stepName, approval.try), takenBack);
  if (moved === null) {
    const now = takeBackJudged(steps, yield* door.runs.read(RunId.read(id)), stepName);
    return yield* Effect.fail(
      'refused' in now
        ? takeBackRefused(id, stepName, now)
        : new Conflict({
            details: { kind: 'Run', name: id, causes: [{ reason: 'Raced', field: `steps[${stepName}]` }] },
            message: `try ${approval.try} of ${stepName}'s approval was set aside while it was being taken back. See where the run stands: nemia get runs ${id}.`,
          }),
    );
  }
  return { run, approval, file: moved.where, takenBack } satisfies TakenBackApproval;
});
