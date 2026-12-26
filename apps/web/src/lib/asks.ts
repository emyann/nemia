/**
 * What a step needs from a person, as the board says it, and what the run's page offers to answer it with. Pure.
 *
 * The facts are the api's — a closeout's `needs`, a session the harness blocked and, on a run's detail, what it said last, what the CLI's
 * `ls` asks of you for a step at its gate (`approve plan`), `waitingOnYou`, a try a person `asked` for — which are the package's and the
 * engine's. The words that join the first two to a step, `asks` and `blocked by the harness`, are the board's: the package has none for
 * them.
 */
import type { Question, StepCloseout } from './api/tries.ts';
import type { RunView } from './api/judged.ts';
import type { RunToDecide } from './api/judged.ts';
import type { RunDetail, StepView } from './runView';
import type { AskTaken } from '../../contracts/ask-taken.contract.ts';
import { STEP_FACTS, stepState, waitsOnPerson, type StepState } from './status.ts';
import type { Frozen } from './frozen.ts';
import type { RetryMode, StepStatusWord } from 'objects';
import { blockingOf, rechecksIn, type Blocking } from './blocking.ts';
import { failedCheckOf, failedInputOf } from './failedCheck.ts';

/** Whether a step's own word is a question put to a person: only `blocked`, a step that signed off asking. */
const OWN_ASKS: Readonly<Record<StepStatusWord, boolean>> = {
  pending: false,
  running: false,
  blocked: true,
  unsigned: false,
  checking: false,
  verified: false,
  unverified: false,
  'awaiting approval': false,
  exhausted: false,
  'over budget': false,
  'budget exhausted': false,
  denied: false,
  'failed (check)': false,
  failed: false,
  stopped: false,
  lost: false,
  skipped: false,
  sent: false,
  joining: false,
  'part stopped': false,
  joined: false,
};

/**
 * Whether a raise's try answers a question the step asked: its own word is the one of a step that signed off blocked.
 * @param own The step's word under its budget, or null on a raise of a loop's round.
 */
export const answersAsk = (own: StepStatusWord | null) => own !== null && OWN_ASKS[own];

/** A step as the list gives it, or as a run's detail does, with what a session the harness blocked said last. */
type NeedsStep = Pick<RunView['steps'][number], 'name' | 'needs' | 'reason' | 'via' | 'waitingFor' | 'approve'> & {
  lastLine?: string | null;
};

/** Whether a step's harness stopped its session to ask, and no closeout signed off blocked: codes `AwaitingAnswer` via `session`. */
const atHarness = (step: Pick<NeedsStep, 'reason' | 'via'>) => step.reason === 'AwaitingAnswer' && step.via === 'session';

/**
 * What one step needs from a person: the question it signed off blocked with; that the harness blocked its session — with what that harness
 * says it waits for where it says anything (`waitingFor`, the package's words, on the list as on the detail), and what the session said
 * last where the api read it (a run's detail), null where it did not (the list) or the session said nothing; or, at its gate, its approval
 * — `said` in the CLI `ls`'s words, `approve plan`.
 */
export type Need =
  | { step: string; kind: 'asks'; needs: string }
  | { step: string; kind: 'harness'; waitingFor: NeedsStep['waitingFor']; lastLine: string | null }
  | { step: string; kind: 'approve'; said: string };

/** The harness's own half of such a need, in the order a person reads it: what it waits for, then what the session said last. */
const harnessSaid = (need: Extract<Need, { kind: 'harness' }>) => [need.waitingFor?.words, need.lastLine].filter(Boolean).join(' · ');

/**
 * A step's need, or null. The question of a step that signed off blocked, while it waits on you — not once a person has asked for its
 * next try, which takes it out of `waitingOnYou`. Its approval, for a step waiting at its gate, while it waits on you — not once it is
 * approved, nor sent back. That the harness blocked its session, for as long as it does. Nothing on a run called off: nobody is waiting
 * for the answer any more.
 * @param step The step, as the list or a run's detail gives it.
 * @param waitingOnYou Whether the run's `waitingOnYou` names the step.
 * @param runCancelled Whether the run was called off.
 */
