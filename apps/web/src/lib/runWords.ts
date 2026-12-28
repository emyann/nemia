/**
 * The runs page's plain words, without React: the one sentence a waiting run says, by the kind of its wait; how long ago something was;
 * and what a run's rail of steps says aloud. Each sentence is built from the row's steps and their
 * names alone: what the api advises a person to type is never repeated here. The words themselves are `words.ts`'s; this reads the row
 * and composes them. Pure.
 */
import { format, formatDistanceStrict, isSameDay, isSameYear } from 'date-fns';
import type { RunView } from './api/judged.ts';
import type { NowStands } from '../../contracts/now-chip.contract.ts';
import { chipTone, nowStandsOf, type ChipTone } from './nowChip.ts';
import { actorWords, askingWords, joinCountWords, type WaitOn } from 'objects';
import { joinSaid, partsNeeding, type JoinRead, type PartNeeding } from './joinSays.ts';
import { resultNodesOf, resultSourceOf, type ResultRun } from './runOverview.ts';
import { sentPieces, sentSaid } from './sentWords.ts';
import { STEP_FACTS, stepState, waitsOnPerson, type StepState } from './status.ts';
import { timeOfDay, unreadable, UNREADABLE, zoneOf } from './timeOfDay.ts';
import { durationWords } from './duration.ts';
import { queuedWords } from './queued.ts';
import { failedCheckOf, failedInputOf } from './failedCheck.ts';
import type { Frozen } from './frozen.ts';
import { awaitedNow, type Awaited } from './waitLine.ts';
import { blockingOf, hasFix } from './blocking.ts';
import { ANY_WAIT, NOW_WORDS, OPENS, PERSON, RUN_WAITS, stateWordsOf, type Wait as Waited } from './words.ts';

/** Every kind of wait on a person the page has a sentence for. */
export const WAIT_KINDS = [
  'approve',
  'answer',
  'check',
  'unfinished',
  'unsigned',
  'denied',
  'rounds',
  'budget',
  'condition',
  'hold',
  'after',
  'part',
] as const;

/** A kind of wait on a person. */
export type WaitKind = (typeof WAIT_KINDS)[number];

/**
 * The kind of wait each state of a step is, none for a state the api lists no step in as waiting on a person: a session that asks is a run
 * still in flight there, which the rail's Runs count does not count, and a held run's steps are named by none of its rows, whose wait is
 * the hold's own.
 */
export const waitKindOf: Record<StepState, WaitKind | null> = {
  working: null,
  paused: null,
  'asks-in-session': null,
  checking: null,
  'waiting-on-condition': null,
  verified: null,
  unverified: null,
  blocked: 'answer',
  'awaiting-approval': 'approve',
  exhausted: 'rounds',
  'over-budget': 'budget',
  'budget-exhausted': 'budget',
  denied: 'denied',
  unsigned: 'unsigned',
  failed: null,
  'failed-check': 'check',
  waiting: null,
  'waiting-for-slot': null,
  queued: null,
  'answer-sent': null,
  held: null,
  cancelled: null,
  skipped: null,
  sent: null,
  unreadable: null,
  unknown: null,
};

/** A step of a row as the words read it: its name, its codes, and its check's verdict. */
type CodedStep = Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'verdict'> &
  Partial<Pick<RunView['steps'][number], 'check' | 'checks' | 'queuedFor' | 'pendingAsk' | 'now' | 'join' | 'blocker'>>;

/** What the words read of a row of the light answer: of each step its name and its codes, and of the run who it waits on. */
type WaitingRow = Pick<RunView, 'cancelledAt' | 'holding' | 'waiting' | 'waitingOnYou'> & { steps: ReadonlyArray<CodedStep> };

/** A row whose button is worded: a `WaitingRow` that says of each step the task of its work too, none for a step not filed yet. */
type OpenedRow = WaitingRow & { steps: ReadonlyArray<CodedStep & Pick<RunView['steps'][number], 'taskId'>> };

/**
 * A wait: its kind, the step that waits, none for a wait of the run's own, how many of the run's steps are done, the failed check the card
 * names for a wait on a check, and whether the api offers a fix of what stops the step to press now (false for an approval and an answer).
 */
type Wait = Waited & { kind: WaitKind; fixes: boolean };

