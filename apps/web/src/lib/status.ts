/**
 * A step's state, from the codes the api carries for it (`phase`, `reason`, and `on` and `via`, which qualify a wait and a question) — what
 * the run established, not only what its task settled — and how each state is drawn. The board never reads a state out of the sentence
 * beside them (`message`), which is shown as it comes. The words a person reads of a state are `words.ts`'s (`PERSON`): this chooses the
 * state and its colour. `cancelled` is a fact about the run rather than the step: a step to come on a run somebody called off never will,
 * and a step the cancellation stopped is `Stopped`.
 *
 * `held` is a fact about the run too: a person holds it until other runs land, or until they lift it (the CLI's `hold`), and a step at a
 * human gate asks nothing of anyone while it stands — every verb that would answer it is refused — so it is drawn `held`, never as waiting
 * on a person. A step not started under a hold is not filed until the hold lifts, yet keeps its state (`waiting`, `waiting-for-slot`) and
 * is drawn as any step not started: the run's own chip says why nothing moves, and the step's hover says it waits on the hold
 * (`stateWordsOf`). A step at work, asking through its harness (`asks-in-session`), checking, or settled keeps its state too: what is in
 * flight runs on. A verdict is still its own word, but a held run's verdict waits on the hold, not on you.
 */
import type { AnswerVia, CheckingOn, RunStepStatus, StepPhase, StepReason, WaitOn } from 'objects';

/**
 * A step's codes: its phase, its reason, what a `Waiting` waits on (`on`) and where an `AwaitingAnswer` is asked (`via`), each null on
 * any other reason. What the board reads a step's state from (`stepState`).
 */
export interface StepCodes {
  readonly phase: StepPhase;
  readonly reason: StepReason;
  readonly on: WaitOn | null;
  readonly via: AnswerVia | null;
  /**
   * Why its session, its check or its install, filed, waits for room to start (the api's `queuedFor`); absent or null where nothing waits.
   */
  readonly queuedFor?: RunStepStatus['queuedFor'];
  /**
   * What a step whose reason is `Checking` is on (the api's `checking`); absent for any other, and on a record made before it was served.
   */
  readonly checking?: RunStepStatus['checking'];
  /** A person's ask of the step the run has not picked up yet (the api's `pendingAsk`); absent where none waits. */
  readonly pendingAsk?: RunStepStatus['pendingAsk'];
}
import type { Stands } from '../../contracts/run-result.contract.ts';
import { container, dotted, filled, hairline, meaningOf, paint, ringed, type Hue } from 'ui/facts/meaning';

export type StepState =
  | 'working'
  | 'paused'
  | 'asks-in-session'
  | 'checking'
  | 'waiting-on-condition'
  | 'verified'
  | 'unverified'
  | 'blocked'
  | 'awaiting-approval'
  | 'exhausted'
  | 'over-budget'
  | 'budget-exhausted'
  | 'denied'
  | 'unsigned'
  | 'failed'
  | 'failed-check'
  | 'waiting'
  | 'waiting-for-slot'
  | 'queued'
  | 'held'
  | 'cancelled'
  | 'skipped'
  | 'omitted'
  | 'sent'
  | 'answer-sent'
  | 'unreadable'
  | 'unknown';

/**
 * What a person may do about a step that waits on them: answer its question (`answer`), approve it at its gate (`approve`, offered from
 * the api's words by `gateOffered`), press a fix the api serves of what stops it (`fix`), or answer the session asking through its
 * harness (`continue`). Null where nothing is asked of a person.
 */
type StepAnswer = 'answer' | 'approve' | 'fix' | 'continue';

/**
 * Whether the composer may say something to a step's session: `open` where the session is in flight or has yet to begin, `paused` where the
 * store's pause parked it, `unknown` where the engine has no record of its task, `ended` for the rest.
 */
type StepSay = 'open' | 'paused' | 'unknown' | 'ended';

