/**
 * What `nemia get runs` shows of a run and each of its steps (`listing`), and the words it and the board say of a wait: a harness's
 * (`waitingWords`, `harnessWaitLine`), a denial's (`deniedWords`), a person's (`onYouWords`). Pure.
 */
import { askLine, type GateAsking } from '../step-asks/step-asks.ts';
import { gated, hasStarted, heldOn, waitWord, type Wait } from '../wait/wait.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import { slotWord, type RunSlot } from '../cap/cap.ts';
import { waitingOnNeedsWord, type NeedWaited } from '../needs/index.ts';
import { SETUP_WAIT } from '../setup/index.ts';
import { installsHolding } from '../workspace/index.ts';
import type { ToDecide } from '../ending/ending.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import { refusedCallsOf, type RefusedCalls } from '../keys/index.ts';
import {
  byHandOffers,
  conditionWaitWords,
  type WaitShownOf,
  overdueConditions,
  standingOfCondition,
  writtenFor,
} from '../condition/condition.ts';
import type { RunDuty } from '../duty/index.ts';
import type { ConditionWriter } from '../program/index.ts';
import type { AttemptMemory, EnginePhase } from '../views/views-words.ts';
import { memoryBytesWord, outOfMemory, outOfMemoryWords } from '../out-of-memory/index.ts';
import { DENIED_CAP, DENIED_SHOWN, firstSentence, honoursAsks, oneLine, unhandedOf, type Run, type StepStatus } from '../record/record.ts';
import { satisfiesAfter, stepMeaningOf } from '../step-meaning/step-meaning.ts';
import type { StoodWord } from '../omitted/omitted.ts';
import type { Closeout } from '../closeout/index.ts';
import { checkVerdictOf, checksPhase, verdictWord, type CheckVerdict } from '../check/index.ts';
import { routedRows, routedWords, routesSaid, type StepRouteSaid } from '../route/routed/index.ts';
import { codedStep, ENGINE_REASON, holdsTheRun, REASON_OF, type CodedStep, type QualifiedStep } from '../phase/phase.ts';
import { answerOf, dueNote, tryNote, type RetryAsk } from '../retry/index.ts';
import {
  acceptanceOf,
  budgetOf,
  loopOver,
  overBudget,
  roundSpans,
  runSpend,
  sendBackTo,
  spendKnown,
  spentWord,
  standing,
  stepSpend,
  type SpendOf,
} from '../status/status.ts';
import { budgetWord } from '../money/money.ts';
import { durationWord } from '../usage/usage.ts';
import { acceptedNote, exhaustedNote, heldLater, heldNote, roundDueNote } from '../round/round.ts';
import { keptBefore, rulesToldWord, saidBeforeWord, saidWord } from '../say/say.ts';
import { askedQuestions } from '../question/index.ts';
import { assess, type Assessment, type AssessRead } from '../tick/assess.ts';
import { filesGoneWords } from '../forget/prune/prune.ts';
import { staleAfterMs, type DaemonStanding } from '../daemon/index.ts';
import type { Paused } from '../pause/pause.ts';
import type { ConditionByHand, QueuedFor } from 'objects';
import { joinWords } from '../joined/index.ts';
import { waitFiled } from '../wait-node/index.ts';
import { answerCut, answerCutWords } from '../command-node/index.ts';
import type { ScheduleListed } from '../factory/schedule/schedule.ts';

export type Listing = {
  /**
   * One line per step: its name, what to say about it, and the branch it is on — and, only for a step tried
   * again or about to be, `note`: the try it is on and how it got there (`tryNote`), or the try due (`dueNote`).
   * Beside the message and never in it, so the words stay the vocabulary a reader of them keys on: so are `waits`, what the harness says a
   * `needs-human` session waits for (`waitingWords`), and `denied`, what its current try was denied (`deniedWords`), which `nemia get runs`
   * prints in the line (`shownStatus`, `shownNote`) and the board does not, and `ranOn`, what the session of a step at work runs on
   * (`ranOnWords`), which `nemia get runs` prints in the note beside them (`shownNote`) and the board shows off the run object. `roundDue`,
   * only on a looping step whose next round is due (`roundsDue`) and which no retry takes first: what its note words as
   * `roundDueNote`. `asks`, only on a step waiting on a person whose closeout asks questions: how many (`askedQuestions`), which
   * `nemia get runs` counts in the note and `nemia decide` prints whole. `awaited`, only on a step whose check waits on a condition that is
   * not decided: the wait in one sentence (`conditionWaitWords`), which `nemia get runs` and the feed print beside the note and the api
   * serves as the step's `now`, and by each condition's name the offer to write it by hand (`byHandOffers`), which the api lays on the
   * served condition. `route`, only on a step the run's routing concerns: the route a condition took or proposes, or the condition that
   * passed a node by (`routesSaid`), as data beside the sentence that says it.
   *
   * `reason` and `phase` are where the step stands as codes (`StepReason`, `StepPhase`), with `on`, what a `Waiting` step waits on, and
   * `via`, where an `AwaitingAnswer` step's answer is asked (`CodedStep`), set here from the facts the row's word is built from and never
   * read back off it: what every door carries and compares, the word (`message`) being what a person reads.
   * `verdict`, only on a step judged by its check: that check's, as codes (`CheckVerdict`).
   */
  steps: Array<
    CodedStep & {
      name: string;
      message: string;
      verdict?: CheckVerdict;
      branch: string | null;
      note?: string;
      cost?: string;
      waits?: string;
      denied?: string;
      ranOn?: string;
      roundDue?: true;
      asks?: number;
      asking?: GateAsking;
      awaited?: { words: string; byHand: Readonly<Record<string, ConditionByHand>> };
      route?: StepRouteSaid;
    }
  >;
  /**
   * Steps a person has to act on — blocked, unsigned, refused by their check, or awaiting approval, with no try due — on a run nobody has
   * called off, pruned or held.
   */
  waitingOnYou: string[];
  /**
   * The runs a person holds this run until (`Run.hold`, `holdsOf`): while the hold stands, nothing is asked of anyone, and `nemia get
   * runs` says `held until <run> succeeds` where it would say who the run waits on (`holdWord`). Absent on a run nobody holds, or one
   * called off; empty
   * on a hold that names no run, which a person alone lifts (`held until a person lifts it`).
   */
  holding?: Wait[];
  /** The runs this run's roots wait on (`waitsOf`): none once it has started, or on a run nobody has called off. */
  waiting: Wait[];
  /**
   * The cap on runs in flight holding this run, and the count it is held at (`heldRuns`): absent unless it holds a run with nothing filed.
   */
  slot?: RunSlot;
  /**
   * What the run has cost so far, every step's ended tries together (`runSpend`): `$12.40`, and `≥$12.40` where an ended attempt has no
   * cost on it. Absent until a cost was measured. Each step's own is `cost` on its line, beside its word — and in it, for a step at its
   * budget.
   */
  cost?: string;
  /**
   * What a person has to decide about the run's result (`toDecide`), as `assess` reads it on the same inputs: a step at its gate, or
   * its branch ahead of the base. Absent while there is nothing — which is every run still going.
   */
  toDecide?: ToDecide;
};

/** A run left unjudged (`unjudgedOf` in list.verb.ts): why, in one sentence, and each step's word with the branch it works on. */
export type Unjudged = { said: string; steps: Array<{ name: string; message: string; branch?: string }> };

/**
 * `nemia get runs`'s answer (`runsListed` in list.verb.ts): each run with its record, judged or left unjudged, and its result branches
 * (`resultBranches`); whether a nemia up ticks the store; when the tick's last pass read where the branches stand (`standing.json`), or
 * that none has; while the store is paused, the pause and the checks it holds; and the factories' schedules.
 */