/**
 * The kind of wait a step is on its row: its state's (`waitKindOf`), but `unfinished` where its check did not finish (its verdict's
 * `unfinished`), which refused nothing, and `condition` where it waits on one past its hour, which asks no question to answer, and `part`
 * for a join that asks about a stopped part, whose fixes are that part's.
 */
function kindOn(row: WaitingRow, step: CodedStep) {
  if (step.reason === 'AwaitingCondition' && waitKindOf[stateOn(row, step)] !== null) return 'condition';
  if (step.reason === 'AwaitingPart') return 'part';
  const kind = waitKindOf[stateOn(row, step)];
  return kind === 'check' && step.verdict?.result === 'unfinished' ? 'unfinished' : kind;
}

/** A step's state on its row (`stepState`). */
const stateOn = (row: WaitingRow, step: CodedStep) => stepState(step, Boolean(row.cancelledAt), row.holding != null);

/**
 * What `row` waits on a person for: a hold only a person lifts first; then the first of its steps, in the run's order, that the api
 * says waits on a person (`waitingOnYou`), by its kind (`kindOn`); then a run it waits on that never succeeds without a person. None for a
 * row that waits on nobody, and for one whose waiting step says a word the board has no kind for.
 * @param row The run's row: its steps with their codes, its hold, the run it waits on and the steps that wait on you.
 */
export function waitOf(row: WaitingRow) {
  const done = row.steps.filter((step) => ['verified', 'unverified'].includes(stateOn(row, step))).length;
  if (row.holding?.waitingOnYou) return { kind: 'hold', step: null, done, fixes: false } satisfies Wait | null;
  for (const step of row.steps) {
    const kind = kindOn(row, step);
    if (kind && row.waitingOnYou.includes(step.name)) {
      const checked = kind === 'check' || kind === 'unfinished';
      const failed = checked ? failedCheckOf(failedInputOf(step.check ?? null)) : null;
      return {
        kind,
        step: step.name,
        done,
        failed,
        fixes: kind !== 'approve' && kind !== 'answer' && hasFix(blockingOf(step)),
      } satisfies Wait | null;
    }
  }
  return (row.waiting?.waitingOnYou ? { kind: 'after', step: null, done, fixes: false } : null) satisfies Wait | null;
}

/**
 * The words of a wait of `kind`: a wait of the run's own (`RUN_WAITS`), else the words of the first state whose wait is that kind
 * (`waitKindOf`), both budgets' being the same.
 */
function wordsOf(kind: WaitKind) {
  if (kind === 'hold' || kind === 'after' || kind === 'part' || kind === 'unfinished' || kind === 'condition') return RUN_WAITS[kind];
  const state = (Object.keys(waitKindOf) as StepState[]).find((s) => waitKindOf[s] === kind);
  const words = state && PERSON[state];
  return words?.tag && words.sentence && words.open ? { tag: words.tag, sentence: words.sentence, open: words.open } : ANY_WAIT;
}

/**
 * Whether a waiting card's button says by itself what the run waits for: Approve and Answer do, and Fix it does not say what stopped it.
 * @param row The run's row: its steps with their codes, its hold, the run it waits on and the steps that wait on you.
 */
export const buttonSays = (row: WaitingRow) => ['approve', 'answer'].includes(waitOf(row)?.kind ?? '');

/**
 * The sentence of a wait of `kind`.
 * @param wait The wait: its kind, the step that waits, and how many steps are done.
 */
export const sentenceOf = (wait: Wait) => wordsOf(wait.kind).sentence(wait);

/**
 * The one sentence a waiting run says: its wait's (`waitOf`), or that it waits on you where the board has no kind for it.
 * @param row The run's row: its steps with their codes, its hold, the run it waits on and the steps that wait on you.
 */
export function waitSentence(row: WaitingRow) {
  const wait = waitOf(row);
  return wait ? sentenceOf(wait) : ANY_WAIT.sentence({ step: null, done: 0 });
}

/**
 * The few words of a waiting run's tag: what is asked of the person (`approve land`).
 * @param row The run's row: its steps with their codes, its hold, the run it waits on and the steps that wait on you.
 */
export function waitTag(row: WaitingRow) {
  const wait = waitOf(row);
  return wait ? wordsOf(wait.kind).tag(wait) : ANY_WAIT.tag({ step: null, done: 0 });
}

/** The states of a step whose work is done, for a person to read. */
const WORKED: readonly StepState[] = ['verified', 'unverified'];