export function needOf(step: NeedsStep, waitingOnYou: boolean, runCancelled: boolean) {
  if (runCancelled) return null satisfies Need | null;
  if (atHarness(step))
    return { step: step.name, kind: 'harness', waitingFor: step.waitingFor, lastLine: step.lastLine ?? null } satisfies Need | null;
  if (step.approve && waitingOnYou) return { step: step.name, kind: 'approve', said: step.approve } satisfies Need | null;
  if (step.needs && waitingOnYou) return { step: step.name, kind: 'asks', needs: step.needs } satisfies Need | null;
  return null satisfies Need | null;
}

/**
 * Each step's need, in the run's order: what the Factory's card says.
 *
 * Without the step whose gate the run's to-decide line already says, as the CLI's `ls` leaves it out of `→ waiting on you`
 * (cli/main.ts): that line names the step and the command that approves it, and the same step is not asked for twice.
 * @param run The run: its steps, the steps waiting on you, when it was called off, and its to-decide line where it has one.
 */
export const needsOf = (
  run: Frozen<Pick<RunView, 'cancelledAt' | 'waitingOnYou'> & { steps: readonly NeedsStep[]; toDecide?: RunToDecide | null }>,
) => {
  const decided = run.toDecide?.kind === 'approve' ? run.toDecide.step : null;
  return run.steps.flatMap((step) => {
    const need = needOf(step, run.waitingOnYou.includes(step.name), run.cancelledAt !== null);
    return need && !(need.kind === 'approve' && need.step === decided) ? [need] : [];
  }) satisfies Need[];
};

/**
 * A need as its step's node says it, under the step's name: `asks: <needs>`, `blocked by the harness: <what it waits for> · <what it said
 * last>` — and at a gate, the CLI `ls`'s own words, which name the step: `approve plan`. The wait before the last line: it is why the
 * session has not moved, and the line is only the last thing it happened to say.
 *
 * What a person does about the wait is not here — a card has one line and a node has one line, and `advice` needs its own (the step's
 * part, `PartAsks`).
 * @param need The step's need.
 */
export const needText = (need: Need) => {
  if (need.kind === 'asks') return `asks: ${need.needs}`;
  if (need.kind === 'approve') return need.said;
  const said = harnessSaid(need);
  return `blocked by the harness${said ? `: ${said}` : ''}`;
};

/**
 * A need as a step's node says it, which has one line about thirty characters wide and truncates: for a session the harness blocked with
 * a wait on it, the wait alone (`waiting for a permission prompt`). It is the one fact this page has nowhere else at a glance — the chip
 * above the line already says the session asks, and `blocked by the harness: ` is twenty-four characters, which would leave room for a
 * few of the wait's. The whole of it, with what the session said last, is the line's `title`
 * and the step's part's. Every other need, and a harness that said nothing about what for, reads as it does anywhere else.
 * @param need The step's need.
 */
export const needNodeText = (need: Need) => (need.kind === 'harness' && need.waitingFor ? need.waitingFor.words : needText(need));

/**
 * A need with the step it is of, as the card says it: `implement asks: <needs>`, `implement is blocked by the harness: <…>`,
 * and `approve plan`, whose words name their step already.
 * @param need The step's need.
 */
export const needLine = (need: Need) =>
  need.kind === 'approve' ? need.said : `${need.step} ${need.kind === 'asks' ? '' : 'is '}${needText(need)}`;

/**
 * Whether a step's section offers its gate — Approve and Send back — beside what it handed on: it waits at its gate on you, as the CLI's
 * `ls` asks it (`approve plan`), on a run nobody called off. Only words offer it: a step approved or sent back carries none, and neither
 * does a run from an api that has no approve route, whose `approve` is not there at all (the read refuses such an object first,
 * `runObjectQuery`).
 * @param step The step, its `approve` words read.
 * @param runCancelled Whether the run was called off.
 */
export const gateOffered = (step: Pick<StepView, 'approve'>, runCancelled: boolean) => Boolean(step.approve) && !runCancelled;