/** What the board knows of a step in a state, from one row: who it waits on, where the box stands, what is offered, what may be said. */
interface StepFacts {
  /** Who the step waits on: a human gate, a session asking, work to try again that only a person sends; null where nobody. */
  readonly waits: 'gate' | 'session' | 'retry' | null;
  /** Where the step stands for the run page's result box. */
  readonly stands: Stands;
  /** What the run page offers a person about the step. */
  readonly answers: StepAnswer | null;
  /** Whether a say to the step's session is open, and if not, why. */
  readonly say: StepSay;
}

const row = (waits: StepFacts['waits'], stands: Stands, answers: StepFacts['answers'], say: StepSay) =>
  ({ waits, stands, answers, say }) satisfies StepFacts;

/**
 * Each state's facts, in one table: whether it waits on a person, what the result box says, what a person may do and whether a say is
 * open. Total: a state added fails the typecheck here until it has a row. `WAITS_ON_A_PERSON`, `AT_A_GATE`, the failures, `standsOf`,
 * `offersOf` and `sayable` read it; how a state is drawn (`stateDrawn`) and worded (`PERSON`) stay their own writers' tables, which
 * `test/status.test.ts` holds to this one.
 */
export const STEP_FACTS: Record<StepState, StepFacts> = {
  working: row(null, 'working', null, 'open'),
  paused: row(null, 'paused', null, 'paused'),
  'asks-in-session': row('session', 'yours', 'continue', 'open'),
  checking: row(null, 'working', null, 'ended'),
  'waiting-on-condition': row(null, 'awaiting', null, 'ended'),
  verified: row(null, 'done', null, 'ended'),
  unverified: row(null, 'done', null, 'ended'),
  sent: row(null, 'done', null, 'ended'),
  blocked: row('gate', 'yours', 'answer', 'ended'),
  'awaiting-approval': row('gate', 'yours', 'approve', 'ended'),
  exhausted: row('gate', 'yours', 'fix', 'ended'),
  'over-budget': row('gate', 'yours', 'fix', 'ended'),
  'budget-exhausted': row('gate', 'yours', 'fix', 'ended'),
  unsigned: row('retry', 'yours', 'fix', 'ended'),
  denied: row('retry', 'yours', 'fix', 'ended'),
  'failed-check': row('retry', 'yours', 'fix', 'ended'),
  failed: row(null, 'failed', null, 'ended'),
  unreadable: row(null, 'failed', null, 'ended'),
  waiting: row(null, 'toCome', null, 'open'),
  'waiting-for-slot': row(null, 'toCome', null, 'ended'),
  queued: row(null, 'queued', null, 'open'),
  'answer-sent': row(null, 'queued', null, 'ended'),
  held: row(null, 'toCome', null, 'ended'),
  cancelled: row(null, 'toCome', null, 'ended'),
  skipped: row(null, 'skipped', null, 'ended'),
  omitted: row(null, 'skipped', null, 'ended'),
  unknown: row(null, 'toCome', null, 'unknown'),
};

const statesWhere = (of: (facts: StepFacts) => boolean) =>
  new Set((Object.keys(STEP_FACTS) as StepState[]).filter((state) => of(STEP_FACTS[state])));

/**
 * The states that wait on a person's word: a session asking through its harness, a human gate (`AT_A_GATE`), and work to try again that
 * only a person can send (a refused try, an unsigned one, a failed check).
 */
const WAITS_ON_A_PERSON: ReadonlySet<StepState> = statesWhere((facts) => facts.waits !== null);

/**
 * A human gate: of the states that wait on a person, those final where the run goes no further until a person decides — a step that
 * signed off blocked, a step waiting at its gate for an approval (the CLI's `approve`), a loop out of rounds (the CLI's `round`), or a step
 * past its budget, over it or ended at it (`--budget`), whose way on is a person's word to spend more. What the CLI's `decide` calls a
 * blocked outcome, on the step's own word. Not a session asking through its harness, which is answered in it, nor a refused, unsigned or
 * failed try, which is work to try again (the CLI's `retry`).
 */