export type RunsListed = {
  runs: Array<{ run: Run; listed: Listing | Unjudged; result: string[] }>;
  daemon: DaemonStanding;
  standing: ListedStanding;
  paused?: Paused;
  /** The factories' schedules (`schedulesListed`), each with its next fire and last scheduled run; none listed where none is declared. */
  schedules?: ScheduleListed[];
};

/** When the tick's last pass read where the branches stand, as `standing.json` says (`at`), or that no pass has (`none`). */
export type ListedStanding = { at: string } | { none: true };

/**
 * `nemia get runs`'s line on where the branches it shows stand, at `now`: none while a daemon ticks and its last reading is within
 * `staleAfterMs` of its interval; how long ago it was read where it is older, or nothing ticks; and that it is not read where no pass has
 * read it, with what reads it.
 * @param standing When the branches were last read, or that no pass has read them.
 * @param daemon The daemon's standing: ticking, with its interval, or not.
 * @param now The time asked of, in ms since the epoch.
 */
export function standingLine(standing: ListedStanding, daemon: DaemonStanding, now: number) {
  if ('none' in standing) return 'where branches stand: not read — nemia up reads them';
  const age = now - Date.parse(standing.at);
  if (daemon.kind === 'ticking' && age <= staleAfterMs(daemon.file.every)) return undefined;
  return `where branches stand: read ${durationWord(age)} ago`;
}

/**
 * The engine's word for a task as `listing` reads it: one of its phases (`engineWord`), `unknown` for a task it has no record of, or the
 * `running` the feed folds a session's live words into (`feedPhase`).
 */
export type ListedPhase = EnginePhase | 'unknown' | 'running';

/**
 * What `listing` reads a run's steps off: the run's one read (`read`, `readRun`'s) and its assessment, which judge every step; and, for the
 * words alone, the engine's own words for its tasks and what people said of it.
 */
export interface ListingInput {
  /** The run's steps as they are shown, as the frozen folder names them, in its order. */
  readonly steps: readonly StepSpec[];
  /** The run's one read (`AssessRead`): what judges each step, its tries and rounds due, and its result. */
  readonly read: AssessRead;
  /** `assess` on `read`, where the caller judged it already: each step's standing and what is due. Left out, the listing assesses it. */
  readonly assessed?: Assessment;
  /** The engine's own word for a task's phase — `working`, `needs-human` — shown as-is. */
  readonly phaseOf: (taskId: string) => ListedPhase;
  /** Each step's closeout, or the error that kept it from being read. */
  readonly closeoutOf: (step: string) => Closeout | { error: string } | undefined;
  /** Every ask that carried a message, waiting or consumed (`readAnswers`): what says a step's try was answered (`answerOf`). */
  readonly answers?: readonly RetryAsk[];
  /** The runs this run waits on that have not succeeded (`waitsOf`): what its roots say where `waiting` would be. */
  readonly waits?: readonly Wait[];
  /**
   * How many times a person said something to each step's current try (`nemia say`), off the engine's `said` on its task: to its session
   * (`heard`), and before that session began (`ahead`).
   */
  readonly saidTo?: (step: string) => { readonly heard: number; readonly ahead: number; readonly rules: number };
  /** The cap on runs in flight holding this run (`heldRuns`), if it does: what its roots say where `waiting` would be. */
  readonly slot?: RunSlot;
  /**
   * What the harness says a blocked session waits for, in its own words (`TaskView.waitingFor`): the row's `waits` beside
   * the engine's `needs-human`. **Beside the word, never in it.** Read for a task the run's one read says its harness blocked
   * (`sessionBlocked`, `harnessBlocked` in views.verb.ts), and a row says it as its reason (`AwaitingAnswer`, `via: 'session'`), which
   * the api and the board compare; the status stays the engine's bare word, and only what `nemia get runs` prints gains the harness's
   * (`shownStatus`).
   */
  readonly waitingOf?: (taskId: string) => string | undefined;
  /**
   * Why the runtime holds each queued task back from its admission (`admissionWaitOf` in views.verb.ts): a slot of its pool, or the memory
   * it asks and the room there is. Said in the row's note (`admissionWords`), after its own words, for the step's task, its check's and
   * its install's; the word and the codes stay the engine's. Left out, no row says one.
   */
  readonly admissionWaitOf?: (taskId: string) => HeldBack | undefined;
  /**
   * What each task's sessions were refused, as permission rules name the calls (`deniedOf` in views.verb.ts): the row's `denied`,
   * `denied: Skill(look), Bash(pytest) · not checked: Bash(npm)` (`deniedWords`), for the step's current try, and neither in its status
   * nor its note; `nemia get runs` prints it last in the note (`shownNote`), and the api carries the list as a field of its own
   * (`StepNeeds.denied`).
   */
  readonly deniedOf?: (taskId: string) => RefusedCalls;
  /**
   * What the session of each task at work runs on, in words (`ranOnOf` in views.verb.ts): the row's `ranOn`,
   * `on v1.2.0, <harness> <version>`, for a step whose current try is at work, beside its status and note and never in them;
   * `nemia get runs` prints it in the note before what the try was denied (`shownNote`). Left out, no row says one.
   */
  readonly ranOnOf?: (taskId: string) => string | undefined;
  /**
   * Who writes each condition in the run's factory (`writerOfIn`, off `programsStanding`): a step that waits on a condition whose writer is
   * down, not started or absent offers the command that writes it by hand. Left out, only a wait past its hour offers it.
   */
  readonly writerOf?: ((condition: string) => ConditionWriter) | undefined;
  /**
   * Which of a step's waits is the one said (`waitShownOf` of `objects`), given by the caller: this file, loaded by the package's pure
   * entries, reads no value of `objects`. Left out, no row says what its check waits on (`awaited`).
   */
  readonly waitShownOf?: WaitShownOf | undefined;
  /**
   * What a program's duty of the run's setup says now (`dutyWords`): once it is late, whether the program runs and the command that skips
   * it. Left out, a step that waits for one says no more than what was asked and answered.
   */
  readonly dutyWordsOf?: ((duty: RunDuty) => string | null) | undefined;
  /**
   * The pass's clock, in milliseconds since the epoch. A `checking` step whose check waits on a condition written Unknown for
   * `CONDITION_PATIENCE` or longer says `awaiting condition` (reason `AwaitingCondition`, phase `waiting`). Left out, no row is overdue.
   */
  readonly now?: number | undefined;
  /**
   * Whether each task's session is parked (`parkedOf` in views-words.ts): held at its hook with the call it stopped `after`, or ended
   * with the call it `cut`. A parked step at work says `paused` (`pausedWord`), reason `Paused`, in place of the engine's word. Left out,
   * none is.
   */
  readonly parkedOf?: (taskId: string) => { after?: string; cut?: string } | undefined;
  /**
   * The runs a held run waits on to succeed, as `holdsOf` reads them: said where `waiting on you` would be (`holdWord`). Left out,
   * the runs the hold names, each taken as one that may still succeed.
   */
  readonly holds?: readonly Wait[];
  /**
   * What each step at its gate asks besides a yes (`gatesAsking`), by step: said in its row's note, and counted. Left out, none is said.
   */
  readonly asking?: ReadonlyMap<string, GateAsking>;
  /**
   * The memory record of each task's current turn in which the kernel killed a process at its limit (`killedMemoryOf` in
   * views-words.ts): a step whose session or check it says so of carries the words in its note (`memoryNoted`). Left out, or undefined
   * for a task, no note says one.
   */
  readonly memoryOf?: (taskId: string) => AttemptMemory | undefined;
  /**
   * Why each task's session never started (`startErrorOf` in views-words.ts): a step whose session or check it says so of carries the
   * words in its note (`startErrorNoted`). Left out, or undefined for a task, no note says one.
   */
  readonly startErrorOf?: (taskId: string) => string | undefined;
  /**
   * The answer the runtime kept of each task's last attempt, its `terminationMessage`: an `unsigned` command node whose answer filled the
   * runtime's cap says so in its note (`answerNoted`). Left out, or undefined for a task, no note says one.
   */
  readonly answerOf?: (taskId: string) => string | undefined;
  /**
   * What each step waits for of its factory's Secrets, in words (`stepAwaits`): before its session or its command starts, and before its
   * checks do. A step due but for it says so where `pending` would be, and one filed, due again, in its note. Left out, no row says one.
   */
  readonly awaitsOf?: ((step: StepSpec) => { readonly session: readonly string[]; readonly checks: readonly string[] }) | undefined;
}