/**
 * Where a step's section is on its run's page, as a URL's hash: what the run's asks link to, where its part answers them.
 * @param step The step's name.
 */
export const stepAnchor = (step: string) => `step-${step}`;

/**
 * The questions a step's closeout asks as data, each of its question fields in turn, in the schema's order; none without a closeout.
 * @param closeout The step's closeout, or null or undefined where it has none.
 */
export const askedIn = (closeout: Frozen<Pick<StepCloseout, 'questions'>> | null | undefined) =>
  closeout?.questions.flatMap((a) => a.questions) ?? [];

/**
 * What a run's page offers for a step, by why it waits (`case`), each with the command it presses (`kind`), whose line is the api's
 * (`step.commands[kind]`): the board spells no verb itself.
 *
 *   answer     it signed off blocked: an answer to its `needs`, carried into a continue, or a fresh session — and where its closeout asks
 *              questions as data (`StepCloseout.questions`), those, every field's in the schema's order, answered by choosing
 *   try-again  it was refused by its check, or it ended without its closeout: another session, with something to say if you like —
 *              and where a check did not pass, the check run again; first, when it did not finish
 *   denied     its harness denied its try a call, and it says `denials: fail`: another session, a new one first, as the CLI's `decide`
 *              offers it — the run's `allowedTools:` is frozen, so a try is denied the same call again. `calls` is the line naming them
 *              (`StepNeeds.denied`), and `judged` whether any of them was judged: a call nobody judged needs no allow, and a new try may
 *              pass
 *   raise      a try of it, or its loop's round, has to carry a raise of its cap (`StepRaise`): over its budget, ended at it, or a check
 *              that did not finish past it. With its try — the CLI's `retry --budget`, a continue or a new session, and for a step that
 *              signed off blocked the answer to its `needs` beside it (`--message`), or its check again, which needs no raise — or with
 *              its loop's round, the CLI's `retry --round --budget`. `message` is its word, with the amounts; `unfinished` whether its
 *              check did not finish
 *   send-back  it failed past a loop whose work can be done again (`RunStep.sendBack`): that work sent back with what to fix, or its check
 *              run again — never a session of its own. `loop` is the step that closes the loop, `said` why it failed, whole
 *   continue   the harness blocked its session, with nothing signed: a continue, with something to say if you like, which the package takes
 *              as the CLI's `retry` does — the tick stops the session, then files the try. Its part offers it, beside what the session
 *              said last
 *   enough     a loop out of rounds, waiting on you: its work taken as it stands, with your reason — the CLI's `approve` of a loop
 *
 * A try, a raise and a send-back carry what stops the step now (`blocking`, each check with the api's fixes of it), which the row draws
 * first, with its own controls folded under them.
 *
 * Every case but `enough` presses `retry`; no case presses `say` yet. A raise carries `questions` as an answer does (`askedIn`): what its
 * closeout asks as data, which a raise of a step that signed off blocked answers by choosing, beside the budget, rather than in words.
 */
export type Offer =
  | { step: string; case: 'answer'; kind: 'retry'; needs: string | null; questions: readonly Frozen<Question>[] }
  | {
      step: string;
      case: 'try-again';
      kind: 'retry';
      recheck: boolean;
      unfinished: boolean;
      blocking: readonly Blocking[];
    }
  | { step: string; case: 'denied'; kind: 'retry'; calls: string | null; judged: boolean }
  | ({
      step: string;
      case: 'raise';
      kind: 'retry';
      message: string;
      needs: string | null;
      unfinished: boolean;
      questions: readonly Frozen<Question>[];
      blocking: readonly Blocking[];
    } & NonNullable<StepView['raise']>)
  | { step: string; case: 'send-back'; kind: 'retry'; loop: string; said: string; blocking: readonly Blocking[] }
  | { step: string; case: 'continue'; kind: 'retry' }
  | { step: string; case: 'enough'; kind: 'approve' };

/** Why a step waits, as its offer says it. */
export type OfferCase = Offer['case'];

/** What a step's part answers with a row (`AnswerRow`): every offer but `continue`, which its part makes with `Continue`. */
export type Answer = Exclude<Offer, { case: 'continue' }>;