const AT_A_GATE: ReadonlySet<StepState> = statesWhere((facts) => facts.waits === 'gate');

/** The states of a step that failed and that no person's word makes go on. */
const FAILURES: ReadonlySet<StepState> = statesWhere((facts) => facts.stands === 'failed');

/**
 * Whether a step in `state` waits on a person's word (`WAITS_ON_A_PERSON`). On a run somebody called off, nobody waits any more.
 * @param state The step's state.
 * @param runCancelled Whether the run was called off.
 */
export const waitsOnPerson = (state: StepState, runCancelled: boolean) => WAITS_ON_A_PERSON.has(state) && !runCancelled;

/**
 * Whether a step in `state` waits at a human gate (`AT_A_GATE`), drawn with the gate's badge. Not on a run somebody called off.
 * @param state The step's state.
 * @param runCancelled Whether the run was called off.
 */
export const waitsAtGate = (state: StepState, runCancelled: boolean) => AT_A_GATE.has(state) && !runCancelled;

/**
 * The states whose task, filed, may wait for room to start: a session filed or at work, a step filed on nothing. A check's is `CHECKING`'s.
 */
const ROOM_WAITS: ReadonlySet<StepState> = new Set(['working', 'waiting']);

/**
 * A step's state from its codes, whether the run was called off, and whether a person holds the run: `held` for a state a hold stops
 * (`HELD_BY_A_HOLD`) on a run not called off, and `queued` where its session, filed, waits for memory, a slot or the
 * server's pause to start (`queuedFor`), or a command of its check has yet to start (`CHECKING`), so that a task the engine has not
 * admitted never reads as at work. On a run neither called off nor held, two come before all, since the codes still say what the step
 * said before: `queued` where the install it waits for has yet to start, which keeps a try or a round that is due from being filed, then
 * `answer-sent` where a person's ask of it waits for the run to pick it up (`pendingAsk`), which nobody answers twice. `runHeld` has
 * no default, so the compiler names every caller that has to say it: a caller that forgot the hold would draw a held run's gate as
 * asking a person.
 * @param codes The step's codes: its phase, reason, and what it waits on and via what.
 * @param runCancelled Whether the run was called off.
 * @param runHeld Whether a person holds the run.
 */
export function stepState(codes: StepCodes, runCancelled: boolean, runHeld: boolean) {
  const goesOn = !runCancelled && !runHeld;
  if (codes.queuedFor?.task === 'install' && goesOn) return 'queued';
  if (codes.pendingAsk && goesOn) return 'answer-sent';
  const coded = codeState(codes, runCancelled);
  const state = codes.queuedFor && codes.on === null && ROOM_WAITS.has(coded) ? 'queued' : coded;
  return runHeld && !runCancelled && HELD_BY_A_HOLD.has(state) ? 'held' : state;
}

/**
 * What a hold makes `held`: a step at a human gate (`waitsAtGate`) or work to try again (`unsigned`, `denied`, `failed-check`), whose
 * answer is refused while it stands, so that a held run's gate never reads as waiting on a person. Not a step not started (`waiting`,
 * `waiting-for-slot`), drawn as any step not started, whose hover says the hold (`stateWordsOf`): grey blocks on a run nothing of which
 * has started read as almost done.
 */
const HELD_BY_A_HOLD: ReadonlySet<StepState> = new Set([
  'blocked',
  'awaiting-approval',
  'exhausted',
  'over-budget',
  'budget-exhausted',
  'unsigned',
  'denied',
  'failed-check',
]);

/**
 * The state each reason is drawn as, before what qualifies it narrows it (`codeState`), but `Checking`, which `CHECKING` splits. Total: a
 * reason the api adds fails the typecheck here until it has a state. A step not filed — on another step or run, the checkout, the pause, or
 * nothing yet — is `waiting`; a question is `blocked`, a closeout's; a session that ended on its own word (`Succeeded`) is at most
 * `unverified`; one an operator or a cancel stopped is drawn `cancelled`; a node its route passed by is `skipped`, a step the run went on
 * without `omitted`, and a workflow node that filed its card `sent`.
 */