/**
 * The step whose work a person reads at the gate of `gated` on `row`: the gated step itself where it has run (its task is filed), else
 * the last step done before it, as at a gate held before its step is filed. None where neither is.
 */
function readAt(row: OpenedRow, gated: string | null) {
  const at = row.steps.findIndex((step) => step.name === gated);
  if (at < 0) return null;
  if (row.steps[at].taskId !== null) return row.steps[at].name;
  const done = row.steps.slice(0, at).filter((step) => WORKED.includes(stateOn(row, step)));
  return done.pop()?.name ?? null;
}

/**
 * The words of a waiting card's button, by the kind of its wait (`waitOf`): `Read the design` at a gate, `Read the question`,
 * `Read the check`, and `Open the run` for every other kind and for a wait the board has no kind for. The button opens the run's page
 * whatever it says.
 * @param row The run's row, each step with its task, none for a step not filed yet.
 */
export function openWord(row: OpenedRow) {
  const wait = waitOf(row);
  return wait ? wordsOf(wait.kind).open(wait, readAt(row, wait.step)) : OPENS;
}

/** A part of what NOW says: a word, a run it names, which the row links by its id, or a part of a join that needs the person. */
export type NowPart = string | { run: string } | PartNeeding;

/**
 * A piece of what NOW says, as plain words.
 * @param piece The word, the run named or the part that needs the person.
 */
export const pieceWords = (piece: NowPart) => {
  if (typeof piece === 'string') return piece;
  return 'part' in piece ? `${piece.part} ${piece.words}` : piece.run;
};

/**
 * What a row says it does now: the step it is on, its chip's colour (`chipTone`), its budget against what it
 * spent (null where the step has none), and the few words of its wait, in parts.
 */
export type Now = {
  step: string;
  tone: ChipTone;
  budget: { spent: number; cap: number; capSaid: string; over: boolean } | null;
  words: NowPart[];
  /** The condition its step waits on, which the row draws as a line of its own in place of words; null where it waits on none. */
  wait: Awaited | null;
  /** The failed check the run waits on with its whole cause, null where it waits on none (`failedCheckOf`). */
  cause: string | null;
};

/** A row as NOW reads it: its wait, and of each step its codes, its frozen spec, its current try, its budget and what it spent. */
type NowRow = Omit<WaitingRow, 'steps'> & {
  assignee?: RunView['assignee'];
  asking?: RunView['asking'];
  joining?: RunView['joining'];
  on?: RunView['on'];
  graph: ResultRun['graph'];
  steps: ReadonlyArray<CodedStep & Partial<Pick<RunView['steps'][number], 'spec' | 'current' | 'budget' | 'spent' | 'sent' | 'route'>>>;
};

/**
 * The words of a wait on runs: `waits on` the run it names, the first the store has that will not finish without a person (failed or
 * called off), else the first the store has, then how many more the store has (`+2`); a run that will not finish without a person
 * where the store has none of them.
 */
function runWaitWords(row: NowRow) {
  const known = row.waiting?.runs.filter((waited) => !waited.missing) ?? [];
  const named = known.find((waited) => waited.failed || waited.cancelledAt !== null) ?? known[0];
  if (!named) return [RUN_WAITS.after.tag({ step: null, done: 0 })];
  const said = [NOW_WORDS.waitsOn, { run: named.run }];
  return known.length > 1 ? [...said, NOW_WORDS.more(known.length - 1)] : said;
}

/** The words of a join: how far it is, then the first of its parts that needs the person and how many more do. */
function joinWords(join: JoinRead) {
  const [first, ...more] = partsNeeding(join);
  const parts: NowPart[] = [joinCountWords(join)];
  if (first) parts.push('·', first);
  return more.length > 0 ? [...parts, NOW_WORDS.more(more.length)] : parts;
}

/** A run a hold names, as the api serves it. */
type HeldRun = NonNullable<RunView['holding']>['runs'][number];

/** Why a run a hold waits on never succeeds on its own, as the row says it after its id: none where it may yet succeed. */
const neverWord = (run: HeldRun) => {
  if (run.missing) return [NOW_WORDS.missing];
  if (run.cancelledAt) return [NOW_WORDS.calledOff];
  return run.failed ? [NOW_WORDS.failed] : [];
};

