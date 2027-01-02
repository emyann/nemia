/**
 * `nemia approve`: approve a step waiting at its gate, by writing the person's approval and nothing else, refused before anything is
 * written. A verb, reaching the runtime through the client (`runtime-client.ts`): an Effect program that requires the engine as a
 * service (`approveRun`, over `EngineService`), run by a caller with `runWith`.
 */
import { Cause, Effect } from 'effect';
import type { Actor, CauseCode, Decided } from 'objects';
import { tried } from '../runtime-client.ts';
import type { StepSpec } from '../step/step.ts';
import { actorOf, type ProposalCaller } from '../caller/index.ts';
import { filesAnsweredAt, type FileSaid } from '../gate-files/answers.verb.ts';
import { fileSaysOf, filesGranted } from '../gate-files/gate-files.ts';
import { measuredCosts } from '../gate-budgets/gate-budgets.ts';
import { costsRead } from '../stats/rows.store.ts';
import { answerJudged } from './answer.verb.ts';
import { tryOf, WHY_CAP, type Approval, type ApprovalHoldPut, type AsksRead, type Run, type TakenBack } from '../record/record.ts';
import { approvalRefusal, takeBackJudged } from './gate.ts';
import type { Closeout } from '../closeout/index.ts';
import { cardsRefused } from '../card-node/listed-cards.store.ts';
import { asksUnread, waitsRefused, waitsStood } from '../step-asks/asks-read.verb.ts';
import { approvalHolds, stepAsksOf } from '../step-asks/step-asks.ts';
import { downstreamOf } from '../workspace/index.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { closeoutAsked, closeoutReader, exitVerdicts, spendReader, taskPhasesRead } from '../views/views.verb.ts';
import { Conflict, Forbidden, Invalid, NotFound } from '../refusal/refusal.ts';
import { aboveTheWorkflow, approvedCaps, ceilingsOf, laterSteps, proposedBudgets, type StepBudget } from '../budget/budget.ts';
import { broughtBack, unlessRaced } from '../setup/brought-back.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { gateWait } from '../wait-point/wait-point.ts';
import { answersRefused } from '../changes/index.ts';
import { appliesChanges, gateChanges, widensOf } from '../gate-changes/gate-changes.ts';
import { proposalsJudged } from '../gate-changes/judged.verb.ts';
import { WaitPoint, type GateResult } from '../wait-point/wait-point.store.ts';
import type { AnswersSaid } from '../question/asked.verb.ts';
import { askedQuestions, leftUnanswered } from '../question/index.ts';
import { unansweredFixes } from '../fixes/index.ts';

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
 * file holds them (`approvedCaps`), and the steps among them whose cap is above their own `budget:` (`aboveTheWorkflow`); and the hold it
 * put on the run for the waits the step asks, null where it put none.
 */
export type Approved = {
  run: Run;
  approval: Approval;
  file: string;
  caps: StepBudget[];
  above: string[];
  hold: Pick<ApprovalHoldPut, 'until' | 'cards'> | null;
};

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

/** The refusal of the budgets given at a gate, naming the command that gives them right: `refused` is what `approvedCaps` said. */
const budgetsRefusal = (id: string, stepName: string, refused: string) =>
  new Invalid({
    details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'payload.budgets' }] },
    message: `${refused}. Give each step after ${stepName} at most one amount: nemia approve ${id} ${stepName} --budget <step>=<amount>, once for each step.`,
  });

/**
 * The refusal of answers at a gate: one that names no change listed behind it, one given both ways, a widening change left unanswered
 * (`Invalid`), or one accepted by no person (`Forbidden`), each naming the command that answers it.
 * @param id The run.
 * @param stepName The gated step.
 * @param refused What `answersRefused` said: the reason and the change it names.
 */
const answersRefusal = (
  id: string,
  stepName: string,
  refused: { reason: 'Unlisted' | 'Twice' | 'Unanswered' | 'NotPerson'; node: string; name: string },
) => {
  const at = `${refused.node}/${refused.name}`;
  const answer = `nemia approve ${id} ${stepName} --accept ${at} (or --decline ${at})`;
  const details = { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'payload.accepted' }] } as const;
  switch (refused.reason) {
    case 'Unlisted':
      return new Invalid({
        details,
        message: `${at} is no change listed behind ${stepName}'s gate. Answer one \`nemia decide ${id}\` lists, as --accept <node>/<name> or --decline <node>/<name>: nemia approve ${id} ${stepName} --decline <node>/<name>.`,
      });
    case 'Twice':
      return new Invalid({ details, message: `${at} is both accepted and declined: answer it one way, ${answer}.` });
    case 'Unanswered':
      return new Invalid({
        details,
        message: `${at} widens access, so a bare approve leaves it unanswered and is refused: say yes or no to it, ${answer}.`,
      });
    case 'NotPerson':
      return new Forbidden({
        details: { kind: 'Run', name: id, causes: [{ reason: 'Ungranted', field: 'payload.accepted' }] },
        message: `${at} widens access, and only a person accepts that: a person approves ${stepName}, ${answer}, or this approval declines it, --decline ${at}.`,
      });
  }
};