/** Whether a step carries a routing key a step's word reads: a condition's `routes:`, or a workflow node's `workflow:`. */
const routes = (step: StepSpec) => step.routes !== undefined || step.workflow !== undefined || step.kind === 'card';

/** Each step with what it says of the run's routing as data (`routesSaid`), beside its sentence; one that says nothing as it is. */
const routeNoted = (said: ReturnType<typeof routesSaid>, listed: Listing) => ({
  ...listed,
  steps: listed.steps.map((s) => {
    const route = said.get(s.name);
    return route === undefined ? s : { ...s, route };
  }),
});

/**
 * `listedSteps`, with the routing's rows laid over the steps it words (`routedRows`): a node `skipped (<condition>: <route>)`, a workflow
 * node `sent → <run>`, a condition never filed its route and the line that routes it by hand.
 *
 * Each step's standing is the assessment's (`stepWords`, `assess` on the run's one read), so the listing stands no step itself and says
 * what the pass says; the routing is laid over it only where a step has a routing key a word reads (`routes:`, `workflow:`): with none,
 * the words are the standings (`routedWords`).
 * @param input The run's steps, its one read, and the assessment of it where one was made already.
 */
export function listing(input: ListingInput) {
  const { steps, read } = input;
  const { run } = read;
  const assessed = input.assessed ?? assess(read);
  const stoodOf = (step: StepSpec) =>
    (assessed.stepWords.get(step.name) ??
      standing(
        step,
        run,
        read.phaseOf,
        read.signedOff,
        read.asked,
        read.steps,
        read.spendOf,
        read.verdictOf,
      )) satisfies StoodWord as StoodWord;
  const statuses = new Map(steps.map((s) => [s.name, stoodOf(s).status]));
  const words = steps.some(routes) ? routedWords(steps, run, statuses, read.signedOff) : statuses;
  const rowsOf = listedSteps(input, assessed, stoodOf, words);
  const listed = answerNoted(
    input,
    conditionNoted(input, startErrorNoted(input, memoryNoted(input, admissionNoted(input, awaitedNoted(input, assessed, rowsOf))))),
  );
  const routing = { steps, run, closeoutOf: input.closeoutOf };
  const said = routesSaid(routing, words);
  const routed = routedRows(routing, words, said);
  const rows = listed.steps.map((s) => {
    const row = routed.get(s.name);
    if (row && 'besides' in row) return { ...s, message: `${s.message} · ${row.besides}` };
    return row ? { name: s.name, branch: s.branch, ...row } : s;
  });
  return routeNoted(said, { ...listed, steps: rows });
}

/**
 * Why the runtime holds a task queued, as it says so on its view (`TaskView.waits`): a slot of its pool, `pool` at its `ceiling`
 * (`WF_MAX_CONCURRENT`), or the memory it asks (`needBytes`) and the room the machine has above its floor (`roomBytes`). The
 * orchestrator's copy, held equal to the runtime's `AdmissionWait` in runtime-client.ts, since a pure file imports no runtime.
 */
export type HeldBack =
  | { readonly for: 'slot'; readonly pool: string; readonly ceiling: number }
  | { readonly for: 'memory'; readonly needBytes: number; readonly roomBytes: number; readonly keptBytes?: number }
  | { readonly for: 'unschedulable' };

/**
 * Why a queued task waits, as the api serves it (`QueuedFor`): memory with its need, its room and the memory kept for a person's turn
 * (null where none was withheld), a slot with its pool and ceiling, or `paused` for the engine `unschedulable` — which the store's pause
 * makes it (`storeAdmission`, runtime-client.ts). Null where it waits for nothing. Pure.
 * @param wait What the runtime says the task waits for, or undefined where it says nothing.
 */
export const queuedForOf = (wait: HeldBack | undefined) => {
  if (wait === undefined) return null;
  if (wait.for === 'unschedulable') return { for: 'paused' } satisfies QueuedFor;
  if (wait.for === 'slot') return { for: 'slot', pool: wait.pool, ceiling: wait.ceiling } satisfies QueuedFor;
  return { for: 'memory', needBytes: wait.needBytes, roomBytes: wait.roomBytes, keptBytes: wait.keptBytes ?? null } satisfies QueuedFor;
};

/**
 * What a queued task the runtime holds waits for, in the words the run cap's wait is said in (`slotWord`): what it waits for, and the
 * number that decides it — `waits for memory: needs 2.5Gi, 1Gi free, 2Gi kept for a person's turn (WF_KEPT_TURNS)`, `waits for a
 * session slot: <pool> has 4 at work (WF_MAX_CONCURRENT)`, or `waits for the store to resume: paused (nemia resume)`. Pure.
 * @param wait What the task waits for: memory, with the bytes it needs, the bytes free and the bytes kept, a session slot, with its
 * pool and its ceiling, or the engine unschedulable.
 */
export const admissionWords = (wait: HeldBack) =>
  wait.for === 'unschedulable'
    ? 'waits for the store to resume: paused (nemia resume)'
    : wait.for === 'memory'
      ? `waits for memory: needs ${memoryBytesWord(wait.needBytes)}, ${memoryBytesWord(wait.roomBytes)} free${wait.keptBytes === undefined ? '' : `, ${memoryBytesWord(wait.keptBytes)} kept for a person's turn (WF_KEPT_TURNS)`}`
      : `waits for a session slot: ${wait.pool} has ${wait.ceiling} at work (WF_MAX_CONCURRENT)`;

/**
 * Each step's note with why the runtime holds its task, its checks' or the install it waits for queued (`admissionWords`, each named
 * check said by its name), after the note's own words: read off the views on every pass, so a step whose tasks wait for nothing reads as it
 * did. In the note and not the word, so the word and the codes stay the engine's and a room that moves leaves the feed's word alone.
 */
const admissionNoted = ({ read, admissionWaitOf }: ListingInput, listed: Listing) => {
  if (!admissionWaitOf) return listed;
  const said = (taskId: string | null | undefined, of: string) => {
    const wait = taskId ? admissionWaitOf(taskId) : undefined;
    return wait ? `${of}${admissionWords(wait)}` : '';
  };
  return {
    ...listed,
    steps: listed.steps.map((s) => {
      const rec = read.run.steps[s.name];
      const named = rec?.check?.tasks === undefined ? [] : Object.entries(rec.check.tasks).map(([name, id]) => said(id, `check ${name} `));
      const installs = installsHolding(read.run, s.name).map((id) => said(id, 'install '));
      const words = [said(rec?.taskId, ''), ...(named.length ? named : [said(rec?.check?.taskId, 'check ')]), ...installs].filter(Boolean);
      return words.length ? { ...s, note: [s.note, ...words].filter(Boolean).join(' · ') } : s;
    }),
  };
};

/** What a check whose condition is written False comes to: refused, as its task exits once it runs. */
const CONDITION_REFUSED: CheckVerdict = { result: 'failed', exit: 1 };

/**
 * A `checking` row whose check waits on a condition written False for this try: the check's task only prints that verdict, so the row says
 * it now, failed as the check will be, and its note names the condition and the first sentence of what was written.
 */