/**
 * The words of a held run: `held · until <run> succeeds`, the run being the first not released that never succeeds on its own, else the
 * first not
 * released, with why it never succeeds after its id (`neverWord`); `held` alone where every run it names released it, or it names none.
 * The same
 * words whether the hold waits on a person or not: the hold is said, never its holder as the reader.
 * @param holding The run's hold, null where nobody holds it.
 */
function heldWords(holding: RunView['holding']) {
  const open = holding?.runs.filter((run) => !run.released) ?? [];
  const until = open.find((run) => neverWord(run).length > 0) ?? open[0];
  const [card] = holding?.cards ?? [];
  if (!until && card !== undefined) return [PERSON.held.rail, NOW_WORDS.until, `card ${card}`, NOW_WORDS.succeeds];
  return until ? [PERSON.held.rail, NOW_WORDS.until, { run: until.run }, ...neverWord(until), NOW_WORDS.succeeds] : [PERSON.held.rail];
}

/**
 * What a run last sent, from the source its page's result line reads (`resultSourceOf`): the last node that sent something, in the same
 * words (`sentPieces`). None where it sent nothing, or made or met something since.
 */
function sentWords(row: NowRow) {
  const source = resultSourceOf(resultNodesOf(row));
  const last = source.kind === 'sent' ? source.steps.at(-1) : undefined;
  const sent = row.steps.find((step) => step.name === last)?.sent;
  if (sent === undefined) return [];
  return sentPieces(sent).map((piece) => (typeof piece === 'object' && 'card' in piece ? `card ${piece.card}` : piece));
}

/**
 * The words of a step that waits on no person, by where it stands: at work, what it is about where the api says so (`now`), a
 * command of its check that runs, the condition its check waits on (`railWord`), queued for room with why (`queuedWords`), a run
 * (`runWaitWords`), a join's count (`joinWords`), a run slot, a hold and the run it waits until (the first not released), a failure's or
 * a rest's rail word; still to come, what the run last sent (`sentWords`); and none at work. A condition it waits on is drawn apart
 * (`Now`'s `wait`).
 */
function waitWords(row: NowRow, stands: NowStands, state: StepState, step: CodedStep) {
  const held = row.holding != null;
  const on = step.on;
  if (state === 'checking') return [PERSON.checking.rail];
  if (stands === 'atWork') return step.now === undefined ? [] : [step.now];
  if (stands === 'waitsOnACondition') return [railWord({ state, on, awaits: awaitsOf(step) }, held)];
  if (state === 'queued' && step.queuedFor) return [PERSON.queued.rail, queuedWords(step.queuedFor)];
  if (stands === 'held') return heldWords(row.holding);
  if (on === 'parts' && step.join) return joinWords(step.join);
  if (stands === 'waitsOnARun') return runWaitWords(row);
  if (stands === 'waitsForASlot') return [NOW_WORDS.slot];
  if (stands === 'failed' || stands === 'atRest') return [stateWordsOf(state, on, held).rail];
  return sentWords(row);
}

/**
 * What the step a row waits on for its approval asks besides, by its counts: `1 wait, 2 to file`; empty where it asks nothing more or the
 * row waits on anything else.
 * @param row The run: what it waits on, and the counts of each step at its gate.
 */
export const asksBesides = (row: Pick<NowRow, 'asking'> & WaitingRow) => {
  const wait = waitOf(row);
  const asking = wait?.kind === 'approve' ? row.asking?.find((at) => at.step === wait.step) : undefined;
  return asking ? askingWords(asking) : '';
};

/** An approval's tag, with what the step asks besides where it asks more: `approve design · 1 wait, 2 to file`. */
const approveWords = (row: NowRow) => [waitTag(row), asksBesides(row)].filter(Boolean).join(' · ');

/**
 * The words of a row that waits on a person: a hold's held words (`heldWords`), a wait on a run that will not finish without a person
 * the run it names (`runWaitWords`), a join's stopped part the join's own (`joinWords`), an approval's with its counts (`approveWords`),
 * another wait's tag (`waitTag`), or the rail word of the step it draws where the row names no wait.
 * @param row The run's row.
 * @param wait What it waits on a person for (`waitOf`), null where its step alone waits on one.
 * @param drawn The step drawn now: its state and what it waits on.
 */
