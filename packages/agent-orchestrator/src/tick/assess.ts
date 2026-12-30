/**
 * What should happen to a run now (`assess`), decided from the engine's view of each task and nothing else: what the tick files, and
 * whether the run is finished and what stopped it (`stoppedOnWord`). Pure; the tick acts on it, and the verbs and the screens ask it.
 */
import type { RunDuty } from '../duty/index.ts';
import { heldBySetup } from '../setup/index.ts';
import { retriesDue, type CheckKillOf, type Retry, type RetryAsk, type TipOf } from '../retry/index.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import { hasGate, roundSpans, standing, type BranchStanding, type Round, type RoundAsk, type SpendOf } from '../status/status.ts';
import { toDecide, type ToDecide } from '../ending/ending.ts';
import { conditionOf, routesTo, type StepSpec } from '../step/step.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { honoursAsks, type CloseoutAsked, type Run, type StepStatus, type TaskPhase } from '../record/record.ts';
import { isJoin } from '../joined/index.ts';
import { breaksRun, satisfiesAfter, stepMeaningOf, stopsFollowers } from '../step-meaning/step-meaning.ts';
import type { Closeout } from '../closeout/index.ts';
import { closeoutRefusals } from '../question/index.ts';
import type { Verdict } from '../check/index.ts';
import { roundsDue } from '../round/round.ts';
import { omissionsWritten, omittedSteps, type StoodWord } from '../omitted/omitted.ts';
import { nodeFate } from '../route/index.ts';
import { routeTaken, routedWords } from '../route/routed/index.ts';
import type { RunStatusWord } from 'objects';
import { hasStarted } from '../wait/wait.ts';
import { needsWaited, type NeedHeld, type NeedWaited } from '../needs/index.ts';
import { gateChanges } from '../gate-changes/gate-changes.ts';
import { sentUnderHold } from '../step-asks/step-asks.ts';
import { downstreamOf } from '../workspace/index.ts';
import { stepChecksDue } from '../check/index.ts';

export type Assessment = {
  /**
   * Steps whose predecessors are all satisfied — verified, unverified or sent — or skipped, at least one satisfied, on the route their
   * condition answered (`nodeFate`), and which have not been filed. File these. Never a table condition, which the pass answers unfiled,
   * nor a workflow node (`send`).
   */
  ready: string[];
  /**
   * Steps ready to run on what finished whose record does not name the steps omitted before them (`omissionsWritten`). Write it; the next
   * pass files them.
   */
  omit: string[];
  /** Workflow nodes (`workflow:`) due their run, on the route taken and never sent. Send these: each starts a run of its workflow. */
  send: string[];
  /** Steps that signed off with checks due: none filed yet, or one whose waits have all passed (`stepChecksDue`). File their checks. */
  check: string[];
  /** Steps to try again, and how: a check `retries:` still covers, or a person's `nemia retry`. File these. */
  retry: Retry[];
  /** Loops to go round again: a looping step that said `again: true` with rounds left, or a person's `nemia retry --round`. File these. */
  round: Round[];
  /** Steps that cannot run, because something they wait on stops what follows it (`stopsFollowers`). */
  unreachable: string[];
  /**
   * The run in one word. `failed` is a run in which a step broke: its task failed or was stopped, or its check refused it or did not
   * finish. A run stopped on a person alone is not `failed`: `awaiting approval` when every step that stops what follows it waits at its
   * gate, and `waiting` when a person's word is what stops it otherwise — a step that signed off blocked, or unsigned, a loop out of
   * rounds, a cap reached (`stoppedOnWord`). Each of the three is a run that stopped: it is at rest, and no longer in flight.
   */
  status: RunStatusWord;
  /**
   * What a person has to decide about the run's result, when the run is at it and nobody has (`toDecide`). Absent while there is nothing.
   */
  toDecide?: ToDecide;
  /**
   * The runs a person holds this one until (`Run.hold`), while the hold stands: the run is `running`, and nothing is due — no step, check,
   * try or round — nor asked of anyone (`toDecide`). What is in flight runs on. Absent on a run nobody holds.
   */
  holdUntil?: string[];
  /**
   * The needs the run waits on (`needsHolding`), each with what it is and what puts it in place. Of a run that has filed nothing: nothing
   * is due nor asked of anyone, the run is `running` and takes no slot, and its next pass after a need reads met files its first step. Of a
   * run already begun, the machine's wall alone, where something is due (`dueOnNeeds`). Absent on a run no need holds.
   */
  waitingOnNeeds?: NeedWaited[];
  /**
   * What a run already begun waits to file until `waitingOnNeeds` read met: every step whose session, try, round or check the pass would
   * file, by name, as `waitingOnPause` says them. Nothing of them is filed; what is at work runs on, and the run keeps its status and
   * its slot.
   */
  dueOnNeeds?: { steps: string[]; checks: string[] };
  /**
   * What waits on the store's pause (`Run.pause`) on this pass: every step whose session, try, round or check the pass would file, by
   * name (`steps`), and the steps among them whose check is what waits (`checks`). Nothing of them is filed, and the run counts against the
   * cap on runs in flight for them. Absent while the store is not paused, and on a run nothing of which waits
   * on the pause.
   */
  waitingOnPause?: { steps: string[]; checks: string[] };
  /**
   * What the run's setup keeps from being filed, though it is due: each step whose worktree could not be made, or that waits for a duty a
   * program was asked for (`duty`), with why (`heldBySetup`). It stays among what is due, so the pass makes the next attempt when it
   * comes; the run is `running`, and asks nobody. Absent where none is.
   */
  waitingOnSetup?: { step: string; message: string; duty?: RunDuty }[];
  /**
   * Where each step stands on this pass, before any try, round or routing moves it (`standing`): its word, and its own work's under it; and
   * `omitted` where the run goes on without it, the word it would read otherwise beside it (`omittedFrom`).
   * What the listing words each row from, and `decision` reads, so neither stands a step again.
   */
  stepWords: ReadonlyMap<string, StoodWord>;
  /**
   * The tries and rounds due on this pass before the store's pause holds them back: what a person's ask, a check's
   * `retries:` or a loop's `again` makes due. `retry` and `round` are what of them the pass files now. None on a run cancelled or held,
   * and none of a person's ask on a pruned one (`honoursAsks`).
   */
  due: { retry: Retry[]; round: Round[] };
};