/**
 * The answers a row of the Decide section asks with: every one but a raise and a send-back, each with its own row (`RaiseRow`,
 * `SendBackRow`).
 */
export type RowAnswer = Extract<Answer, { case: 'answer' | 'try-again' | 'denied' }>;

/**
 * The ways an answer's box offers: a new session first where denied; its check run again last where a check stopped it, and not at all
 * where a fix of what stops the step runs it already.
 * @param offer The row's answer.
 */
export const modesOf = (offer: RowAnswer) => {
  if (offer.case === 'denied') return ['fresh', 'continue'] satisfies RetryMode[] as RetryMode[];
  const rechecks = offer.case === 'try-again' && offer.recheck && !rechecksIn(offer.blocking);
  return ['continue', 'fresh', ...(rechecks ? ['recheck' as const] : [])] satisfies RetryMode[] as RetryMode[];
};

/**
 * The way an answer's box starts on: its check run again where it did not finish and the box offers it, a new session where denied, else
 * the session continued (`retries:`'s own way).
 * @param offer The row's answer.
 */
export const modeAt = (offer: RowAnswer) =>
  (offer.case === 'denied'
    ? 'fresh'
    : offer.case === 'try-again' && offer.unfinished && modesOf(offer).includes('recheck')
      ? 'recheck'
      : 'continue') satisfies RetryMode as RetryMode;

/**
 * Whether a step may be offered an answer: one the api names as waiting on a person, and, on a torn-down run that kept its files, whose
 * steps the api names none of, one whose own state waits on a person. Proved by `contracts/ask-taken.contract.ts`.
 * @param facts Whether the run was called off, is held, was torn down and lost its files, whether the api names the step, and whether the
 * step's state waits.
 * @public tsverify proves it through this export.
 */
export const askTaken: AskTaken = (facts) => {
  if (facts.calledOff || facts.held || (facts.tornDown && facts.filesGone)) return false;
  return facts.named || (facts.tornDown && facts.waits);
};

/** A run that can be offered anything: called off or held by a person, it is offered nothing. */
type Offerable = Pick<RunDetail, 'cancelledAt' | 'waitingOnYou' | 'pruned' | 'steps'> & { holding?: RunDetail['holding'] };

/** What `askTaken` reads of the step `step` of `run`, standing in `state`, besides the call-off and the hold. */
const askedFacts = (run: Offerable, step: string, state: StepState) => ({
  tornDown: run.pruned !== null,
  filesGone: run.pruned !== null && run.pruned.artifacts !== null,
  named: run.waitingOnYou.includes(step),
  waits: waitsOnPerson(state, false),
});

/** What the harness refused a denied step's try, as its offer says it: the line naming the calls, and whether any was judged. */
const refusedOf = ({ denied }: Pick<StepView, 'denied'>) => ({ calls: denied?.words ?? null, judged: Boolean(denied?.calls.length) });

/**
 * The offers of a run's page, in the run's order: one per step waiting on you that a try or an approval can answer, and one per session
 * the harness blocked. A session the harness blocked is not waiting on you in the package's words — it asked nothing — and is offered
 * Continue all the same. A loop out of rounds is offered `enough`, its work taken as it stands; going round once more is the Decide
 * section's command to copy. A step the api carries a raise for (`raise`) is offered that, whatever its word: over its budget its word is
 * `over budget`, whether it signed off blocked, ended unsigned or was refused by its check, and a check that did not finish past its
 * budget reads as any such check — and a try of either that files a session is refused without the raise.
 * A step whose check failed, past a loop its work can go back to (`sendBack`), is offered that beside the check run again, in place of a
 * session of its own. None where the package takes none: the target of a loop held on its budget goes again with its looping step's round,
 * whose row that is. None for a join, whose stopped part's own run is what is tried again or released. None for a step whose next try a
 * person already asked for: that is a note (`askedOf`). Nothing on a run called off, and nothing on a run a person holds (the CLI's
 * `hold`): the package refuses every one of these verbs on it (`heldRefusal`), so an offer would be a button that fails. A run without
 * `holding` is taken for one nobody holds. A torn-down run that kept its files is offered what each step's own state waits for
 * (`askTaken`), since the api names no step of it as waiting: a new try cuts its worktree again.
 * @param run The run's detail: its steps, the steps waiting on you, when it was called off, whether it was torn down and who holds it.
 */