function yoursWords(row: NowRow, wait: Wait | null, drawn: { state: StepState; on: WaitOn | null }) {
  if (wait?.kind === 'hold') return heldWords(row.holding);
  if (wait?.kind === 'after') return runWaitWords(row);
  const join = wait?.kind === 'part' ? row.steps.find((step) => step.name === wait.step)?.join : undefined;
  if (join) return joinWords(join);
  if (wait?.kind === 'approve') return [approveWords(row)];
  return [wait ? waitTag(row) : stateWordsOf(drawn.state, drawn.on, row.holding != null).rail];
}

/**
 * Who has a run in hand, as the board names them: the name they gave, else the caller who put it (`actorWords`), else someone. The board
 * never says "you": it does not know who reads it.
 * @param assignee Who has the run, as the api serves it.
 */
export const assigneeName = (assignee: NonNullable<RunView['assignee']>) =>
  assignee.name ?? (assignee.actor ? actorWords(assignee.actor) : NOW_WORDS.someone);

/**
 * What a row says of a step that asks a person: its ask (`yoursWords`), then, where someone has the run in hand, who has it.
 * @param row The run: its steps, what it waits on, its hold and its assignee.
 * @param wait What it waits on a person for, if anything (`waitOf`).
 * @param drawn The step the row draws, as the rail says it.
 */
const askedWords = (row: NowRow, wait: Parameters<typeof yoursWords>[1], drawn: Parameters<typeof yoursWords>[2]) =>
  row.assignee ? [...yoursWords(row, wait, drawn), NOW_WORDS.inHand(assigneeName(row.assignee))] : yoursWords(row, wait, drawn);

/** Where the step `name` stands among `states`; -1 for none named. */
const namedAt = (states: ReturnType<typeof railStates>, name: string | null | undefined) =>
  name ? states.findIndex((step) => step.name === name) : -1;

/** Whether a run is past a step in `state`: it is done, what it sent included, or its route passed it by. */
const isPast = (state: StepState) => STEP_FACTS[state].stands === 'done' || STEP_FACTS[state].stands === 'skipped';

/**
 * Where among `states` stands the step a row draws: the one its wait on a person names; else the one a person's answer is
 * sent to and not picked up; else, where the run waits on no person, the first at work, so a row is violet whenever something of it runs;
 * else, where a join of it is open, the join on which alone the run waits (`on: 'parts'`), or the step waiting on a condition, else the one
 * queued, beside it; else the first the run is not past (`isPast`). -1 for none.
 * @param row The run's row: what it waits on, and the join of it that is open.
 * @param states Its steps, as the rail states them.
 * @param wait What it waits on a person for (`waitOf`), null where nothing does.
 */
function drawnAt(row: NowRow, states: ReturnType<typeof railStates>, wait: Wait | null) {
  const named = namedAt(states, wait?.step);
  if (named >= 0) return named;
  const sent = wait === null ? states.findIndex(({ state }) => state === 'answer-sent') : -1;
  if (sent >= 0) return sent;
  const atWork = wait === null ? states.findIndex(({ state, on }) => nowStandsOf(state, on, false, false) === 'atWork') : -1;
  if (atWork >= 0) return atWork;
  const join = wait === null ? namedAt(states, row.joining?.step) : -1;
  const first = (of: StepState) => states.findIndex(({ state }) => state === of);
  const beside = join < 0 || row.on === 'parts' ? [] : [first('waiting-on-condition'), first('queued')];
  const drawn = beside.find((at) => at >= 0);
  if (drawn !== undefined) return drawn;
  return join >= 0 ? join : states.findIndex((step) => !isPast(step.state));
}

/**
 * What a run does now: the step its row draws (`drawnAt`), with the colour of its chip (`chipTone` of where it stands, `nowStandsOf`, and
 * whether the row waits on a person), its budget and what it spent, and the few words of its wait: on a person, the wait's tag
 * (`yoursWords`), a hold's being the held words every held row says, and who has it where someone has the run in hand (`assignee`), its
 * chip then outlined, not yellow; on no person, `waitWords`. A step that waits on a condition gives the condition (`awaitedNow`) in place
 * of those words, who has the run in hand still said. None for a run whose every step is done. It says no duration: the row's clock says
 * how long the run has been at work.
 * @param row The run's row: its steps with their codes, spec, try, budget and spend, its calling off, its hold and its waits.
 */