const conditionRefused = (run: Run, s: Listing['steps'][number], names: readonly string[]) => {
  const refused = names.filter((name) => standingOfCondition(run, s.name, name) === 'refused');
  if (!refused.length) return undefined;
  const { reason: _reason, phase: _phase, on: _on, via: _via, ...rest } = s;
  const said = refused.map((name) => {
    const words = firstSentence(writtenFor(run, s.name, name)?.message ?? '');
    return `condition ${name} is False${words === '' ? '' : `: ${words}`}`;
  });
  const row = { message: `failed ✗ check (${verdictWord(1)})`, ...coded({ reason: 'CheckFailed' }), verdict: CONDITION_REFUSED };
  return { ...rest, ...row, note: [s.note, ...said].filter(Boolean).join(' · ') };
};

/**
 * Each step with what a `checking` row waits on, beside its note and never in it (`awaited`): for a step whose check waits on a condition
 * that is not decided, the wait in one sentence (`conditionWaitWords`), and the offers to write its conditions by hand (`byHandOffers`,
 * off `writerOf` and `now`). A condition Unknown past the patience
 * (`overdueConditions`, with `now`) makes the row `awaiting condition`, a wait on a person; one written False for
 * this try makes it failed at once (`conditionRefused`).
 */
const conditionNoted = ({ steps, read, writerOf, waitShownOf, now }: ListingInput, listed: Listing) => ({
  ...listed,
  steps: listed.steps.map((s) => {
    const spec = steps.find((one) => one.name === s.name);
    if (spec === undefined || s.message !== 'checking') return s;
    const names = stepChecks(spec).flatMap((c) => (c.condition === undefined ? [] : [c.condition]));
    const refused = conditionRefused(read.run, s, names);
    if (refused) return refused;
    const byHand = byHandOffers(read.run, s.name, names, { writerOf, now });
    const words = waitShownOf && conditionWaitWords(read.run, s.name, names, byHand, waitShownOf);
    const overdue = now !== undefined && overdueConditions(read.run, s.name, names, now).length > 0;
    const { reason: _reason, phase: _phase, on: _on, via: _via, ...rest } = s;
    const row = overdue ? { ...rest, message: 'awaiting condition', ...coded({ reason: 'AwaitingCondition' }) } : s;
    return words === undefined ? row : { ...row, awaited: { words, byHand } };
  }),
});

/**
 * Each step's note with what its current try's session and check say of a kill at the memory limit (`outOfMemoryWords`), after the note's
 * own words: read off the attempts on every pass, so a step whose tasks carry no such record reads as it did. The session's words name the
 * step's own `memory:` where it names one; a check runs under the daemon's default alone.
 */
const memoryNoted = ({ steps, read, memoryOf }: ListingInput, listed: Listing) => {
  if (!memoryOf) return listed;
  const { run } = read;
  const said = (taskId: string | null | undefined, own: string | undefined, of: 'session' | 'check') => {
    const killed = taskId ? outOfMemory(memoryOf(taskId), own) : undefined;
    return killed ? outOfMemoryWords(killed, own, of) : '';
  };
  const owns = new Map(steps.map((s) => [s.name, s.memory]));
  return {
    ...listed,
    steps: listed.steps.map((s) => {
      const rec = run.steps[s.name];
      const words = [said(rec?.taskId, owns.get(s.name), 'session'), said(rec?.check?.taskId, undefined, 'check')].filter(Boolean);
      return words.length ? { ...s, note: [s.note, ...words].filter(Boolean).join(' · ') } : s;
    }),
  };
};

/**
 * Each step's note with why its current try's session, or its checks, never started (`startErrorOf`, each named check said by its name),
 * after the note's own words: a bare `failed` would leave a person to find the refusal in the engine's files.
 */
const startErrorNoted = ({ read, startErrorOf }: ListingInput, listed: Listing) => {
  if (!startErrorOf) return listed;
  const said = (taskId: string | null | undefined, words: string) => {
    const why = taskId ? startErrorOf(taskId) : undefined;
    return why ? `${words}: ${why}` : '';
  };
  return {
    ...listed,
    steps: listed.steps.map((s) => {
      const rec = read.run.steps[s.name];
      const named = Object.entries(rec?.check?.tasks ?? {}).map(([name, id]) => said(id, `check ${name} did not start`));
      const checks = named.length ? named : [said(rec?.check?.taskId, 'check did not start')];
      const words = [said(rec?.taskId, 'did not start'), ...checks].filter(Boolean);
      return words.length ? { ...s, note: [s.note, ...words].filter(Boolean).join(' · ') } : s;
    }),
  };
};

/**
 * Each `unsigned` command node's note with why, where its answer filled the runtime's cap on what it keeps (`answerCut`,
 * `answerCutWords`), after the note's own words: a bare `unsigned` would leave a person to find the cut in the bytes.
 */
const answerNoted = ({ steps, read, answerOf }: ListingInput, listed: Listing) => {
  if (!answerOf) return listed;
  return {
    ...listed,
    steps: listed.steps.map((s) => {
      const taskId = read.run.steps[s.name]?.taskId;
      const command = steps.some((one) => one.name === s.name && one.run !== undefined);
      const bytes = command && s.message === 'unsigned' && taskId ? answerCut(answerOf(taskId)) : undefined;
      return bytes === undefined ? s : { ...s, note: [s.note, answerCutWords(bytes)].filter(Boolean).join(' · ') };
    }),
  };
};

/**
 * How often a step was said to (`nemia say`): to its current try's sessions (`saidWord`), and before a session of that try began
 * (`saidBeforeWord`): the words kept on its task, and those kept before it was filed (`keptBefore`). And how often its factory told that
 * try its new rules (`rulesToldWord`).
 */
const notedSaid = (run: Run, name: string, saidTo: NonNullable<ListingInput['saidTo']>) => {
  const { heard, ahead, rules } = saidTo(name);
  return [saidWord(heard), saidBeforeWord(keptBefore(run, name).length + ahead), rulesToldWord(rules)].filter(Boolean).join(' · ');
};

/** What a step's note says of the pass: why its work is not handed off, the need that holds it, and the steps it runs without. */
const besidesNote = (assessed: Assessment, run: Run, step: StepSpec) =>
  [
    ...unhandedOf(run.steps[step.name]).map((why) => `its work is not handed off: ${why}`),
    neededNote(assessed, run, step),
    withoutNote(run, step.name),
  ]
    .filter(Boolean)
    .join(' · ');

/** The row of a step neither its task nor its gate words: idle (`idleRow`), or omitted, with how it ended as its own row said it before. */
const restingRow = (
  read: AssessRead,
  assessed: Assessment,
  step: StepSpec,
  dutyWordsOf: Parameters<typeof idleRow>[3],
  stood: StoodWord,
  waitingOnYou: string[],
) => {
  const { run } = read;
  const ended = stood.omittedFrom;
  if (ended === undefined) return idleRow(run, assessed, step.name, dutyWordsOf, stood, waitingOnYou);
  const how =
    stepMeaningOf(ended).budget === null
      ? (judgedRow(ended, verdictRead(read, step.name), false)?.message ?? ended)
      : budgetStatus(step, ended, read);
  return { name: step.name, message: `omitted · ${how}`, ...coded({ reason: 'Omitted' }), branch: run.steps[step.name]?.branch ?? null };
};

/**
 * What the step `step` waits for of its factory's Secrets before what is due of it: its session, a try or a round of it, and its checks;
 * nothing where nothing is due.
 */
const awaitedBy = ({ ready, due, check }: Assessment, step: StepSpec, awaitsOf: NonNullable<ListingInput['awaitsOf']>) => {
  const { name } = step;
  const retry = due.retry.find((r) => r.step === name);
  const starts = ready.includes(name) || (retry !== undefined && retry.mode !== 'recheck') || due.round.some((r) => r.target === name);
  const checked = check.includes(name) || retry?.mode === 'recheck';
  if (!starts && !checked) return [];
  const { session, checks } = awaitsOf(step);
  return [...(starts ? session : []), ...(checked ? checks : [])];
};