/**
 * What `assess` reads of a run, as one value: the run, its frozen steps, the readers made once of the engine's views (`readersOf` in
 * told.verb.ts), a person's asks, and where the result branches stand. `RunRead` (told.verb.ts) is this and what a
 * filing reads besides; a pure caller is handed one.
 */
export type AssessRead = {
  readonly steps: readonly StepSpec[];
  readonly run: Run;
  /** Each task's phase, as the engine's view of it says (`phaseOfView`). */
  readonly phaseOf: (taskId: string) => TaskPhase;
  /** How each step signed off, when it left a closeout (`closeoutReader`): a clean session can still say `outcome: "blocked"`. */
  readonly signedOff: (step: string) => Closeout | undefined;
  /** Whether a task was asked for a closeout (`closeoutAsked`). */
  readonly asked: (taskId: string) => CloseoutAsked;
  /** What each step's current check exited with (`exitVerdicts`), read only for a check that did not pass. */
  readonly verdictOf: (step: string) => Verdict | undefined;
  /** What the OOM killer did to each step's current check (`checkKills`): a check the machine killed is run again by `retries:`. */
  readonly checkKillOf: CheckKillOf;
  /** Whether a task's session is blocked by its harness (`harnessBlocked`): what makes a person's try of it due, to stop it first. */
  readonly sessionBlocked: (taskId: string) => boolean;
  /** What each task's sessions cost (`spendReader`): what holds a step over its `budget:`. */
  readonly spendOf: SpendOf;
  /** What people asked for with `nemia retry`, and the run has not consumed yet. */
  readonly asks: readonly RetryAsk[];
  /** What people asked for with `nemia retry --round`, and the run has not consumed yet. */
  readonly roundAsks: readonly RoundAsk[];
  /** Where each result branch stands against the base branch: what says a run with no gated ending is one nobody has decided. */
  readonly standings: readonly BranchStanding[];
  /**
   * The needs of the run's workflow and of its place as the latest sweep read them, each with its words (`runNeeds`): what holds a run that
   * has filed nothing. Left out, none, as where the process keeps no reading.
   */
  readonly needs?: readonly NeedHeld[];
  /**
   * Where each branch of the run's repository is now, as the reader read it (the pass's heads, `nemia decide`'s and the list's `git`): what
   * a person's `--recheck` of a blocked step is judged on (`blockedRecheck`). Left out, none was read, and no blocked step is rechecked.
   */
  readonly tipOf?: TipOf;
};