const STATE_OF: Record<Exclude<StepReason, 'Checking'>, StepState> = {
  Running: 'working',
  Paused: 'paused',
  CheckPassed: 'verified',
  Succeeded: 'unverified',
  AwaitingApproval: 'awaiting-approval',
  AwaitingAnswer: 'blocked',
  AwaitingRound: 'exhausted',
  AwaitingCondition: 'blocked',
  AwaitingPart: 'blocked',
  OverBudget: 'over-budget',
  BudgetExhausted: 'budget-exhausted',
  Denied: 'denied',
  Unsigned: 'unsigned',
  Failed: 'failed',
  CheckFailed: 'failed-check',
  Pending: 'waiting',
  Waiting: 'waiting',
  Stopped: 'cancelled',
  Skipped: 'skipped',
  Omitted: 'omitted',
  Sent: 'sent',
  UnreadableCloseout: 'unreadable',
  Unknown: 'unknown',
};

/**
 * The state of a step whose reason is `Checking`, by what its checks are on: at work only while a command of them runs here, whatever
 * another of them waits for; one that has yet to start is queued; and a condition another writes is waited on.
 */
const CHECKING: Record<CheckingOn, StepState> = { command: 'checking', start: 'queued', condition: 'waiting-on-condition' };

/**
 * A step's state from its codes alone, and whether the run was called off: `STATE_OF`, but `CHECKING` for a step under its checks, at
 * rest where the record says nothing of them, `unreadable` for a step whose record the api
 * could not judge (`Unknown` in phase `failed`), `cancelled` for a step to come on a run called off, `asks-in-session` for a question its
 * session asks (`AwaitingAnswer` via `session`), and `waiting-for-slot` for a wait on the limit on runs in flight (`Waiting` on `limit`).
 */
function codeState({ phase, reason, on, via, checking = 'start' }: StepCodes, runCancelled: boolean) {
  if (phase === 'failed' && reason === 'Unknown') return 'unreadable';
  if (phase === 'pending' && runCancelled) return 'cancelled';
  if (reason === 'AwaitingAnswer' && via === 'session') return 'asks-in-session';
  if (reason === 'Waiting' && on === 'limit') return 'waiting-for-slot';
  return reason === 'Checking' ? CHECKING[checking] : STATE_OF[reason];
}

/**
 * Final, and a follower may be filed on it — `satisfiesAfter` in agent-orchestrator: verified, done on its own word, or a workflow node
 * that filed its card.
 * @param state The step's state.
 */
export const satisfiesAfter = (state: StepState) => state === 'verified' || state === 'unverified' || state === 'sent';

/** How a state is drawn: the hue that says its meaning, the form the hue takes, and what marks it beside its colour. */
export interface Drawn {
  readonly hue: Hue;
  readonly form: 'filled' | 'container' | 'ringed' | 'dotted' | 'hairline';
  readonly mark?: string;
}

const GATE: Drawn = { hue: 'yours', form: 'filled', mark: 'font-semibold' };

/**
 * Each state's meaning, of the look's five, and its form. `yours`, filled and bold, for a state that waits at a human gate
 * (`waitsAtGate`), the only filled accent; `yours` for a session asking, and ringed for work to try again, not a question (`unsigned`,
 * `denied`, `failed-check`). `alive` for a session, or a command of its check, that runs on this machine. `failure` for a failure that no
 * person's word mends and nothing else. The rest is at rest or done: sage, ringed, for a check that waits on a condition another writes,
 * sage for a step that is done (ringed when only its own word says so, and `StatusChip` marks it too) and a step to come, a hairline; grey
 * for a step a person holds, one called off, and, dotted, one the engine does not know, grey ringed and italic for a node its route passed
 * by or a step the run went on without, sage filled for a workflow node that filed its card, and grey ringed for a
 * session the store's pause parked between two calls, for a step whose answer is sent and not picked up yet (`answer-sent`), and for a
 * session or a check queued for room on the machine (`queued`).
 * Both say `queued` but are drawn apart: a step waiting for a run slot (`waiting-for-slot`) is not filed yet, so it is drawn as every step
 * to come, a hairline; a `queued` step was filed and the engine holds it back, so it is drawn at rest, as the pause's parked session is.
 */