/** The rows with what each step due waits for of its factory's Secrets (`awaitsOf`): in place of `pending`, else in its note. */
const awaitedNoted = (input: ListingInput, assessed: Assessment, listed: Listing) => {
  const { awaitsOf } = input;
  if (awaitsOf === undefined) return listed;
  const steps = new Map(input.steps.map((step) => [step.name, step]));
  const rows = listed.steps.map((row) => {
    const step = steps.get(row.name);
    const said = step === undefined ? [] : awaitedBy(assessed, step, awaitsOf);
    if (said.length === 0) return row;
    if (row.reason === 'Pending') return { ...row, message: said.join(' · ') };
    return { ...row, note: [row.note, ...said].filter(Boolean).join(' · ') };
  });
  return { ...listed, steps: rows } satisfies Listing;
};

/** The steps a filed step runs without (`StepRecord.without`); nothing where it runs on all it waits on. */
const withoutNote = (run: Run, name: string) => {
  const record = run.steps[name];
  return record?.taskId && record.without?.length ? `without ${record.without.join(', ')}` : '';
};

/** Whether the step `name` of a run already begun is due and waits on a need of every session. */
const neededBy = (assessed: Assessment, name: string) => assessed.dueOnNeeds?.steps.includes(name) === true;

/** What a step filed before says of its next try or round where a need of every session holds it; nothing where none does. */
const neededNote = (assessed: Assessment, run: Run, step: StepSpec) =>
  neededBy(assessed, step.name) && !notFiled(run, step) ? waitingOnNeedsWord(assessed.waitingOnNeeds ?? []) : '';

/**
 * What `nemia get runs` shows for each step of a run. Pure, like `decision`, and tested the same way.
 *
 * The words are `stepStatus`'s, so the list says what the run established and not only what the
 * engine settled: `verified ✓`, `checking`, `failed ✗ check (exit 1)`, `unsigned` — and `unverified`
 * for a step whose only evidence is its own word, on every line where that is true, because a step
 * nobody checked must not pass for one somebody did.
 *
 * Where the run has no verdict of its own, the step's closeout goes beside the word — `closeout unreadable`
 * for one nobody can read. A step that stopped itself `blocked` ended its session as cleanly as one that
 * finished the work, so the engine's phase reads `succeeded` for both; `BLOCKED` is shouted beside it, in
 * the word `nemia decide` uses. A step still running shows the engine's own word for it, and a session whose
 * harness blocked it (`sessionBlocked`) what the harness says it waits for (`waitingWords`). Nothing is inferred
 * for a step with no closeout — a missing closeout is not a claim that the work was done, and a run with
 * none still lists. A cap reached says what was spent and the cap in force; a looping step held on another
 * step's budget shows that step's.
 *
 * One line per step, deliberately. The summary, `needs` and a check's output were written for
 * `nemia decide`, where there is room to read them; here they would turn a list into a report.
 *
 * A step never filed that the run's words read at its gate (`runWords`: a gated table condition whose table answered) is listed there, as
 * a gated step that signed off is: awaiting approval, waiting on you, its note the approval and the send-back of what it routes on.
 *
 * Who a run waits on is asked again here, so a caller's stale list cannot say a run that started, or was
 * called off, waits on a run or a slot. A root not filed names them. The engine's word for a settled task
 * is its outcome, and `input-required` reads as it signed (`phaseOfView`), while its line prints the word.
 *
 * Nothing waits on a person for a step the next tick tries again, nor for a loop going round again, and
 * none of either is due on a run cancelled, pruned or held, whose `waitingOnYou` is empty. A step a round
 * due files again reads no budget hold (`roundSpans`).
 *
 * A step's note says, in order: its try, or the try, round or send-back due
 * or that a person accepted its loop (`nemia approve`), never their words, which are free text in a padded column; at its gate, the
 * approval and the send-back; how many times it was
 * spoken to, and how many before its session began (`saidBeforeWord`); and what it was denied. Its cost goes beside
 * its word once measured, unless the word already shows it.
 *
 * @param assessed `assess` on the run's one read: the tries, rounds and send-backs due, read here and never judged again.
 * @param stoodOf Where a step stands on this pass (`stepWords`).
 * @param routed Every step's word on this pass, routing and all (`routedWords` over `stood`).
 */
function listedSteps(
  {
    steps,
    read,
    asking: gatesAsk,
    phaseOf,
    closeoutOf,
    answers = [],
    waits = [],
    saidTo = () => ({ heard: 0, ahead: 0, rules: 0 }),
    slot,
    waitingOf = () => undefined,
    deniedOf = () => refusedCallsOf(undefined),
    ranOnOf = () => undefined,
    parkedOf = () => undefined,
    holds,
    dutyWordsOf,
  }: ListingInput,
  assessed: Assessment,
  stoodOf: (step: StepSpec) => StoodWord,
  routed: ReadonlyMap<string, StepStatus>,
) {
  const { run, spendOf, sessionBlocked } = read;
  const waiting = gated(run) ? [...waits] : [];
  const held = slot && !waiting.length && !hasStarted(run) && !run.cancelledAt ? slot : undefined;
  const { retry: due, round: rounds } = assessed.due;
  const refiled = roundSpans(steps, rounds);
  const waitingOnYou: string[] = [];
  const exhausted = new Set<string>();
  const heldLoops = new Set<string>();
  const atGates = new Set<string>();
  const priced = new Set<string>();
  const rows = steps.map((step) => {
    const row: Listing['steps'][number] = restingRow(read, assessed, step, dutyWordsOf, stoodOf(step), waitingOnYou) ?? lineOf(step);
    const spent = stepSpend(run, step.name, spendOf);
    const cost = spendKnown(spent) && !priced.has(step.name) ? { cost: spentWord(spent) } : {};
    const retry = due.find((r) => r.step === step.name);
    const round = rounds.find((r) => r.step === step.name);
    const accepted = step.loop ? acceptanceOf(run, step.name) : undefined;
    const tried = retry
      ? dueNote(step, run, retry)
      : round
        ? roundDueNote(steps, round)
        : exhausted.has(step.name)
          ? exhaustedNote(step, run, loopOver(steps, step, run, spendOf).length > 0)
          : heldLoops.has(step.name)
            ? heldNote(step, run)
            : accepted
              ? acceptedNote(step, run, accepted)
              : tryNote(step, run.steps[step.name], steps, Boolean(answerOf(run, step.name, answers)));
    const gate = atGates.has(step.name) && !retry ? gateNote(run, step.name, sendBackTo(step, run)) : '';
    const note = [tried, gate, besidesNote(assessed, run, step), row.note, notedSaid(run, step.name, saidTo)].filter(Boolean).join(' · ');
    const roundDue = round && !retry ? { roundDue: true as const } : {};
    return { ...row, ...(note ? { note } : {}), ...roundDue, ...taskRow(run.steps[step.name]?.taskId, ranOnOf, deniedOf), ...cost };
  });

  function lineOf(step: StepSpec) {
    const { name } = step;
    const taskId = run.steps[name]?.taskId;
    const branch = run.steps[name]?.branch ?? null;
    const { status: stoodAs, own } = stoodOf(step);
    const stands: StepStatus = notFiled(run, step) && atGate(routed.get(name)) ? 'awaiting approval' : stoodAs;
    if (notFiled(run, step) && !atGate(stands)) {
      return { name, ...unfiled(step, waiting, held, assessed.waitingOnNeeds, neededBy(assessed, name)), branch };
    }

    const status = refiled.has(name) ? own : stands;
    if (holdsTheRun(status) && !due.some((r) => r.step === name) && !rounds.some((r) => r.step === name)) waitingOnYou.push(name);
    const meaning = stepMeaningOf(status);
    if (meaning.budget !== null) {
      if (step.loop && meaning.budget === 'over' && satisfiesAfter(own)) heldLoops.add(name);
      if (meaning.budget === 'cut' || overBudget(step, run, spendOf)) priced.add(name);
      return { name, message: budgetStatus(step, status, { run, steps, spendOf }), ...coded(REASON_OF[status]), branch };
    }
    if (meaning.atGate) {
      atGates.add(name);
      return { name, message: 'awaiting approval', ...coded({ reason: 'AwaitingApproval' }), branch };
    }
    if (meaning.outOfRounds) {
      exhausted.add(name);
      return { name, message: 'rounds exhausted', ...coded({ reason: 'AwaitingRound' }), branch };
    }
    if (meaning.taskLost) return lostRow(name, taskId, branch);
    const judged = judgedRow(status, verdictRead(read, name), assessed.waitingOnPause?.checks.includes(name) === true);
    if (judged) return { name, ...judged, branch };

    return { name, ...taskWord(status, taskId, closeoutOf(name), { phaseOf, parkedOf, waitingOf, sessionBlocked }), branch };
  }

  const decide = assessed.toDecide;
  return {
    steps: asking(rows, steps, run, waitingOnYou, closeoutOf, gatesAsk),
    waitingOnYou: honoursAsks(run) ? waitingOnYou : [],
    waiting,
    ...(holdOf(run) && !run.cancelledAt ? { holding: holds ? [...holds] : heldOn(holdOf(run) ?? { until: [] }) } : {}),
    ...(held ? { slot: held } : {}),
    ...costOf(runSpend(run, spendOf)),
    ...(decide ? { toDecide: decide } : {}),
  };
}