type ChangeAnswer = { readonly node: string; readonly name: string };

/** The answers a person gave the step's questions and their note, as the approval keeps them; nothing of an approval in words alone. */
const answersKept = (said: Pick<AnswersSaid, 'answers' | 'note'> | undefined) =>
  said === undefined ? {} : { answers: said.answers, ...(said.note === undefined ? {} : { note: said.note }) };

/**
 * Refuses an approval that leaves questions of the step unanswered, naming each by its number and title: an approval hands the work on,
 * and nothing after it asks them again (`leftUnanswered`).
 */
const answersOwed = Effect.fnUntraced(function* (run: Run, gated: StepSpec | undefined, closeout: Closeout | undefined, answered: boolean) {
  const asked = askedQuestions(gated, closeout).flatMap(({ questions }) => questions.map((q) => q.title));
  const left = leftUnanswered('approve', asked, answered);
  if (gated === undefined || left.kind === 'none') return;
  const { titles } = left;
  const named = titles.map((title, i) => `${i + 1}. ${title}`).join('\n');
  return yield* Effect.fail(
    new Invalid({
      message: `${gated.name} asks ${titles.length === 1 ? 'a question' : `${titles.length} questions`} this approval does not answer, so nothing was approved:\n${named}`,
      details: {
        kind: 'Run',
        name: run.id,
        causes: [{ reason: 'FieldValueRequired', field: 'payload.answers' }],
        remedies: unansweredFixes(run.id, gated.name, titles.length, run.factory),
      },
    }),
  );
});

/**
 * What recent runs measured of the steps `caps` are for, as an approval keeps it: nothing where none measured one, and nothing, logged,
 * where it cannot be read, however that read fails, since an approval never fails for it.
 */
const measuredKept = (run: Run, caps: readonly StepBudget[]) =>
  Effect.gen(function* () {
    const { steps } = yield* costsRead(run);
    const measured = measuredCosts(
      steps,
      caps.map((c) => c.step),
    );
    return Object.keys(measured).length ? { measured } : {};
  }).pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterrupts(cause)
        ? Effect.interrupt
        : Effect.as(Effect.logWarning(`the approval of ${run.id} keeps no recent costs, which could not be read`, cause), {}),
    ),
  );

/** The caps an approval sets as it keeps them, with what recent runs measured of their steps; nothing where it sets none. */
const budgetsKept = Effect.fnUntraced(function* (run: Run, caps: readonly StepBudget[]) {
  if (caps.length === 0) return {};
  return { budgets: Object.fromEntries(caps.map((c) => [c.step, c.usd])), ...(yield* measuredKept(run, caps)) };
});

/** What `answersRefused` says of the answers given at `stepName`'s gate, over the changes listed there as the machinery judges them now. */
const answersJudged = Effect.fnUntraced(function* (
  run: Run,
  steps: readonly StepSpec[],
  stepName: string,
  reader: Parameters<typeof gateChanges>[3],
  answers: { readonly accepted: readonly ChangeAnswer[]; readonly declined: readonly ChangeAnswer[] },
  byPerson: boolean,
) {
  const gated = steps.find((s) => s.name === stepName);
  const judged = yield* proposalsJudged(run, steps, reader);
  const listed = gated ? (gateChanges(run, gated, steps, reader, judged) ?? []) : [];
  return answersRefused(
    listed.map((c) => ({ node: c.node, name: c.name, widens: widensOf(c) })),
    answers,
    byPerson,
  );
});

/**
 * The hold the approval of a step puts on its run: until every wait the step asks that is open now is met (`approvalHolds`), where
 * anything comes after the gate but what carries out the changes it accepts; null for none. Its why is the waits' own. Refused where no
 * pass has judged the closeout yet and the store refuses a wait it asks or a card it lists.
 */