export function nowOf(row: NowRow) {
  const held = row.holding != null;
  const cancelled = Boolean(row.cancelledAt);
  const states = railStates(row.steps, cancelled, held);
  const wait = waitOf(row);
  const at = drawnAt(row, states, wait);
  const drawn = states[at];
  const step = row.steps[at];
  if (!drawn || !step) return null;
  const asked = wait !== null || waitsOnPerson(drawn.state, cancelled);
  const inHand = row.assignee != null;
  const yours = asked && !inHand;
  const stands = nowStandsOf(drawn.state, drawn.on, held, inHand);
  const awaited = stands === 'waitsOnACondition' || wait?.kind === 'condition' ? awaitedNow(step) : null;
  const inHandWords = row.assignee && asked ? [NOW_WORDS.inHand(assigneeName(row.assignee))] : [];
  return {
    step: drawn.name,
    tone: chipTone({ stands, yours }),
    budget: step.budget ? { spent: step.spent?.usd ?? 0, cap: step.budget.usd, capSaid: step.budget.said, over: step.budget.over } : null,
    words: awaited ? inHandWords : asked ? askedWords(row, wait, drawn) : waitWords(row, stands, drawn.state, step),
    wait: awaited,
    cause: wait?.failed ? `${wait.failed.check}: ${wait.failed.whole}` : null,
  };
}

/**
 * How long a waiting run has waited on a person this time, at `asOf`, to the minute (`durationWords`): since `waitingSince`, never the
 * sum of its waits. Null for a run the answer dates no present wait of.
 * @param run The run: since when it has waited on a person this time, null where the answer dates no present wait.
 * @param asOf The instant the wait is measured to.
 */
export const presentWait = (run: { waitingSince: string | null }, asOf: Date) =>
  (run.waitingSince === null ? null : durationWords(asOf.getTime() - Date.parse(run.waitingSince), 'minute')) satisfies string | null;

/** What a distance under a minute says, a column having no room for seconds. */
export const JUST_NOW = 'just now';

/**
 * How long ago `at` was at `now`, the way a table's column says it: `just now` under a minute, else one unit and the word `ago`
 * (`3 minutes ago`, `2 hours ago`, `3 days ago`, `4 months ago`, `2 years ago`). date-fns's `formatDistanceStrict`, which rounds to the
 * nearest unit and writes no `about`, unlike `formatDistance`. A distance has no time zone: the whole instant on hover is where the
 * reader's zone shows (`instantWhole`). `UNREADABLE` where `at` or `now` does not parse.
 * @param at The time that was.
 * @param now The instant it is now.
 */
export function agoWords(at: Date, now: Date) {
  if (unreadable(at, now)) return UNREADABLE;
  return Math.abs(now.getTime() - at.getTime()) < 60_000 ? JUST_NOW : formatDistanceStrict(at, now, { addSuffix: true });
}

/** What a step's word is read from: its state, the thing it waits on, and the condition its check waits on, each null for none. */
type Worded = { state: StepState; on: WaitOn | null; awaits: string | null };

/**
 * The name of the condition the checks of `step` wait on now (`awaitedNow`), or null where they wait on none.
 * @param step The step: its reason, what its checks are on, and its checks.
 */
export const awaitsOf = (step: Parameters<typeof awaitedNow>[0]) => awaitedNow(step)?.line.name ?? null;

/**
 * A step's word, wherever the board says its state in a word or two: `waits on ci` for one whose check waits on a condition, by the
 * condition's own name, else its state's (`stateWordsOf`).
 * @param step The step: its state, what it waits on, and the condition its check waits on (`awaitsOf`).
 * @param held Whether a person holds the run.
 */
export const railWord = (step: Worded, held: boolean) =>
  step.state === 'waiting-on-condition' && step.awaits !== null ? `waits on ${step.awaits}` : stateWordsOf(step.state, step.on, held).rail;

/**
 * A run's steps as the rail draws them: each by its name, its state, what it waits on and the condition its check waits on.
 * @param steps The run's steps, each with its name and its codes.
 * @param cancelled Whether the run was called off.
 * @param held Whether a person holds the run.
 */
export const railStates = (
  steps: ReadonlyArray<
    Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via'> &
      Partial<Frozen<Pick<RunView['steps'][number], 'queuedFor' | 'pendingAsk' | 'checking' | 'check' | 'checks'>>>
  >,
  cancelled: boolean,
  held: boolean,
) => steps.map((step) => ({ name: step.name, state: stepState(step, cancelled, held), on: step.on, awaits: awaitsOf(step) }));

/**
 * What is said of a step on a graph: what it sent, or a join's word and how far it is with each part that needs the person
 * (`joinSaid`), else its state's word.
 * @param step The step: what it sent, and its join where it is one.
 * @param word Its state's word.
 */