/**
 * A step over its budget, or ended at it, in a word: what its tries have cost of its cap, or the steps of its loop that are over theirs.
 * @param step The step.
 * @param status Its status: `budget exhausted`, or `over budget`.
 * @param read The run, its steps and what each task spent.
 */
function budgetStatus(step: StepSpec, status: StepStatus, read: { run: Run; steps: readonly StepSpec[]; spendOf: SpendOf }) {
  const { run, steps, spendOf } = read;
  const spent = stepSpend(run, step.name, spendOf);
  const cap = budgetOf(step, run);
  const of = cap === undefined ? '' : ` of ${budgetWord(cap)}`;
  if (stepMeaningOf(status).budget === 'cut')
    return `budget exhausted${spent.measured ? ` ${spentWord(spent)}${of}` : cap === undefined ? '' : ` at ${budgetWord(cap)}`}`;
  if (overBudget(step, run, spendOf)) return `over budget ${spentWord(spent)}${of}`;
  return `over budget — ${loopOver(steps, step, run, spendOf)
    .map((o) => `${o.name} ${spentWord(o.spent)} of ${budgetWord(o.cap)}`)
    .join(', ')}`;
}

/** What was spent as a listing says it: nothing where it is not known. */
const costOf = (spent: ReturnType<typeof runSpend>) => (spendKnown(spent) ? { cost: spentWord(spent) } : {});

/**
 * The row of a join a pass has read, in its words, the join put among the steps `waitingOnYou` where it asks about a part: undefined for
 * any other.
 */
const joinRow = (run: Pick<Run, 'steps'>, name: string, stands: StepStatus, waitingOnYou: string[]) => {
  const record = run.steps[name];
  if (record?.join === undefined) return undefined;
  if (holdsTheRun(stands)) waitingOnYou.push(name);
  return { name, message: joinWords(record.join.parts), ...coded(REASON_OF[stands]), branch: record.branch ?? null };
};

/** The row of a step that files nothing of its own: one its run's setup holds, or a join; undefined for any other. */
const idleRow = (
  run: Pick<Run, 'id' | 'steps'>,
  assessed: Assessment,
  name: string,
  dutyWordsOf: ListingInput['dutyWordsOf'],
  stood: StoodWord,
  waitingOnYou: string[],
) => setupRow(run, assessed, name, dutyWordsOf) ?? joinRow(run, name, stood.status, waitingOnYou);

/** The row of a step its run's setup holds, `waiting on setup: <why>` (`waitingOnSetup`): undefined for any other. */
const setupRow = (run: Pick<Run, 'steps'>, assessed: Assessment, name: string, dutyWordsOf: ListingInput['dutyWordsOf']) => {
  const held = assessed.waitingOnSetup?.find((one) => one.step === name);
  if (held === undefined) return undefined;
  const branch = run.steps[name]?.branch ?? null;
  return {
    name,
    message: `${SETUP_WAIT}: ${(held.duty && dutyWordsOf?.(held.duty)) ?? held.message}`,
    ...coded({ reason: 'Waiting', on: 'setup' }),
    branch,
  };
};

/** The row of a step whose task the engine has no record of: `lost`, with the task it names. */
const lostRow = (name: string, taskId: string | null | undefined, branch: string | null) => ({
  name,
  message: 'lost',
  ...codedStep(REASON_OF.lost),
  note: `the engine has no record of task ${taskId}`,
  branch,
});

/** Whether a step's status, where it has one, waits at its gate. */
const atGate = (status: StepStatus | undefined) => status !== undefined && stepMeaningOf(status).atGate;

/** Whether nothing of a step is filed for its try: no task, and for a wait node, which files none, no checks laid (`waitFiled`). */
const notFiled = (run: Pick<Run, 'steps'>, step: StepSpec) => !waitFiled(step, run.steps[step.name]);

/**
 * A step not filed: waiting on the steps before it (`Pending`), on the runs it `waits` on (`waitWord`; `Waiting` on `run`), on the needs
 * of its run that are missing (`waitingOnNeedsWord`, `waiting on <need>: <fix>`, beside its phase: `Pending`; in a run already begun,
 * where the step is due but for them, `dueOnNeeds`), on a run slot the limit
 * `held` it for (`slotWord`; `Waiting` on `limit`), or on nothing yet (`Pending`).
 */
function unfiled(
  step: StepSpec,
  waits: readonly Wait[],
  held: RunSlot | undefined,
  needs: readonly NeedWaited[] | undefined,
  dueOnNeeds: boolean,
) {
  if (needs?.length && dueOnNeeds) return { message: waitingOnNeedsWord(needs), ...coded({ reason: 'Pending' }) };
  if (step.after.length) return { message: 'pending', ...coded({ reason: 'Pending' }) };
  if (waits.length) return { message: waitWord(waits), ...coded({ reason: 'Waiting', on: 'run' }) };
  if (needs?.length) return { message: waitingOnNeedsWord(needs), ...coded({ reason: 'Pending' }) };
  return held
    ? { message: slotWord(held), ...coded({ reason: 'Waiting', on: 'limit' }) }
    : { message: 'pending', ...coded({ reason: 'Pending' }) };
}

/** A row's codes: its reason and what qualifies it, and the phase that reason stands in (`codedStep`). */
const coded = codedStep;

/**
 * The word of a step the run has no verdict of its own on, its closeout `c` beside it: the status it is shown by where it has no task or
 * the record says `unsigned` or `unverified`; else `paused` where its session is parked (`pausedWord`, reason `Paused`), or the engine's
 * word for its task, with what a session its harness blocked waits for (`sessionBlocked`, `waitingWords`).
 */
function taskWord(
  status: StepStatus,
  taskId: string | null | undefined,
  c: Closeout | { error: string } | undefined,
  read: Required<Pick<ListingInput, 'phaseOf' | 'parkedOf' | 'waitingOf'>> & Pick<AssessRead, 'sessionBlocked'>,
) {
  const said = !c ? '' : 'error' in c ? ' · closeout unreadable' : ` · ${c.outcome === 'blocked' ? 'BLOCKED' : 'done'}`;
  const engine = typeof taskId === 'string' && taskId !== '' && !stepMeaningOf(status).closeoutRefused && !stepMeaningOf(status).onItsWord;
  const parked = engine ? read.parkedOf(taskId) : undefined;
  if (parked) return { message: `${pausedWord(parked)}${said}`, ...coded({ reason: 'Paused' }) };
  const word = engine ? read.phaseOf(taskId) : status;
  const waitsFor = engine && read.sessionBlocked(taskId) ? read.waitingOf(taskId) : undefined;
  return { message: `${word}${said}`, ...coded(saidReason(word, c)), ...(waitsFor ? { waits: waitingWords(waitsFor) } : {}) };
}