const holdFor = Effect.fnUntraced(function* (run: Run, steps: readonly StepSpec[], approval: Approval, said: Closeout | undefined) {
  const { step: name, try: n, actor } = approval;
  const gated = steps.find((s) => s.name === name);
  const waits = stepAsksOf(gated, said).flatMap((ask) => (ask.kind === 'wait' ? [ask] : []));
  const record = run.steps[name];
  const stood = waits.length ? yield* waitsStood(waits) : [];
  const unfit = [
    ...(record?.asksRead?.taskId === record?.taskId ? [] : Object.values(yield* waitsRefused(run, stood))),
    ...(gated !== undefined && asksUnread(run, record) ? Object.values(yield* cardsRefused(run, gated, said)) : []),
  ];
  if (unfit.length)
    return yield* Effect.fail(
      approvalRefused(run.id, {
        cause: 'NotWaiting',
        field: `steps[${name}]`,
        message: `${name}'s closeout is not accepted, so nothing was approved: ${unfit.join(' ')} The next tick sends it back to its session.`,
      }),
    );
  if (!waits.length) return null;
  const later = downstreamOf(steps, name);
  const follows = steps.some((s) => s.name !== name && later.has(s.name) && !appliesChanges(s));
  const holds = approvalHolds(
    stood.map(({ ask, met }) => ({ on: ask.on, met })),
    follows,
  );
  if (holds === null) return null;
  const why = stood.flatMap(({ ask, met }) => (met ? [] : [ask.why])).join('; ');
  const put: ApprovalHoldPut = {
    until: holds.runs,
    cards: holds.cards,
    gate: { step: name, try: n },
    why: why.length > WHY_CAP ? `${why.slice(0, WHY_CAP - 1)}…` : why,
    ...(actor ? { actor } : {}),
  };
  return put;
});

/** The run an approval names, refused `NotFound` where the store has none by its id. */
const runToApprove = Effect.fnUntraced(function* (id: string) {
  if (!(yield* (yield* RunDoor).runs.exists(RunId.read(id))))
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id },
        message: `no such run: ${id}. nemia approve takes a run by its id, as nemia get runs lists it: nemia approve <runId> <step>.`,
      }),
    );
  return yield* (yield* RunDoor).runs.read(RunId.read(id));
});