export const stepSaid = (step: Partial<Pick<RunView['steps'][number], 'sent' | 'join'>> | undefined, word: string) =>
  sentSaid(step?.sent) ?? (step?.join ? `${word}, ${joinSaid(step.join)}` : word);

/**
 * What the rail says aloud: each step and its word, in the run's order: `design verified, land waiting`, a step a
 * check verified told from one done on its own word, and a card node by what it did to its cards, `file-cards filed 2 cards`.
 * @param steps The run's steps, each with its name and its codes.
 * @param cancelled Whether the run was called off.
 * @param held Whether a person holds the run.
 */
export const railSaid = (
  steps: ReadonlyArray<
    Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via'> &
      Partial<Frozen<Pick<RunView['steps'][number], 'queuedFor' | 'pendingAsk' | 'checking' | 'check' | 'checks'>>> &
      Partial<Pick<RunView['steps'][number], 'sent' | 'join'>>
  >,
  cancelled: boolean,
  held: boolean,
) =>
  railStates(steps, cancelled, held)
    .map((step, i) => `${step.name} ${stepSaid(steps[i], railWord(step, held))}`)
    .join(', ');

/**
 * A bar of the rail as a button says it: its step's name and the rail's word for its state, `implement, working`, or, for
 * a card node, what it did to its cards, `file-cards, filed 2 cards`.
 * @param step The step as the rail draws it (`railStates`): its name, its state and what it waits on.
 * @param held Whether a person holds the run.
 * @param sent What the step sent; undefined for one that sent nothing.
 */
export const barSaid = (step: Worded & { name: string }, held: boolean, sent?: RunView['steps'][number]['sent']) =>
  `${step.name}, ${sentSaid(sent) ?? railWord(step, held)}`;

/**
 * The parts of a date as a person reads it in `timeZone`, theirs by default: its year, its month in three letters and its day; each
 * empty for a date that does not parse, which the writers that compose them say as `UNREADABLE` before they ask.
 * @param at The date to say.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function dateParts(at: Date, timeZone?: string) {
  if (unreadable(at)) return { year: '', month: '', day: '' };
  const zone = zoneOf(timeZone);
  return { year: format(at, 'y', zone), month: format(at, 'MMM', zone), day: format(at, 'd', zone) };
}

/**
 * The local day of `at` as a key that sorts and compares (year, month and day, each two digits apart by a dash), in `timeZone`, theirs
 * by default; empty for a date that does not parse.
 * @param at The instant.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export const dayKey = (at: Date, timeZone?: string) => (unreadable(at) ? '' : format(at, 'yyyy-MM-dd', zoneOf(timeZone)));

/**
 * A day's heading in capitals (`SAT 5 DEC`), with the year after it in another year than `now`'s, and `TODAY · ` before it on the day of
 * `now`. `UNREADABLE` where `at` or `now` does not parse.
 * @param at The instant, which names the day.
 * @param now The instant it is now, which sets whether the day is today and whether the year is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function dayHeading(at: Date, now: Date, timeZone?: string) {
  if (unreadable(at, now)) return UNREADABLE;
  const zone = zoneOf(timeZone);
  const words = format(at, isSameYear(at, now, zone) ? 'EEE d MMM' : 'EEE d MMM yyyy', zone).toUpperCase();
  return isSameDay(at, now, zone) ? `TODAY · ${words}` : words;
}

/**
 * When something of a run happened, as a person reads it where they are, to the minute, on a 12-hour clock: the time alone on the day
 * of `now` (`1:11 PM`), the day and the month before it on another (`11 Oct 1:11 PM`), and in another year the day alone, with its
 * year (`31 Dec 2025`). Its spaces are plain ones. `UNREADABLE` where `at` or `now` does not parse.
 * @param at The time it happened.
 * @param now The instant it is now, which sets how much of the date is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function whenWords(at: Date, now: Date, timeZone?: string) {
  if (unreadable(at, now)) return UNREADABLE;
  const zone = zoneOf(timeZone);
  const then = dateParts(at, timeZone);
  const time = timeOfDay(at, timeZone);
  if (!isSameYear(at, now, zone)) return `${then.day} ${then.month} ${then.year}`;
  return isSameDay(at, now, zone) ? time : `${then.day} ${then.month} ${time}`;
}