/**
 * The reason of a step's word where nothing narrower is known of it: `AwaitingAnswer` by the closeout where its closeout `c` signed off
 * blocked, whatever the word; else the engine's word for its task (`ENGINE_REASON`), or the status it is shown by where it has no task
 * or no word of the engine's counts (`REASON_OF`) — and, for a word that names no reason of its own (`unverified`, and the engine's
 * `input-required`, `idle` and `restarting`), what its closeout says: done, or unreadable. `unknown`, a task the engine has no record
 * of, stays `Unknown` whatever its closeout, as the feed has always read it.
 */
function saidReason(word: StepStatus | ListedPhase, c: Closeout | { error: string } | undefined) {
  if (c && !('error' in c) && c.outcome === 'blocked') return { reason: 'AwaitingAnswer', via: 'closeout' } satisfies QualifiedStep;
  const known =
    word === 'unverified'
      ? undefined
      : Object.hasOwn(ENGINE_REASON, word)
        ? ENGINE_REASON[word as ListedPhase]
        : REASON_OF[word as StepStatus];
  if (known !== undefined && (known.reason !== 'Unknown' || word === 'unknown')) return known satisfies QualifiedStep;
  return { reason: !c ? 'Unknown' : 'error' in c ? 'UnreadableCloseout' : 'Succeeded' } satisfies QualifiedStep;
}

/** What a check's verdict is as codes while it runs, and while the pause keeps it from being filed: running, with no exit yet. */
const CHECK_RUNNING: CheckVerdict = { result: 'running', exit: null };

/**
 * A step's check's verdict as codes, read when asked: the table's (`checkVerdictOf`), off the phase its checks stand in and what the
 * check exited with.
 * @param read The run's one read.
 * @param name The step's name.
 */
const verdictRead = (read: Pick<ListingInput['read'], 'run' | 'verdictOf' | 'phaseOf'>, name: string) => () => {
  const check = read.run.steps[name]?.check;
  return checkVerdictOf(check ? checksPhase(check, read.phaseOf) : 'failed', read.verdictOf(name) ?? 'unfinished');
};

/**
 * The row of a step its run judged by its check or a person refused: `verified ✓`; `checking` while its check is filed, else `waiting on
 * the pause` (`PAUSE_WAIT`) with its note, where the pause keeps it from being filed (`held`); `failed ✗ check (exit 1)` by its verdict
 * (`verdictOf`); `denied`. Each with its codes, and a check's verdict as codes. Undefined for any other status.
 */
function judgedRow(status: StepStatus, verdictOf: () => CheckVerdict, held: boolean) {
  const meaning = stepMeaningOf(status);
  if (meaning.checkPassed)
    return { message: 'verified ✓', ...coded({ reason: 'CheckPassed' }), verdict: { result: 'passed', exit: 0 } } satisfies
      | (CodedStep & { message: string; verdict?: CheckVerdict; note?: string })
      | undefined;
  if (meaning.atWork === 'check')
    return (
      held
        ? { message: PAUSE_WAIT, ...coded({ reason: 'Waiting', on: 'pause' }), verdict: CHECK_RUNNING, note: PAUSE_WAIT_NOTE }
        : { message: 'checking', ...coded({ reason: 'Checking' }), verdict: CHECK_RUNNING }
    ) satisfies (CodedStep & { message: string; verdict?: CheckVerdict; note?: string }) | undefined;
  if (meaning.checkFailed) {
    const verdict = verdictOf();
    return {
      message: `failed ✗ check (${verdictWord(verdict.exit ?? 'unfinished')})`,
      ...coded({ reason: 'CheckFailed' }),
      verdict,
    } satisfies (CodedStep & { message: string; verdict?: CheckVerdict; note?: string }) | undefined;
  }
  if (meaning.deniedACall)
    return { message: 'denied', ...coded({ reason: 'Denied' }) } satisfies
      | (CodedStep & { message: string; verdict?: CheckVerdict; note?: string })
      | undefined;
  return undefined;
}

/**
 * The longest harness word a screen will print. Whatever `waitingFor` holds is the harness's, shown to a person verbatim, and on
 * `nemia get runs` it goes inside a column sized to the widest status: a long word from a future Claude Code would stretch the list.
 * Clipped, never dropped — but `claude agents` is the only place the rest of it is: every screen here words it through `waitingWords`, the
 * board's included (`StepNeeds.waitingFor.words`), so a word over this length is read whole nowhere else.
 */
const WAIT_CAP = 60;

/** The word of a step whose check is due and the pause keeps from being filed, where `checking` would say its check exists. */
export const PAUSE_WAIT = 'waiting on the pause';

/** The note beside `PAUSE_WAIT`: when the check it waits for is filed, on `nemia resume`. */
const PAUSE_WAIT_NOTE = 'its check is filed on nemia resume';

/**
 * A parked step's word: `paused`, `paused after its call to <tool>`, or `paused, its call to <tool> cut`.
 * @param parked The parked step's tool calls: the one it paused after, and the one cut, each absent where there is none.
 */
export const pausedWord = (parked: { after?: string; cut?: string }) =>
  parked.cut ? `paused, its call to ${parked.cut} cut` : parked.after ? `paused after its call to ${parked.after}` : 'paused';

/** A word that already names its own thing. `permission prompt` does not, and reads as `a permission prompt`; `the login dialog` does. */
const DETERMINED = /^(a|an|the|its|their|another|some|one|no)\b/i;

/**
 * What the harness says a blocked session is waiting for, in a sentence a person reads: `waiting for a permission prompt`.
 *
 * **One writer for these words**, because `nemia get runs`, `nemia decide` and the board all say the same fact and must not word it three
 * ways. The word itself is the harness's — no enum, here or in the engine — so all this does is put an
 * article in front of it and clip it: `a`/`an` by the sound, none where the word brings its own determiner or is plural. That rule is
 * a guess about English, not about the harness, and it is wrong for an odd noun phrase a harness emits; printing the word bare reads
 * wrong for `permission prompt`.
 *
 * **One line, whatever the harness sent.** The word is free text, so it can carry a newline — `permission prompt` naming a command it
 * would run, say — and `nemia get runs` pads each status to the width of the widest (`cli/main.ts`): a status with a newline in it breaks
 * its row in two and mis-aligns every other row of that run, and `nemia decide` splits the same way. So every run of whitespace becomes
 * one space before the word is measured or clipped.
 * @param waitingFor The harness's own word for what the session waits for, free text.
 */
export function waitingWords(waitingFor: string) {
  const shown = oneLine(waitingFor, WAIT_CAP);
  const article = DETERMINED.test(shown) || /s$/i.test(shown) ? '' : /^[aeiou]/i.test(shown) ? 'an ' : 'a ';
  return `waiting for ${article}${shown}`;
}

/** The calls `calls` after `word`, each one line, at most `DENIED_SHOWN` named, then how many more; nothing for none. */
const callsAfter = (word: string, calls: readonly string[]) => {
  if (!calls.length) return [];
  const named = calls.slice(0, DENIED_SHOWN).map((d) => oneLine(d, DENIED_CAP));
  const more = calls.length - named.length;
  return [`${word}: ${named.join(', ')}${more ? ` and ${more} more` : ''}`];
};

/**
 * What a step's sessions were refused, in a line a person reads: `denied: Skill(look), Bash(pytest)` for the calls judged,
 * `not checked: Bash(npm)` for those nobody judged, both joined by ` · ` — or nothing, for none. Pure.
 *
 * **One writer for these words**, as `waitingWords` is for a wait: `nemia get runs`, `nemia decide` and the board say the same fact. Each
 * call is the harness's own free text — a path, a command's first word — so each is made one line (`oneLine`) before it is joined: `nemia
 * get runs` prints the line in its note, `nemia decide` under the step, and a newline in either breaks the screen. At most `DENIED_SHOWN`
 * of each are named, then how many more.
 * @param refused The calls the step's sessions were refused, each in the harness's own words, the judged apart from the others.
 */
