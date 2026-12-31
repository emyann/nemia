/**
 * What a step needs from a person, as the board says it, and what the run's page offers to answer it with. Pure.
 *
 * The facts are the api's — a closeout's `needs`, a session the harness blocked and, on a run's detail, what it said last, what the CLI's
 * `ls` asks of you for a step at its gate (`approve plan`), `waitingOnYou`, a try a person `asked` for — which are the package's and the
 * engine's. The words that join the first two to a step, `asks` and `blocked by the harness`, are the board's: the package has none for
 * them.
 */
import type { Question } from 'ui/facts/closeoutParts';
import type { StepCloseout } from './api/tries.ts';
import type { RunView } from './api/judged.ts';
import type { RunToDecide } from './api/judged.ts';
import type { RunDetail, StepView } from './runView';
import type { AskTaken } from '../../contracts/ask-taken.contract.ts';
import { STEP_FACTS, stepState, waitsOnPerson, type StepState } from './status.ts';
import type { Frozen } from 'ui/facts/frozen';
import type { StepStatusWord } from 'objects';
import { blockingOf, type Blocking } from './blocking.ts';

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
  omitted: false,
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
 * What a run's page offers for a step, by why it waits (`case`):
 *
 *   fix       something stops it: the api's fixes of each blocker (`blocking`), its checks', its own and its stopped parts', to press
 *   answer    it signed off blocked: an answer to its `needs`, carried into a continue, or a fresh session — and where its closeout asks
 *             questions as data (`StepCloseout.questions`), those, every field's in the schema's order, answered by choosing.
 *             `blocking`, on it and on a raise, is what the api offers beside the answer: the failed check from before the question, to
 *             run again; left out where it offers nothing
 *   raise     it signed off blocked past its budget: the same answer, whose try has to carry a raise of its cap past `above` (`StepRaise`).
 *             `message` is its word, with the amounts
 *   continue  the harness blocked its session, with nothing signed: a continue, with something to say if you like, which the package takes
 *             as the CLI's `retry` does — the tick stops the session, then files the try. Its part offers it, beside what the session
 *             said last
 */
export type Offer =
  | { step: string; case: 'fix'; blocking: readonly Blocking[] }
  | { step: string; case: 'answer'; needs: string | null; questions: readonly Frozen<Question>[]; blocking?: readonly Blocking[] }
  | {
      step: string;
      case: 'raise';
      message: string;
      needs: string | null;
      questions: readonly Frozen<Question>[];
      blocking?: readonly Blocking[];
      above: number;
      said: string;
    }
  | { step: string; case: 'continue' };

/** Why a step waits, as its offer says it. */
export type OfferCase = Offer['case'];

/** What a step's part answers with a row (`AnswerRow`): every offer but `continue`, which its part makes with `Continue`. */
export type Answer = Exclude<Offer, { case: 'continue' }>;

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
  filesGone: run.pruned !== null && (run.pruned.artifacts !== null || run.pruned.work !== undefined),
  named: run.waitingOnYou.includes(step),
  waits: waitsOnPerson(state, false),
});

/**
 * The offers of a run's page, in the run's order: one per step waiting on you that asks something, one per step something stops, and one
 * per session the harness blocked. A session the harness blocked is not waiting on you in the package's words — it asked nothing — and is
 * offered Continue all the same. A step that signed off blocked is offered its answer, with a raise of its cap where its next try is
 * refused without one (`raise`), and beside it the fixes the api serves of it. Any other is offered the fixes the api serves of it
 * (`blockingOf`), which are there only while the run takes them: a join, those of each stopped part, and never an answer. None for a step a
 * person's ask is sent of and not picked up: that is drawn sent (`sentAt`, lib/sent.ts). Nothing on a run called off, and nothing on a
 * run a person holds (the CLI's `hold`): the package refuses every one of these verbs on it (`heldRefusal`), so an offer would be a
 * button that fails. A run without `holding` is taken for one nobody holds. A torn-down run that kept its files is offered what each
 * step's own state waits for (`askTaken`), since the api names no step of it as waiting: a new try cuts its worktree again.
 * @param run The run's detail: its steps, the steps waiting on you, when it was called off, whether it was torn down and who holds it.
 */
export function offersOf(run: Offerable) {
  const calledOff = run.cancelledAt !== null;
  const held = run.holding != null;
  if (calledOff || held) return [] satisfies Offer[];
  return run.steps.flatMap<Offer>((step) => {
    if (step.pendingAsk) return [];
    if (atHarness(step)) return [{ step: step.name, case: 'continue' }];
    const blocking = blockingOf(step);
    const state = stepState(step, false, false);
    const own = step.raise ? answersAsk(step.raise.own) : STEP_FACTS[state].answers === 'answer';
    if (!own || step.reason === 'AwaitingPart') return blocking.length > 0 ? [{ step: step.name, case: 'fix', blocking }] : [];
    if (!askTaken({ calledOff, held, ...askedFacts(run, step.name, state) })) return [];
    const beside = blocking.length > 0 ? { blocking } : {};
    const asked = { step: step.name, needs: step.needs, questions: askedIn(step.closeout), ...beside };
    return step.raise
      ? [{ ...asked, case: 'raise', message: step.message, above: step.raise.above, said: step.raise.said }]
      : [{ ...asked, case: 'answer' }];
  }) satisfies Offer[];
}

/**
 * The amount a raise's box starts at: the first whole dollar above what the package says the budget has to pass (`StepRaise.above`) — $5
 * for a step whose tries cost $4.25, $4 for one ended at a $3 cap. A person changes it; the package refuses one not above, in its words.
 * @param above The amount the budget has to pass, in dollars.
 */
export const raiseTo = (above: number) => Math.floor(above) + 1;

/**
 * The offers a row draws, in the run's order: every offer but Continue (`Answer`).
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