/**
 * What should happen to this run now. Pure — hand it the engine's view of each task and it decides; it reads no disk and calls no
 * engine.
 *
 * - A cancelled run files nothing more, however its predecessors ended: no step, no check, no try, no round.
 * - A pruned run honours no person's ask, since its worktrees are gone (`mayFile`): an ask written by hand is no try due. A held run
 *   honours none until the hold lifts, files nothing and asks nothing of a person; it is `running`, since a hold is no decision about the
 *   work, with `holdUntil`; under a hold an approval put, the nodes that carry out the changes it accepted are sent all the same
 *   (`sentUnderHold`), unless a need or the pause holds them. It keeps `unreachable`, since what can never run is a fact about the steps.
 * - A run that has filed nothing waits on each need of its workflow and place read missing (`needsWaited`), after a person's hold: it
 *   files nothing, asks nothing, is `running` with `waitingOnNeeds`, and takes no slot. A run that has filed a task is held by a need of
 *   every session alone, the machine's wall: as the pause leaves one, its status kept, nothing due and what was due in `dueOnNeeds`.
 * - A step about to be tried again, and a looping step whose loop goes round again, is `running`: what waits on it waits. No step of a
 *   round due is `over budget` (`roundSpans`): the round is what a person raised the cap for.
 * - A step that stopped, with nothing of the run's own due for it, is `omitted` where every step after it runs on what finished
 *   (`omittedSteps`): it stops nothing, asks nobody, and leaves the run to succeed. A looping step omitted over a budget takes its round
 *   with it: a step of its loop that was over budget for that round alone reads its own ending (`roundsGivenUp`).
 * - A check already filed is never filed twice; a step that waits on one that stops its followers is `unreachable`, never left to hang.
 * - While the store is paused (`Run.pause`) nothing is due — no step, check, try or round — and what
 *   would be goes to `waitingOnPause`; a person's asks are honoured as for any run, so a step asked for again is `running`, and its ask
 *   waits on its file for the lift. What a person decides (`toDecide`) is still asked: a word given is kept for the next pass.
 *
 * The read is the pass's (`readRun`), and every reader of a run is handed it, so the tick, the verbs and the screens say one thing of it.
 * @param read The pass's read of the run: its record, its steps and the engine's views of its tasks.
 */