export function deniedWords(refused: RefusedCalls) {
  const unchecked = refused.unchecked.map((u) => u.call);
  return [...callsAfter('denied', refused.denied), ...callsAfter('not checked', unchecked)].join(' · ');
}

/**
 * What a person does about such a wait: `answer it in Claude Code: claude agents, session ae/<task>/1`, naming the session `claude agents`
 * lists it under (`nameFor`), or without it where no attempt is on the record yet. Its own writer, because a screen with room for the
 * whole sentence says it in one line (`harnessWaitLine`, `nemia decide`) and one whose card says the wait already puts this under it (the
 * board's banner): the same words either way, and never assembled twice.
 *
 * The advice assumes the wait is something a person can answer in the harness, as a `permission prompt` is: a `waitingFor` naming
 * something nobody can answer there is given the same advice.
 *
 * A step on a remote A2A agent (`harness: a2a:<name>`, given as `remote`) is in no Claude Code: its Task waits on its caller, and the
 * answer is a follow-up message on it, which `nemia say` sends; the question is the Task's last message, which `nemia logs` prints.
 * @param session The session's name as the harness lists it (`nameFor`), null where no attempt is on the record.
 * @param remote The run and the step of a step on a remote A2A agent; absent for a step of this machine.
 */
export const answerIn = (session: string | null, remote?: { run: string; step: string }) =>
  remote
    ? `read its question with nemia logs ${remote.run} ${remote.step}, and answer it with nemia say ${remote.run} ${remote.step} "<your answer>"`
    : `answer it in Claude Code: claude agents${session ? `, session ${session}` : ''}`;

/**
 * The wait and the advice in one line, for a screen with room for it: `waiting for a permission prompt — answer it in Claude Code: …`.
 * @param waitingFor The harness's own word for what the session waits for, free text.
 * @param session The session's name as the harness lists it, null where no attempt is on the record.
 * @param remote The run and the step of a step on a remote A2A agent; absent for a step of this machine.
 */
export const harnessWaitLine = (waitingFor: string, session: string | null, remote?: { run: string; step: string }) =>
  `${waitingWords(waitingFor)} — ${answerIn(session, remote)}`;

/**
 * What a step's current task says beside its note: what its session runs on (`ranOn`), then what it was denied (`denied`), each where
 * it says one; nothing for a step with no task.
 */
const taskRow = (
  taskId: string | null | undefined,
  ranOnOf: (taskId: string) => string | undefined,
  deniedOf: (taskId: string) => RefusedCalls,
) => {
  if (!taskId) return {};
  const ranOn = ranOnOf(taskId);
  const denied = deniedWords(deniedOf(taskId));
  return { ...(ranOn ? { ranOn } : {}), ...(denied ? { denied } : {}) };
};

/**
 * A step's word as `nemia get runs` prints it: the bare `needs-human` the row's message keeps, then what the harness says it waits for
 * (`waits`), then what its closeout said, where it gave one. `waits` is set on a row whose word is the engine's `needs-human` and on no
 * other (`lineOf`), so the word is built from it rather than found in the message.
 * @param s The step's row: its message and what the harness says it waits for, if anything.
 */
export const shownStatus = (s: Pick<Listing['steps'][number], 'message' | 'waits'>) =>
  s.waits ? `${NEEDS_HUMAN}: ${s.waits}${s.message.slice(NEEDS_HUMAN.length)}` : s.message;

/** The engine's word for a session its harness blocked, which a row's `waits` is said beside. */
const NEEDS_HUMAN = 'needs-human';

/**
 * Each row of a step waiting on a person (`waitingOnYou`) whose closeout asks questions, with how many (`asks`), and each at its gate with
 * what it asks besides a yes (`asking`), said in its note; every other as it is. None
 * on a run cancelled, pruned or held, which waits on no one.
 */
function asking(
  rows: Listing['steps'],
  steps: readonly StepSpec[],
  run: Pick<Run, 'cancelledAt' | 'pruned' | 'hold'>,
  waitingOnYou: readonly string[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
  gatesAsk: ReadonlyMap<string, GateAsking> = new Map(),
) {
  const waits = honoursAsks(run);
  return rows.map((row) => {
    const step = waits && waitingOnYou.includes(row.name) ? steps.find((s) => s.name === row.name) : undefined;
    const asks = step ? askedQuestions(step, closeoutOf(row.name)).flatMap((a) => a.questions).length : 0;
    const gate = step ? gatesAsk.get(row.name) : undefined;
    const note = [row.note, ...(gate?.asks ?? []).map(askLine)].filter(Boolean).join(' · ');
    return { ...row, ...(asks ? { asks } : {}), ...(gate ? { asking: gate } : {}), ...(note ? { note } : {}) };
  });
}

/**
 * A step's note as `nemia get runs` prints it: the row's note, then the condition it waits on (`awaited`), then how many questions its
 * closeout asks (`asks`), then what its current try was denied (`denied`), last.
 * @param s The step's row: its note, its wait, its closeout's questions, the harness it ran on and what it was denied.
 */
export const shownNote = (s: Pick<Listing['steps'][number], 'note' | 'awaited' | 'denied' | 'asks' | 'ranOn'>) =>
  [s.note, s.awaited?.words, s.asks ? `asks ${s.asks} question${s.asks === 1 ? '' : 's'}` : '', s.ranOn, s.denied]
    .filter(Boolean)
    .join(' · ') || undefined;

/**
 * A step at its gate, beside its line on `nemia get runs`: the two things a person can say, as the commands that say them. The send-back
 * goes to the step itself (`sendBackTo`).
 * Its files gone, neither word is left: `nemia approve` and `nemia retry` are each refused there (`filesGoneRefusal`). Cancelled, neither
 * is either (`approvalRefusal`): a cancelled run files nothing more, held or not. Held, neither is yet (`heldRefusal`).
 */
const gateNote = (run: Pick<Run, 'id' | 'pruned' | 'hold' | 'cancelledAt'>, step: string, back: readonly string[]) => {
  const held = holdOf(run);
  return (
    filesGoneWords(run) ??
    (run.cancelledAt
      ? `not approved, and never can be: the run was cancelled at ${run.cancelledAt}`
      : held
        ? heldLater(held, 'its approval')
        : `approve it: nemia approve ${run.id} ${step}${back.length ? ` — or send it back: ${back.map((name) => `nemia retry ${run.id} ${name} --message "<objection>"`).join(' or ')}` : ''}`)
  );
};

/**
 * What `nemia get runs` names after `→ waiting on you:`, one entry per step a person has to act on (`waitingOnYou`): the step's name —
 * and for a step at its gate, what is asked of them, `approve plan`, with what it asks besides (`GateAsking.words`): `approve plan · 1
 * wait, 2 to file`; and for a join that asks about a part, its row, which names the part and how it ended. Pure.
 * @param l The run's rows of steps, each by its name and reason, and the names of the steps a person has to act on.
 */
export const onYouWords = (l: {
  steps: ReadonlyArray<Pick<Listing['steps'][number], 'name' | 'reason' | 'asking'> & { readonly message?: string }>;
  waitingOnYou: readonly string[];
}) =>
  l.waitingOnYou.map((name) => {
    const row = l.steps.find((s) => s.name === name);
    if (row?.reason === 'AwaitingPart' && row.message !== undefined) return `${name}: ${row.message}`;
    if (row?.reason !== 'AwaitingApproval') return name;
    return `approve ${name}${row.asking?.words ? ` · ${row.asking.words}` : ''}`;
  });