/** Who gave an answer and whose decision they say it was, as its record keeps them: each absent where it is not known. */
const givenBy = (actor: Actor | undefined, decided: Decided | undefined) => ({
  ...(actor ? { actor } : {}),
  ...(decided === undefined ? {} : { decided }),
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
 * Beside them it keeps what recent runs measured of those steps (`measured`), as the person was shown it; where that cannot be read the
 * approval is written without it, never refused for it.
 *
 * The approval carries the changes it declines and accepts (`declined`, `accepted`, each an applying node and an item's name,
 * `nemia approve --decline`, `--accept`): each must name an item listed behind the gate (`gateChanges`, a definition item judged by the
 * machinery first, `proposalsJudged`), and a change that widens access must be answered, and accepted only by a person, else it is
 * refused before anything is written (`answersRefused`): `Invalid` for an unlisted, doubled or unanswered one, `Forbidden` for one
 * an agent accepts. Every item not named and widening nothing stands as a yes, and declining all of them still approves the step.
 *
 * The approval carries the person's answers to the questions the step asked, and the note beside them, as data (`answers.said`), where
 * `message` is the words they became. Where the step asks questions an approval that answers none of them is refused `Invalid`, in words or
 * in none: nothing after the gate asks them again.
 *
 * At a gate that asks a yes for files (`gate: { files }`) the approval carries each file it accepts at its content: every one listed where
 * `files` names none; and the answer whole (`filesAnswer`), for what was accepted to be seen after. Refused while the files are not read,
 * or for an answer `fileAnswersRefused` refuses, a yes to a file the gate only shows among them. A file declined is no approval: it sends
 * the work back (`declineAtGate`).
 *
 * Where the step asks waits that are open (`x-shape: asks`), the approval puts a hold on the run until they are met, in its own
 * transaction (`holdFor`), so no pass falls between the two and a crash leaves both or neither; an ask never refuses the approval.
 *
 * Who approves (`caller`, where it is known) is kept on the approval as its `actor`; an approval given in-process keeps none; whose
 * decision it was (`decided`), where they say, beside it. At a gate that names a role the caller must hold it (`answerJudged`),
 * `Forbidden` before anything is written.
 *
 * Sending back is not this verb's: `nemia retry <run> <step> --message "<objection>"` — the try it files is one this approval does not
 * name. Fails with a refusal, the verb's or one a read threw; dies of anything else (`tried`).
 */
export const approveRun = Effect.fn('approve')(function* (
  id: string,
  stepName: string,
  message?: string,
  given: readonly StepBudget[] = [],
  caller?: ProposalCaller,
  answers: {
    readonly accepted: readonly ChangeAnswer[];
    readonly declined: readonly ChangeAnswer[];
    readonly said?: Pick<AnswersSaid, 'answers' | 'note'>;
    readonly decided?: Decided | undefined;
  } = { accepted: [], declined: [] },
  files: readonly (FileSaid & { readonly answer: 'accept' })[] = [],
) {
  const { accepted, declined, said, decided } = answers;
  const actor = caller && actorOf(caller);
  const run = yield* runToApprove(id);
  const steps = yield* stepsOf(run);
  const gated = steps.find((s) => s.name === stepName);
  yield* answerJudged(run, gated, caller);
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
  yield* answersOwed(run, gated, closeoutReader(views, run, steps)(stepName), said !== undefined);
  const filesSaid = yield* filesAnsweredAt(run, steps, gated, files, message);
  const proposed = proposedBudgets(gated, closeoutReader(views, run, steps)(stepName)).map((p) => ({ step: p.step, usd: p.usd }));
  const set = approvedCaps(proposed, given, laterSteps(steps, stepName));
  if ('refused' in set) return yield* Effect.fail(budgetsRefusal(id, stepName, set.refused));
  const refusedAnswers = yield* answersJudged(run, steps, stepName, closeoutReader(views, run, steps), answers, actor?.kind !== 'agent');
  if (refusedAnswers !== null) return yield* Effect.fail(answersRefusal(id, stepName, refusedAnswers));
  const caps = set.caps.map((c) => ({ step: c.step, usd: c.usd }));
  const wait = gateWait(run, stepName, tryOf(run, stepName));
  const at = new Date().toISOString();
  const granted: GateResult = {
    at,
    ...(message !== undefined ? { message } : {}),
    ...answersKept(said),
    ...(yield* budgetsKept(run, caps)),
    ...(declined.length ? { declined: declined.map((d) => ({ node: d.node, name: d.name })) } : {}),
    ...(accepted.length ? { accepted: accepted.map((d) => ({ node: d.node, name: d.name })) } : {}),
    ...filesGranted(run.steps[stepName], filesSaid?.accepted ?? [], {
      try: wait.try,
      at,
      message,
      actor,
      says: fileSaysOf(steps, stepName, closeoutReader(views, run, steps)),
    }),
    ...givenBy(actor, decided),
  };
  const approval: Approval = { step: wait.step, try: wait.try, ...granted };
  const hold = yield* holdFor(run, steps, approval, closeoutReader(views, run, steps)(stepName));
  const mark = yield* broughtBack(run);
  const written = yield* unlessRaced(id, (yield* WaitPoint).approve(wait, granted, hold ?? undefined, mark));
  if (!written.written) {
    const { stray } = written;
    const now = yield* door.runs.read(RunId.read(id));
    const asksAfter = yield* asksNow();
    const again = yield* tried(() => refusal(now, asksAfter));
    if (again) return yield* Effect.fail(approvalRefused(id, again));
    if (written.unheld) return yield* Effect.fail(unheldRefused(id, stepName));
    return yield* Effect.fail(approvalRefused(id, approvedAlready(id, stepName, approval.try, written.where, stray)));
  }
  return { run, approval, file: written.where, caps, above: aboveTheWorkflow(caps, ceilingsOf(steps)), hold } satisfies Approved;
});

/** The refusal of an approval whose hold the run no longer took once the approval came to be written. */
const unheldRefused = (id: string, stepName: string) =>
  approvalRefused(id, {
    cause: 'Raced',
    field: `steps[${stepName}]`,
    message: `${id} takes no hold now, and ${stepName}'s approval puts one for the waits it asks, so nothing was approved. See where it stands, then approve again: nemia get runs ${id}.`,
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
 * on it (`asks.takeBack`): never deleted. The hold that approval put is lifted in the same transaction (`approvalHoldLifts`); one a
 * person put stays. The step then waits at its gate again.
 *
 * Refused before anything is moved, exit 2, with what to do instead: a run not there (`NotFound`); and what `takeBackJudged` refuses
 * (`Conflict`) — a step the run does not have, one not approved, and one anything of which is filed. An approval
 * set aside between the look and the move (a pass found it spent) is refused as the look then refuses it.
 */
export const takeBackRun = Effect.fn('approve-off')(function* (id: string, stepName: string, caller?: ProposalCaller) {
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
  yield* answerJudged(
    run,
    steps.find((s) => s.name === stepName),
    caller,
  );
  const actor = caller && actorOf(caller);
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