export function assess(read: AssessRead) {
  const {
    steps,
    run,
    phaseOf,
    signedOff: closeoutOf,
    asked: askedCloseout,
    verdictOf,
    checkKillOf,
    sessionBlocked,
    spendOf,
    standings,
  } = read;
  const [asks, roundAsks] = honoursAsks(run) ? [read.asks, read.roundAsks] : [[], []];
  const stood = new Map(steps.map((s) => [s.name, standing(s, run, phaseOf, closeoutOf, askedCloseout, steps, spendOf, verdictOf)]));
  const stepWords = new Map<string, StoodWord>([...stood].map(([name, st]) => [name, { status: st.status, own: st.own }]));
  const nothing = {
    ready: [],
    omit: [],
    send: [],
    check: [],
    retry: [],
    round: [],
    stepWords,
    due: { retry: [], round: [] },
  };
  if (run.cancelledAt) return { ...nothing, unreachable: [], status: 'cancelled' } satisfies Assessment;

  const status = routedWords(steps, run, new Map([...stood].map(([name, st]) => [name, st.status])), closeoutOf);
  const due = retriesDue(
    steps,
    run,
    phaseOf,
    closeoutOf,
    askedCloseout,
    verdictOf,
    asks,
    sessionBlocked,
    spendOf,
    checkKillOf,
    read.tipOf,
    roundAsks,
  );
  for (const r of due) status.set(r.step, 'running');
  const round = roundsDue(steps, run, phaseOf, closeoutOf, askedCloseout, roundAsks, spendOf, verdictOf);
  unspent(status, stood, roundSpans(steps, round));
  for (const r of round) status.set(r.step, 'running');
  omissionsLaid(steps, run, status, stepWords);
  const { ready, omit, send, check, unreachable } = dueSteps(steps, run, status, closeoutOf, phaseOf);

  const all = [...status.values()];
  const overall: Assessment['status'] = succeeded(all)
    ? 'succeeded'
    : unreachable.length || all.some(stopsFollowers)
      ? stoppedOnWord(steps.flatMap((s) => wordsOf(status.get(s.name), stood.get(s.name))))
      : 'running';

  const held = holdOf(run);
  const waitingOnNeeds = needsWaited(hasStarted(run), read.needs ?? []);
  if (held) {
    const kept = send.filter((name) => sentUnderHold(dueNodeOf(read, held.gate, name), held.gate?.step ?? null));
    const under: Assessment = { ...nothing, send: kept, unreachable, status: 'running', holdUntil: [...held.until] };
    return underNeeds(waitingOnNeeds, underPause(run, under)) satisfies Assessment;
  }
  if (waitingOnNeeds.length && !hasStarted(run)) return { ...nothing, unreachable, status: 'running', waitingOnNeeds } satisfies Assessment;
  const decide = toDecide(steps, run, overall, (name) => status.get(name) ?? 'pending', standings);
  const assessed: Assessment = {
    ready,
    omit,
    send,
    check,
    retry: due,
    round,
    unreachable,
    status: overall,
    ...(decide ? { toDecide: decide } : {}),
    stepWords,
    due: { retry: due, round },
  };
  return underSetup(run, underNeeds(waitingOnNeeds, underPause(run, assessed))) satisfies Assessment;
}

/**
 * The steps whose worktree a pass needs for what it is due to file: each try's, each round's target, each check's and each ready step.
 * Pure.
 * @param a What the pass is due.
 */
export const setupSteps = (a: Pick<Assessment, 'ready' | 'check' | 'retry' | 'round'>) => [
  ...new Set([...a.ready, ...a.check, ...a.retry.map((r) => r.step), ...a.round.map((r) => r.target)]),
];

/** The assessment with what of it the run's setup holds named (`waitingOnSetup`): the same, where nothing is held. Pure. */
function underSetup(run: Run, a: Assessment) {
  const waitingOnSetup = setupSteps(a).flatMap((step) => {
    const held = heldBySetup(run, step);
    return held === undefined ? [] : [{ step, ...held }];
  });
  return waitingOnSetup.length ? { ...a, waitingOnSetup } : a;
}

/**
 * A node due while its run is held, as `sentUnderHold` reads it: whether it carries out changes the gate's approval accepted, and the gates
 * before it. One with nothing accepted to carry out waits with the rest, so an approval that filed nothing can still be taken back.
 */
const dueNodeOf = ({ steps, run, signedOff }: AssessRead, gate: { step: string } | undefined, name: string) => ({
  applies: steps.some(
    (s) => s.name === gate?.step && (gateChanges(run, s, steps, signedOff) ?? []).some((c) => c.node === name && !c.declined),
  ),
  behind: steps.filter((s) => hasGate(s, run) && downstreamOf(steps, s.name).has(name)).map((s) => s.name),
});

/** What a node's route and its parents' words make of it (`nodeFate`): the route its condition took, off its closeouts. */
function fateOf(
  step: StepSpec,
  steps: readonly StepSpec[],
  run: Run,
  closeoutOf: (step: string) => Closeout | undefined,
  wordOf: (name: string) => StepStatus,
) {
  const condition = conditionOf(step, steps);
  const taken = condition ? routeTaken(condition, run, closeoutOf, wordOf, steps) : undefined;
  return nodeFate(condition ? routesTo(condition, step.name) : undefined, taken, step.after.map(wordOf));
}

/**
 * What of the run's steps is due on this pass, off each step's word: a check nobody has filed, a node whose fate is ready (`nodeFate`, its
 * condition's route and its parents' words) filed as a session, or sent its card where it is a workflow node —
 * never a table condition, which the pass answers unfiled, nor a join, which files nothing; first told of the steps omitted before it
 * (`omit`) — and one that waits on a step that stops it,
 * unreachable. Pure.
 */