export const stateDrawn: Record<StepState, Drawn> = {
  working: { hue: 'alive', form: 'container' },
  paused: { hue: 'grey', form: 'ringed' },
  'asks-in-session': { hue: 'yours', form: 'container' },
  checking: { hue: 'alive', form: 'container' },
  'waiting-on-condition': { hue: 'sage', form: 'ringed' },
  verified: { hue: 'sage', form: 'filled' },
  unverified: { hue: 'sage', form: 'ringed' },
  blocked: GATE,
  'awaiting-approval': GATE,
  exhausted: GATE,
  'over-budget': GATE,
  'budget-exhausted': GATE,
  unsigned: { hue: 'yours', form: 'ringed' },
  denied: { hue: 'yours', form: 'ringed' },
  failed: { hue: 'failure', form: 'container' },
  'failed-check': { hue: 'yours', form: 'ringed' },
  waiting: { hue: 'sage', form: 'hairline' },
  'waiting-for-slot': { hue: 'sage', form: 'hairline' },
  queued: { hue: 'grey', form: 'ringed' },
  'answer-sent': { hue: 'grey', form: 'ringed' },
  held: { hue: 'grey', form: 'filled' },
  cancelled: { hue: 'grey', form: 'container', mark: 'line-through' },
  skipped: { hue: 'grey', form: 'ringed', mark: 'italic' },
  omitted: { hue: 'grey', form: 'ringed', mark: 'italic' },
  sent: { hue: 'sage', form: 'filled' },
  unreadable: { hue: 'failure', form: 'dotted' },
  unknown: { hue: 'grey', form: 'dotted' },
};

const FORMS = { filled, container, ringed, dotted } as const;

/** The classes of one drawing: its form in its hue, then its mark. */
export const classOf = ({ hue, form, mark }: Drawn) => [form === 'hairline' ? hairline : FORMS[form][hue], mark].filter(Boolean).join(' ');

/**
 * The states of `table` that break the look's rule, each with why; none for a table that keeps it. A state that waits on a person
 * (`waitsOnPerson`: a gate, a session asking, work to try again, a failed check) is `yours`; a failure is `failure`, and no other state is.
 * @param table How each state is drawn.
 */
export function brokenMeanings(table: Record<StepState, Drawn>) {
  const states = Object.keys(table) as StepState[];
  return states.flatMap((state) => {
    const meaning = meaningOf(table[state].hue);
    if (waitsOnPerson(state, false)) return meaning === 'yours' ? [] : [`${state} waits on a person and is ${meaning}, not yours`];
    if (FAILURES.has(state)) return meaning === 'failure' ? [] : [`${state} is a failure and is ${meaning}`];
    if (meaning === 'yours') return [`${state} waits on nobody and is yours`];
    return meaning === 'failure' ? [`${state} is no failure and is drawn as one`] : [];
  });
}

const each = (table: Record<StepState, Drawn>, of: (drawn: Drawn) => string) => {
  const entries = (Object.keys(table) as StepState[]).map((state) => [state, of(table[state])] as const);
  return Object.fromEntries(entries) as Record<StepState, string>;
};

/** The chip's classes for each state, from `stateDrawn`. */
export const stateClass: Record<StepState, string> = each(stateDrawn, classOf);

/** Each state's colour outside Tailwind, its meaning's: what the minimap fills a step with. */
export const statePaint: Record<StepState, string> = each(stateDrawn, (drawn) => paint[drawn.hue]);