export function offersOf(run: Offerable) {
  const calledOff = run.cancelledAt !== null;
  const held = run.holding != null;
  return run.steps.flatMap<Offer>((step) => {
    if (step.asked || step.reason === 'AwaitingPart') return [];
    if (atHarness(step)) return calledOff || held ? [] : [{ step: step.name, case: 'continue', kind: 'retry' }];
    const state = stepState(step, false, false);
    if (!askTaken({ calledOff, held, ...askedFacts(run, step.name, state) })) return [];
    const unfinished = step.check?.verdict?.result === 'unfinished';
    const blocking = blockingOf(step);
    if (step.raise) {
      const questions = askedIn(step.closeout);
      return [
        {
          step: step.name,
          case: 'raise',
          kind: 'retry',
          message: step.message,
          needs: step.needs,
          unfinished,
          questions,
          blocking,
          ...step.raise,
        },
      ];
    }
    const answers = STEP_FACTS[state].answers;
    if (answers === 'answer') {
      return [{ step: step.name, case: 'answer', kind: 'retry', needs: step.needs, questions: askedIn(step.closeout) }];
    }
    if (answers === 'recheck') {
      if (step.sendBack) {
        const said = failedCheckOf(failedInputOf(step.check))?.whole ?? step.note ?? step.message;
        return [{ step: step.name, case: 'send-back', kind: 'retry', loop: step.sendBack.step, said, blocking }];
      }
      return [{ step: step.name, case: 'try-again', kind: 'retry', recheck: true, unfinished, blocking }];
    }
    if (answers === 'retry')
      return [{ step: step.name, case: 'try-again', kind: 'retry', recheck: false, unfinished: false, blocking: [] }];
    if (answers === 'denied') return [{ step: step.name, case: 'denied', kind: 'retry', ...refusedOf(step) }];
    if (answers === 'enough') return [{ step: step.name, case: 'enough', kind: 'approve' }];
    return [];
  }) satisfies Offer[];
}

/**
 * The try a person asked for of `step`, which the next tick files, as the CLI `ls`'s note says it — none for a step nobody asked a try
 * of, and none on a run called off or held, which files nothing. A note beside the step, never an offer: there is nothing left to choose.
 * @param run The run's detail: its steps, when it was called off and who holds it.
 * @param step The step's name.
 */
export function askedOf(run: Offerable, step: string) {
  if (run.cancelledAt !== null || run.holding != null) return null;
  const asked = run.steps.find((s) => s.name === step);
  return asked?.asked ? { try: asked.asked.try, note: asked.note } : null;
}

/**
 * The amount a raise's box starts at: the first whole dollar above what the package says the budget has to pass (`StepRaise.above`) — $5
 * for a step whose tries cost $4.25, $4 for one ended at a $3 cap. A person changes it; the package refuses one not above, in its words.
 * @param above The amount the budget has to pass, in dollars.
 */
export const raiseTo = (above: number) => Math.floor(above) + 1;

/**
 * The offers answered by a row, in the run's order: every offer but Continue (`Answer`).
 * @param run The run's detail: its steps, the steps waiting on you, when it was called off and who holds it.
 */
export const answersOf = (run: Offerable) => offersOf(run).filter((offer): offer is Answer => offer.case !== 'continue');

/**
 * A try the api has just taken, as the board says it until the run is read again and the step's note says it in the CLI `ls`'s words: what
 * the tick does with it — for a step whose session the harness blocked (`stopFirst`, the package's), stop that session first.
 * @param asked The try the api took: its number, and whether the tick stops a blocked session first.
 */
export const askedSaid = (asked: { try: number; stopFirst: boolean }) =>
  `try ${asked.try} asked — ${asked.stopFirst ? 'stopping its blocked session, then the tick files it' : 'the next tick files it'}`;