function dueSteps(
  steps: readonly StepSpec[],
  run: Run,
  status: ReadonlyMap<string, StepStatus>,
  closeoutOf: (step: string) => Closeout | undefined,
  phaseOf: (taskId: string) => TaskPhase,
) {
  const due: Pick<Assessment, 'ready' | 'omit' | 'send' | 'check' | 'unreachable'> = {
    ready: [],
    omit: [],
    send: [],
    check: [],
    unreachable: [],
  };
  const wordOf = (name: string) => status.get(name) ?? 'pending';
  for (const step of steps) {
    const atWork = stepMeaningOf(wordOf(step.name)).atWork;
    if (atWork === 'check' && (!run.steps[step.name]?.check || stepChecksDue(run, step, phaseOf).file.length > 0))
      due.check.push(step.name);
    if (atWork !== 'unfiled') continue;
    const fate = fateOf(step, steps, run, closeoutOf, wordOf);
    if (fate === 'unreachable') due.unreachable.push(step.name);
    else if (fate !== 'ready' || step.route?.kind === 'table' || isJoin(step)) continue;
    else if (step.kind === 'workflow' || step.kind === 'card') due.send.push(step.name);
    else if (omissionsWritten(step, run, status)) due.ready.push(step.name);
    else due.omit.push(step.name);
  }
  return due;
}

/** Whether a run's words say it succeeded: every node satisfied, sent, skipped or omitted, and at least one that ran. */
const succeeded = (all: readonly StepStatus[]) =>
  all.every((s) => ['satisfies', 'passes', 'without'].includes(stepMeaningOf(s).follows)) && (all.length === 0 || all.some(satisfiesAfter));

/** Every step the pass would file something of, by name (`steps`), and those among them whose check it would (`checks`). */
const dueNamed = (a: Assessment) => ({
  steps: [...new Set([...a.ready, ...a.omit, ...a.send, ...a.check, ...a.retry.map((r) => r.step), ...a.round.map((r) => r.step)])],
  checks: [...new Set([...a.check, ...a.retry.filter((r) => r.mode === 'recheck').map((r) => r.step)])],
});

/** Nothing due: what a hold leaves of a pass's filings. */
const nothingDue = () => ({ ready: [], omit: [], send: [], check: [], retry: [], round: [] });

/** The assessment as the store's pause leaves it (`Run.pause`): nothing due, and what was due named in `waitingOnPause`. Pure. */
function underPause(run: Run, a: Assessment) {
  if (!run.pause) return a;
  const waitingOnPause = dueNamed(a);
  return { ...a, ...nothingDue(), ...(waitingOnPause.steps.length ? { waitingOnPause } : {}) };
}

/** A begun run's assessment as the needs it waits on leave it: nothing due, and what was due named in `dueOnNeeds`. Pure. */
function underNeeds(waitingOnNeeds: NeedWaited[], a: Assessment) {
  const dueOnNeeds = a.waitingOnPause ?? dueNamed(a);
  if (!waitingOnNeeds.length || !dueOnNeeds.steps.length) return a;
  return { ...a, ...nothingDue(), waitingOnNeeds, dueOnNeeds };
}

/**
 * The steps the run goes on without, and what they free: a looping step over budget only for the round it asked for holds the steps of
 * its loop with it, and once it is omitted that round is never filed, so each of them that did its work reads its own ending. Which are
 * omitted is judged with those endings read, since a done step of the loop may be what the next step runs on; a loop whose step is not
 * omitted then keeps its words, and the rest is judged again without it. Pure.
 */
function roundsGivenUp(
  steps: readonly StepSpec[],
  run: Run,
  status: ReadonlyMap<string, StepStatus>,
  stood: ReadonlyMap<string, StoodWord>,
) {
  const overDone = (name: string) => {
    const { own } = stood.get(name) ?? {};
    return own !== undefined && satisfiesAfter(own) && stepMeaningOf(status.get(name) ?? 'pending').budget === 'over' ? own : undefined;
  };
  const freedBy = (loops: readonly string[]) => {
    const words = [
      ...roundSpans(
        steps,
        loops.map((step) => ({ step })),
      ),
    ].flatMap((name) => {
      const own = loops.includes(name) ? undefined : overDone(name);
      return own === undefined ? [] : [[name, own] as const];
    });
    return { words, omitted: omittedSteps(steps, run, new Map([...status, ...words])) };
  };
  let loops = steps.filter((s) => s.loop !== undefined && overDone(s.name) !== undefined).map((s) => s.name);
  let freed = freedBy(loops);
  while (loops.some((name) => !freed.omitted.includes(name))) {
    loops = loops.filter((name) => freed.omitted.includes(name));
    freed = freedBy(loops);
  }
  return freed;
}

/** Lay `omitted` over the word of each step the run goes on without (`omittedSteps`), the word it would read otherwise beside it. */
function omissionsLaid(steps: readonly StepSpec[], run: Run, status: Map<string, StepStatus>, stepWords: Map<string, StoodWord>) {
  const { words, omitted } = roundsGivenUp(steps, run, status, stepWords);
  for (const [name, word] of words) {
    stepWords.set(name, { status: word, own: word });
    status.set(name, word);
  }
  for (const name of omitted) {
    const { own, status: from } = stepWords.get(name) ?? { own: 'pending', status: 'pending' };
    stepWords.set(name, { status: 'omitted', own, omittedFrom: from });
    status.set(name, 'omitted');
  }
}

/** Read each step of a round due (`roundSpans`) that is `over budget` as its own ending under it, in `status`: never one not stood. */
function unspent(status: Map<string, StepStatus>, stood: ReadonlyMap<string, { own: StepStatus }>, names: Iterable<string>) {
  for (const name of names) {
    const st = stood.get(name);
    const held = status.get(name);
    if (st && held !== undefined && stepMeaningOf(held).budget === 'over') status.set(name, st.own);
  }
}

/** A step's status and its own ending under it (`standing`), for `stoppedOnWord`: none for a step the assessment did not stand. */
const wordsOf = (status: StepStatus | undefined, stood: { own: StepStatus } | undefined) =>
  status !== undefined && stood !== undefined ? [{ status, own: stood.own }] : [];

/**
 * The status of a run that stopped short of succeeding: `failed` where a step broke, else what it waits on a person for. Pure. Off each
 * step's status as the run reads it, and its own ending under that (`standing`), as `decision` reads it: a step whose task failed and that
 * is over its budget reads `over budget`, and it still broke. A step about to be tried again reads `running`, and stops nothing.
 */
function stoppedOnWord(each: ReadonlyArray<{ status: StepStatus; own: StepStatus }>) {
  const stops = each.filter((s) => stopsFollowers(s.status));
  if (stops.some((s) => [s.status, s.own].some(breaksRun))) return 'failed';
  return stops.length && stops.every((s) => stepMeaningOf(s.status).atGate) ? 'awaiting approval' : 'waiting';
}

/**
 * What the run refused of the last try's closeout (`closeoutRefusals`), as its next try is told it; nothing for none.
 * @param step The step the try is of, or undefined where the run's steps do not hold it.
 * @param said The last try's closeout, or undefined where it gave none.
 * @param steps The steps the run is judged by.
 * @param asks Why the store refused each wait it asked and each card it listed (`refusedAsksOf`), none where absent.
 */
export const refusedTold = (
  step: StepSpec | undefined,
  said: Closeout | undefined,
  steps: readonly StepSpec[],
  asks: readonly string[] = [],
) => {
  const refused = said ? [...closeoutRefusals(step, said, steps), ...asks] : [];
  return refused.length ? { refused } : {};
};

/**
 * What a filing says of how its session runs — the harness's arguments, a session to continue, a hold and a closing statement's schema —
 * for a step on a local harness, and nothing for one on a remote A2A agent (`harness: a2a:<name>`), which runs as its operator configured
 * it. The runtime refuses a `config` with any key in it, one whose value is undefined included (`remoteRefuses`), so the fields are left
 * out, not emptied; and a try of a remote step is a new Task, never a turn of the last one.
 * @param step The step filed.
 * @param fields Makes the fields, asked only for a step on a local harness.
 */
export const localFields = <T extends object>(step: StepSpec, fields: () => T) => (isRemoteHarness(step.harness) ? {} : fields());
