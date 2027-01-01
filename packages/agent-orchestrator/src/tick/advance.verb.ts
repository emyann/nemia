/**
 * One pass over one run (`advanceRun`, `advancePass`): read the world, adopt, stop a cancelled run's tasks, hand off, lift
 * a hold, close the tasks held open, admit, and word the feed; then file through `file.verb.ts`, which holds the filings and the continue
 * that answers a task held open; then keep the tips and write the run's record, which this file alone writes. It reads and adopts through
 * `readAndAdopt` (run-adopt.verb.ts), as `nemia cancel`, `nemia delete runs` and `nemia prune` do. Beside it, the steps
 * owed a hand-off
 * (`handOffOwed`), which `prune` reads. A verb, reaching the runtime through the client (`runtime-client.ts`).
 */
import { RunId } from '../record/record.model.ts';
import type { Refusal } from '../refusal/refusal.ts';
import fs from 'node:fs';
import { Clock, Effect } from 'effect';
import { asked, EngineService, denialText, over, type Engine, type TaskView } from '../runtime-client.ts';
import { wordFeed } from '../feed/word-feed.verb.ts';
import type { StepSpec } from '../workflow.ts';
import { folderPlace } from '../record/places.store.ts';
import { tipBranches, tipsSeen } from '../branches/index.ts';
import { inFlight, runAdmitted, slotNeed, slotWord, takesNoSlot, type RunSlot } from '../cap/cap.ts';
import { holdsOpen } from '../gate/gate.ts';
import { filedWithout, omittedBefore } from '../omitted/omitted.ts';
import { isRepositoryRun, unhandedOf, type Hold, type Run, type TaskPhase } from '../record/record.ts';
import { waitsRead } from '../inbox/waited.verb.ts';
import { gatesAsking } from '../step-asks/served.verb.ts';
import { readAsks } from '../step-asks/asks-read.verb.ts';
import { stepStatus } from '../status/status.ts';
import { cardKey, hasStarted, heldFor, holdLifts, runReady, waitsOf, type ParentRun, type Wait } from '../wait/wait.ts';
import { behindNow, followPass, passRevisions, pinPass, pinsWritten, type PinnedPass } from '../revisions/pin.verb.ts';
import { handOffDue, installsWaited, ownInstallTasks } from '../workspace/index.ts';
import { filesDue } from '../artifacts/artifacts.ts';
import { inParts } from '../brief/index.ts';
import { assess, setupSteps, type Assessment } from './assess.ts';
import { dutyLateMs } from '../duty/duty.verb.ts';
import { setupWake } from '../setup/index.ts';
import { installsAwaited, setUp, type Filed } from '../setup/setup.verb.ts';
import { secretsReady } from './secrets-ready.verb.ts';
import { serversReady } from './servers-ready.verb.ts';
import type { FeedWords } from '../feed/index.ts';
import { pauseAsksVoid } from '../retry/index.ts';
import { collectArtifacts, filesLacked, handCloseout } from '../artifacts/artifacts.store.ts';
import { filesPaired } from '../file-before/file-before.store.ts';
import { workFolderOf } from '../resource/files.store.ts';
import { filesNamed, nameUnder } from '../step-files/step-files.ts';
import { artifactsDir } from '../store-files/paths.store.ts';
import { headsFor, headsNow, standingSnapshot, type PassStanding } from '../standing/standing.verb.ts';
import { restBlockers, type RestFacts } from '../rest/index.ts';
import { conditionDueAt } from '../condition/condition.ts';
import { stepChecks } from '../step/step.ts';
import { everyTryOf, passParents, type Parents } from '../views/views.verb.ts';
import { openJoins } from '../joined/index.ts';
import { readJoins } from '../joined/joined.verb.ts';
import { doneWith, waitsForWord } from '../views/views-words.ts';
import { gateBranches } from '../gate-files/gate-files.ts';
import { readGateFiles } from '../gate-files/gate-files.verb.ts';
import { workLanded } from '../gate-files/answers.verb.ts';
import { lateNoes } from '../gate-files/gate-no.ts';
import { withinEffect } from '../meter/tally.store.ts';
import { PlaceService, type Place } from '../place/place.store.ts';
import { onceFacts, roundsGranted, settledOnce, timelineFacts, type StepFact } from '../meter/index.ts';
import type { PassRead } from '../cap/cap.verb.ts';
import { thawed } from '../runs/kept-runs.store.ts';
import { fileChecks, fileReady, fileRounds, fileTries, type Closer, type Filing, type Heads } from './file.verb.ts';
import { withStandings, type RunRead } from './told.verb.ts';
import { readAndAdopt } from './run-adopt.verb.ts';
import { closeHeld, stopAsked } from './held.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { dropHold, holdOf, holdWait } from '../wait-point/wait-point.ts';
import { WaitPoint } from '../wait-point/wait-point.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { runOver } from '../run-ending/run-ending.ts';
import { rowsDue } from '../stats/try-rows.verb.ts';
import { tellRun } from '../run-events/run-events.verb.ts';
import { tellingsOf, tellRules } from '../rules-told/rules-told.verb.ts';

/**
 * One pass's work: the steps it filed, the steps whose checks it filed, the steps it tried again, and where the run stands — and `notes`,
 * each line starting with its step: what cutting a worktree had to say (a path `.worktreeinclude` lists that the main checkout does not
 * have, a line it refused, an `npm ci` that ran or failed), each try and each round filed and on whose word, a blocked session the engine
 * was asked to stop for a try, and an ask file that cannot be read. `looped` names the looping steps whose loop this pass took round again.
 * `facts` are what the metrics record of the run's steps (`StepFact`): each of its tasks the pass reads settled and not counted before
 * (`settledOf`) with the waits they ended, each round granted, each gate wait not timed and each denied call not counted before
 * (`markedOnce`), and each number of the run's timeline once it is over (`timedOnce`); absent where there is none.
 * `waiting` names the runs whose success this run's roots wait on (`waitsOf`). `inFlight` says the run counts against the cap on runs in
 * flight once this pass is done: in flight when the pass read it (`slotNeed`), or filed something — never for a run outside the cap
 * (`takesNoSlot`), whose filings are its own watching, not a run's work. `held` is the slot the cap held its roots at, on a pass that held
 * them.
 */
export type Advanced = {
  run: Run;
  filed: string[];
  checked: string[];
  tried: string[];
  looped: string[];
  status: Assessment['status'];
  unreachable: string[];
  notes: string[];
  waiting: Wait[];
  inFlight: boolean;
  held?: RunSlot;
  facts?: StepFact[];
  /** What holds the run out of rest (`restBlockers`), absent at rest: what a measure of a warm pass counts the runs judged in full by. */
  blockers?: string[];
  /**
   * The first moment only the clock changes the run's judgement: the earliest instant a condition a step's checks wait on turns overdue
   * (`conditionDueAt`), or a session left untold its factory's new rules can be told, in milliseconds since the
   * epoch. Absent where none stands: a write wakes the run, or the backstop.
   */
  wakeAt?: number;
  /** What the pass judged of the run and of each step, in the words the feed keeps (`feedWords`): what `tick` writes where they changed. */
  feed: FeedWords;
};

/**
 * One pass over one run: tick the engine, then file whatever became ready.
 *
 * Level-triggered, like everything under it: it reads the current state of each task and decides,
 * so it is safe to run repeatedly, safe to interrupt, and correct after a restart with no memory
 * of what it did last time.
 *
 * `slot` is the cap on runs in flight as `tick` judges this run (`runAdmitted`): a run with nothing filed files its roots only while a slot
 * is free, and the first pass that holds it writes when (`slotHeldAt`). Left out, nothing holds it.
 */
export const advanceRun = Effect.fn('advance')(function* (run: Run, slot?: RunSlot) {
  const e = yield* EngineService;
  return (yield* advancePass(e, run, slot)).advanced;
});

/** What a pass reads of other runs for this one: the runs its asks name (`readAsks`), and the parts its joins wait for (`readJoins`). */
const readOthers = Effect.fnUntraced(function* (e: Engine, run: Run, reads: RunRead, parents: Parents) {
  const asksJudged = yield* readAsks(run, reads, parents).pipe(over(e));
  return { asksJudged, joins: yield* readJoins(e, run, reads.steps, parents) };
});

/** What a pass is due to file, before its setup and its servers are read: its tries, its rounds, its checks and its ready steps. */
const dueOf = (
  due: { readonly retry: Filed['tries']; readonly round: Filed['rounds']; readonly ready: Filed['ready'] },
  checks: Filed['checks'],
) => ({
  tries: due.retry,
  rounds: due.round,
  checks,
  ready: due.ready,
});

/**
 * `advanceRun`, over the engine `e`, and whether the run is at rest once the pass is done (`atRest`): `blockers` names each clause that
 * holds it out (`restBlockers`), and a run with none carries `rest`, the branches whose tips the next pass would read (`tipBranches`),
 * which is all of git a pass asks of a run at rest.
 *
 * The pass reads a person's asks afresh, adopts what a pass before it filed and never wrote down, and then, in this order:
 * - stops a cancelled run's tasks, on every pass and not only in `nemia cancel`, which stops what it saw in flight: a step filed after it
 *   looked, and one a pass filed and died before writing down (`unrecordedSteps`), are stopped too. A task the engine already holds a
 *   stop request for is not asked again.
 * - hands off every finished step, failed and stopped too (`handOffOwed`): commits what it left uncommitted and collects what it named
 *   from its workspace root (`collectArtifacts`), before its check is filed and before a later step merges it or works in its workspace.
 *   A merge carries commits, not working trees, so the run commits what a step leaves, as every step is told (`closeoutContract`).
 *   Nothing is handed off for a run `nemia delete runs` forgot after this pass read it, nor for one stored as working in the
 *   repository's checkout, whose edits are a person's. A hand-off is marked once for the try, unless git refused the commit, which the
 *   next pass tries again; a mark made is always written, or the next pass would commit a person's edits as the step's.
 * - lifts a person's hold on the pass that reads every run and card it names succeeded or released (`holdLifts`), and goes on on that
 *   pass. A lift sticks, as a start after `--after` does; only the hold this pass read is lifted, so one put again since stays; and one
 *   that names no run is never lifted here (`holdMessage`).
 * - closes each step's task held open that waits for a word nobody is to give (`holdsOpen`): an ungated step that signed off, a gate a
 *   person approved, a run called off. What waits on it is filed on this same pass, since the run reads it settled once it signed
 *   (`phaseOfView`); a close the engine refuses is a note, and asked again by the next pass.
 * - files a run's roots only while it has nothing filed, once every run it waits on (`--after`) has succeeded or been released
 * (`runReady`), and while the
 *   cap on runs in flight leaves it a slot (`runAdmitted`); a run that has started never reads its parents again.
 * - words the feed (`feedWords`) off what it read before it filed anything, and reads nothing again for it: a step it files reaches the
 *   feed on the next pass, as the engine's `pending`.
 * - tells the run's lifecycle events not told yet (`tellRun`), before it files anything over what it read, so none is lost to a filing or a
 *   kill.
 * - tells each session at work the change of its factory's rules it is owed (`tellRules`), a few a pass, before the run takes new files,
 *   which move what the frozen steps say the session was given.
 * - files the tries due, then the rounds, then the checks, then the ready steps, each under the id the run derives and looked up first,
 *   since filing an id the engine already holds would journal it twice. Before each filing it reads the store again (`mayFile`): a run
 *   called off, forgotten, pruned or held while the pass was at work — a worktree cut can take minutes — is filed nothing more on this
 * pass, and a worktree cut for it stays for `nemia delete runs` to find. A step's files directory is made before its brief
 * names it, and again for
 *   its check, for a step filed without one.
 * - writes when, on the first pass the cap holds the run (`slotHeldAt`), what its wait for a slot is counted from, and says so once.
 * - marks each approval at a gate whose wait it hands the metrics as timed (`gatesTimed`), on the pass that first reads it, and each
 *   session's attempts whose denied calls it hands them as counted (`deniedCounted`), both by `markedOnce`. A gate approved on a try
 *   that answered an earlier try's session is timed only while `runTimed` is `false`: each mark is read off the run as the pass read it,
 *   and the pass goes on with them as a new run value, so none is read after another is made.
 * - reads the files each step that just signed off named in its closeout, once a task, and keeps that it read them and those the run
 *   does not have (`readFiles`), so the step reads `unsigned` before any check of it is filed.
 * - judges by the store the waits each step that just signed off asks and the cards it lists, once a task, and keeps that it did and why
 *   each refused one is (`readAsks`), so the step reads `unsigned` before any check of it is filed.
 * - reads where the parts each open join waits for stand, and keeps what it saw where it differs (`readJoins`): a join whose parts are
 *   all over keeps what they concluded, then is marked passed, and what waits on it is filed on this same pass.
 * - reads the files the run's branch changed for each gate that asks a yes for them, once a task and again when the branch's tip moves,
 *   and keeps which are still owed one and which are only shown (`readGateFiles`): a gate that is owed none holds nothing, and what waits
 *   on it is filed on this same pass.
 * - marks each task whose settle it hands the metrics as counted (`settlesCounted`, `settledOnce`), on the pass that first reads it
 *   settled.
 * - hands the metrics the run's timeline on the first pass that reads it over with nothing in flight, and marks it (`runTimed`,
 *   `timedOnce`).
 * - writes the stats' rows of the run where they lack a fact or hold another clock (`rowsDue`): an act that keeps the run out of rest for
 *   this pass, and no news of it to the feed (`FeedWords.counted`).
 * - keeps the tip of each result branch as git has it (`tipsSeen`), written only when a tip moved, so git can still be asked whether a
 *   branch a person deleted after its merge is on the base (`BranchReader.merged`).
 * - writes the record only where the pass changed it and only while it is there, and sets the asks it holds aside under `done/` in the
 *   same transaction (the Run door's `runs.settle`), never apart: a pass that died before settling leaves both for the next. An ask `nemia
 *   pause --now` wrote that is void on this pass (`pauseAsksVoid`) is set aside with them, paused or not, and so is a no at a gate of files
 *   that the run went on past before this pass, kept on its step with why (`readInTime`).
 *
 * A try goes on in the workspace and on the branch the step had, under its next try's id; A try of a step whose task has not settled —
 * its session blocked by its
 * harness, or asked for while it was and working again since — stops the session and files nothing; a later pass, once the task has
 * settled, files the try. A recheck files no session, only its check, under the new try's id. A continue of a step whose task is held
 * open and waits for their word is that task's next turn, in the session that signed, under the same id (`answerHeld`); any other try, and
 * every round, of a task that waits closes it first and is filed as a task of its own. A continue with no session left starts a new
 * one, and its brief says so. A new session of a loop's target within a round is handed the round's findings off the looping step's try
 * that asked (`askingTry`). A round continues the target's session under its next try's id, and every other step of the loop moves behind,
 * unfiled, for a later pass to file (`roundFiled`).
 *
 * A check is filed on the `check` harness, so it outlives the pass, has a deadline, and is stopped by a cancel; its command is the one
 * the run froze, never the workspace's it judges. It is filed once, with no attempt again: a suite run until it passes would let a
 * flaky suite decide what lands. Nothing is ready on a check in the pass that files it.
 *
 * A run that waited on runs cuts its roots, and every worktree and diff after, from its base branch as it stands on the pass that files
 * them, with their work on it, and hands each root what they concluded (`parentCloseouts`); read on that pass, and never again.
 *
 * Its span is annotated with the run, `run`, and so is every log said within it, the runtime's included; a filing of a step adds the
 * step, `step`, to the runtime's spans and logs under it (`forStep`).
 *
 * @param pass What the pass reads once for every run (`PassRead`): its own listing of the store, which `run` is one of, the runs the cap
 * holds, and the runs others wait on, which
 *   lifting a hold (`liftHold`) and admitting the run (`admit`) read through. Left out, the runs this run waits on are read for this call
 *   alone.
 */
export const advancePass = Effect.fn('advancePass')(
  function* (e: Engine, given: Run, slot?: RunSlot, pass?: PassRead) {
    const run = thawed(given);
    yield* Effect.annotateCurrentSpan({ run: run.id });
    const revisions = pass?.revisions ?? (yield* passRevisions());
    const home = yield* StoreRoot;
    const took = yield* pinPass(run, revisions);
    const unrecorded = Boolean(run.cancelledAt);
    const { reads, askNotes, adopted, late } = yield* readInTime(e, run, unrecorded);
    const { steps, phaseOf, spendOf, asks, roundAsks } = reads;
    const stopped = run.cancelledAt ? yield* stopCancelled(e, run, reads) : false;
    const place = yield* PlaceService;
    const handed = yield* withinEffect('act', handOffAll(run, reads, place));
    const lacking = readFiles(home, run, reads);
    const parents = pass?.parents ?? passParents();
    const { asksJudged, joins } = yield* readOthers(e, run, reads, parents);
    const heads = headsOf(run, handed.marked ? undefined : pass?.standing, place);
    const lift = yield* liftHold(e, run, parents);
    const { assessed, gateFiles } = yield* gatesRead(run, reads, yield* standingOf(pass), heads);
    const { ran, settled, marked, timed } = yield* marksOf(e, run, reads, assessed.status);
    const rows = yield* rowsDue(e, ran, { views: reads.views, steps, over: runOver(assessed.status), gatesTimedNow: marked.length > 0 });
    const closer = closerOf(e, reads.views);
    const closeNotes = yield* closeHeldOpen(ran, reads, closer);
    const admission = yield* admit(e, ran, slot, reads, assessed, parents);
    const wordOf = (name: string) => assessed.stepWords.get(name)?.status;
    const asking = yield* gatesAsking(ran, { steps, closeoutOf: reads.signedOff, wordOf }, parents).pipe(over(e));
    const feed = wordFeed(
      ran,
      reads,
      assessed,
      { ...admission, asking },
      yield* Clock.currentTimeMillis,
      lift.lifted,
      yield* behindNow(ran, assessed.status === 'succeeded', revisions),
    );
    yield* tellRun(ran, reads, assessed, feed);
    const next = yield* followedDue(e, ran, reads, { took, assessed, admission, revisions, tellings: pass?.tellings });

    const notes: string[] = [...took.notes, ...askNotes, ...handed.collected, ...lacking.notes, ...asksJudged.notes, ...joins.notes];
    notes.push(...gateFiles.notes, ...lift.notes, ...closeNotes, ...next.notes);
    const f: Filing = {
      e: { ...e, file: (spec) => e.file(inParts(spec)) },
      run: ran,
      reads,
      closer,
      mayFile: mayFileOf(ran),
      maySend: maySendOf(ran),
      notes,
      trees: new Map(),
      heads,
      home,
    };
    const before = [ran.setup, ran.installs];
    const set = yield* secretsReady(f, yield* serversReady(f, yield* setUp(f, dueOf(next, assessed.check))));
    const { tried, rechecked } = yield* fileTries(f, set.tries);
    const looped = yield* fileRounds(f, set.rounds);
    const checked = yield* fileChecks(f, [...set.checks, ...rechecked]);
    const filed = yield* fileReady(f, { ready: set.ready, send: assessed.send }, admission.starting);
    const heldFirst = yield* holdFirst(f, admission.held, assessed.ready);
    const { tipped, tips } = keepTips(ran, steps, assessed.status, heads);
    const wrote =
      noteOmissions(ran, steps, assessed) ||
      [filed, checked, tried, looped, adopted].some((names) => names.length > 0) ||
      [tips, heldFirst, handed.wrote, lacking.read, asksJudged.read, joins.wrote, gateFiles.wrote, marked.length, timed].some(Boolean) ||
      Boolean(settled.marks.settlesCounted || next.told || late.length) ||
      [ran.setup, ran.installs].some((now, i) => now !== before[i]);
    yield* pinsWritten(ran, next.pinned, wrote, {
      asks,
      rounds: roundAsks,
      voided: [...pauseAsksVoid(steps, ran, asks, phaseOf, spendOf), ...late],
      ...(rows ? { rows } : {}),
    });

    const facts = [...settled.facts, ...roundsGranted(ran, steps, looped), ...marked, ...(timed ?? [])];
    const done = { filed, checked, tried, looped, notes, feed, facts };
    return answerOf(ran, reads, assessed, admission, done, {
      acts: { moved: wrote || stopped || closer.closed.size > 0, counted: rows !== undefined },
      tipped: [...new Set([...tipped, ...(isRepositoryRun(ran) ? gateBranches(steps, ran) : [])])],
      openWait: [...asking.values()].some((gate) => gate.waits > 0),
      wakes: yield* wakesOf(f, assessed, set.awaited, next.tellAt),
    });
  },
  (advanced, _e: Engine, run: Run, _slot?: RunSlot, _pass?: PassRead) => advanced.pipe(Effect.annotateLogs({ run: run.id })),
);

/**
 * The pass's read of the run (`readAndAdopt`) without the noes of gates of files that come too late (`lateNoes`), which nothing of this
 * pass files: each is kept on its gated step with why it was refused, and set aside with the record (`late`).
 */
const readInTime = Effect.fnUntraced(function* (e: Engine, run: Run, unrecorded: boolean) {
  const { read, askNotes, adopted } = yield* readAndAdopt(e, run, { earlierTries: 'budgeted', unrecorded });
  const noes = read.asks.some((ask) => ask.files) || read.roundAsks.some((ask) => ask.merge?.files);
  const { notes, late } = lateNoes(run, read, noes && (yield* workLanded(run, read.steps)));
  const inTime = <A extends (typeof late)[number]>(asks: readonly A[]) => asks.filter((ask) => !late.includes(ask));
  const reads = late.length ? { ...read, asks: inTime(read.asks), roundAsks: inTime(read.roundAsks) } : read;
  return { reads, askNotes: [...askNotes, ...notes], adopted, late };
});

/** What `followedDue` judges by: the head of the pass's pins, its assessment and admission, and what it shares with every other run. */
type FollowGiven = {
  readonly took: PinnedPass;
  readonly assessed: Assessment;
  readonly admission: Admission;
  readonly revisions: PassRead['revisions'];
  readonly tellings: PassRead['tellings'] | undefined;
};

/**
 * The steps, tries and rounds the pass files, once its sessions at work are told their factory's new rules (`tellRules`) and then a
 * following factory's run has taken the files (`followPass`), which moves what the frozen steps say a session was given: what is due, or,
 * where the pass re-pinned, nothing, so the next pass files them on the new pins; what the pass owes the store of its pins, `took` (the
 * head of the pass's, `pinPass`) and the follow's together (`pinned`); and whether a session was told, and when one left untold can be.
 */
const followedDue = Effect.fnUntraced(function* (e: Engine, run: Run, reads: RunRead, given: FollowGiven) {
  const { took, assessed, admission, revisions } = given;
  const telling = yield* tellRules(e, run, reads, revisions, given.tellings ?? tellingsOf());
  const due = [...admission.ready, ...assessed.retry.map((r) => r.step), ...assessed.round.map((r) => r.target)];
  const followed = yield* followPass(run, due, revisions);
  const said = { notes: [...telling.notes, ...followed.notes], told: telling.wrote, tellAt: telling.wakeAt };
  if (!followed.wrote) return { ...said, pinned: took, ready: admission.ready, retry: assessed.retry, round: assessed.round };
  return { ...said, pinned: { ...took, wrote: true }, ready: [], retry: [], round: [] };
});

/** The instants only the clock changes the pass's judgement at: its setup's (`setupWake`), and that of a session left untold (`tellAt`). */
const wakesOf = Effect.fnUntraced(function* (f: Filing, assessed: Assessment, awaited: boolean, tellAt: number | null) {
  const now = yield* Clock.currentTimeMillis;
  return [setupWake(f.run, setupSteps(assessed), now, yield* dutyLateMs, installsAwaited(f) || awaited), tellAt];
});

/**
 * What the pass hands the metrics of the run's settled tasks (`settledOnce`), off what it read of them, before it files anything over
 * them: a try filed moves the step's task among its earlier tries. Each task it reads settled that the run's mark does not hold is added
 * to the mark (`settlesCounted`) for the record this pass writes, as `markedOnce`'s are. A record with no mark counts none, and gets
 * no mark.
 */
function settledOf(run: Run, r: RunRead) {
  const statusOf = (step: StepSpec) => stepStatus(step, run, r.phaseOf, r.signedOff, r.asked, r.steps, r.spendOf, r.verdictOf);
  return settledOnce(run, r.steps, { views: r.views, spendOf: r.spendOf, signedOff: r.signedOff, statusOf });
}

/**
 * What the pass hands the metrics once of the run (`onceFacts`), off this pass's views: the gate waits of its approvals not timed yet and
 * the calls its sessions were denied not counted yet, each marked on the run (`gatesTimed`, `deniedCounted`) for the record this pass
 * writes. The metrics record them once the pass is done, after that write (`tickRun`): a process that dies between the two loses them,
 * and never records one twice, a restart between passes included.
 */
function markedOnce(run: Run, r: RunRead) {
  return onceFacts(run, r.steps, r.views, denialText);
}

/**
 * The run's timeline for the metrics (`timelineFacts`), once: on the first pass that reads a run started with the mark (`runTimed`) over,
 * succeeded or called off, with no task of it in flight, off the engine's views of every try (`everyTryOf`), read on that pass alone. The
 * run is marked for the record this pass writes, and the metrics record the facts once the pass is done, as `markedOnce`'s. Undefined on
 * any other pass, which reads nothing: a run still going or stopped short, a record with no mark, one already timed, and a run nothing
 * was ever filed of, which has no timeline and is left as it is.
 */
const timedOnce = Effect.fnUntraced(function* (e: Engine, run: Run, r: RunRead, status: Assessment['status']) {
  if (run.runTimed !== false || !hasStarted(run) || !runOver(status)) return undefined;
  const facts = timelineFacts(run, r.steps, yield* everyTryOf(e, run, r.views), status);
  return facts ?? undefined;
});

/**
 * The pass's assessment of a run, the truth every other reader of it agrees with (`test/one-read.test.ts` reads it by this name): its one
 * read (`reads`), where its branches stand (`withStandings`), and where its branches are now (`heads`, the pass's: what a person's
 * recheck of a blocked step is judged on), judged
 * by `assess`. Read after a hold the pass lifts, which `assess` reads off the run.
 *
 * @param reads The pass's one read of the run.
 * @param standing Where the run's branches stand, as the pass read them.
 * @param heads Where the branches are now, read once on demand; left out, a branch has no tip.
 */
export const passAssessment = (reads: RunRead, standing: PassStanding, heads?: Heads) => {
  const tipOf = heads ? { tipOf: (branch: string) => heads()?.[branch] } : {};
  const read = withStandings({ ...reads, ...tipOf }, standing);
  return { read, assessed: assess(read) };
};

/**
 * The pass's assessment once the gates that ask about files are read (`readGateFiles`), assessed again where that changed the run; and
 * what the read said. A run that is over is asked nothing.
 */
const gatesRead = Effect.fnUntraced(function* (run: Run, reads: RunRead, standing: PassStanding, heads: Heads) {
  const { assessed } = passAssessment(reads, standing, heads);
  if (runOver(assessed.status)) return { assessed, gateFiles: { notes: [], wrote: false } };
  const gateFiles = yield* readGateFiles(run, reads, heads);
  return { assessed: gateFiles.wrote ? passAssessment(reads, standing, heads).assessed : assessed, gateFiles };
});

/**
 * The standing of the store's branches the pass reads (`PassRead`'s), or, for a one-off verb that hands none, what the last
 * pass wrote of it (`standingSnapshot`).
 */
const standingOf = (pass: PassRead | undefined) => (pass ? Effect.succeed(pass.standing) : standingSnapshot());

/**
 * The run as the pass marks it (`ran`): the record it read with every mark of the metrics laid over it — the settled tasks counted
 * (`settledOf`), the gate waits timed and the denials counted (`markedOnce`), the timeline taken (`timedOnce`) — a new value, each mark
 * read off the run as the pass read it, so none depends on the order they are made in and the record read is left as it was. Beside it
 * what each mark hands the metrics.
 */
const marksOf = Effect.fnUntraced(function* (e: Engine, run: Run, r: RunRead, status: Assessment['status']) {
  const settled = settledOf(run, r);
  const once = markedOnce(run, r);
  const timed = yield* timedOnce(e, run, r, status);
  const ran: Run = { ...run, ...settled.marks, ...once.marks, ...(timed ? { runTimed: true } : {}) };
  return { ran, settled, marked: once.facts, timed };
});

/**
 * Whether a pass may file for this run still, read off the store before each filing: not once the run is called off, forgotten, pruned
 * or held, or the store paused, while the pass was at work. Once it has said no it says no for the rest of the pass, whatever the store
 * reads after.
 * @param run The run the pass files for.
 * @param past The hold an approval put that the pass read, looked past: any other hold still stops it. None where absent.
 */
export const mayFileOf = (run: Run, past?: Pick<Hold, 'at' | 'gate'>) => {
  let calledOff = false;
  return Effect.gen(function* () {
    if (calledOff) return false;
    const door = (yield* RunDoor).runs;
    const id = RunId.read(run.id);
    calledOff = !(yield* door.exists(id)) || (yield* door.calledOff(id, past));
    return !calledOff;
  }) satisfies Effect.Effect<boolean, Refusal>;
};

/**
 * Whether a pass may carry out the changes an approval accepted: as `mayFileOf`, but past exactly the hold that approval put, as the pass
 * read it (`sentUnderHold`), so a hold a person puts while the pass is at work stops it all the same.
 */
const maySendOf = (run: Run) => {
  const held = holdOf(run);
  return held?.gate ? mayFileOf(run, held) : mayFileOf(run);
};

/** Stop each install a cancelled run filed itself and still waits on; one another run filed is that run's. Whether any was asked. */
const stopInstalls = Effect.fnUntraced(function* (e: Engine, run: Run) {
  const own = new Set(ownInstallTasks(run));
  let stopped = false;
  for (const { task } of installsWaited(run).filter((install) => own.has(install.task))) {
    const { state } = yield* asked('view', e.view(task));
    if (!state.brief || state.settled || state.stopRequested) continue;
    yield* stopAsked(e, task);
    stopped = true;
  }
  return stopped;
});

/**
 * Stop a cancelled run's tasks in flight, those a pass filed and never wrote down included (`readAndAdopt` put them on the record): none
 * the engine was already asked to stop. A
 * stop the engine refuses (`stopAsked`) is one of a task that settled or was asked to stop since this pass read it: nothing left to do.
 */
const stopCancelled = Effect.fnUntraced(function* (e: Engine, run: Run, r: RunRead) {
  let stopped = yield* stopInstalls(e, run);
  for (const { taskId } of inFlight(run, r.phaseOf)) {
    if (r.views.get(taskId)?.state.stopRequested) continue;
    yield* stopAsked(e, taskId);
    stopped = true;
  }
  return stopped;
});

/**
 * Hand off every step owed it (`handOffOwed`) while the run is there, collect what each named, and write its closeout beside them
 * (`handCloseout`): answers with the notes collecting said,
 * and with why a hand-off was not made, whether a hand-off was marked on the record, and whether the record was written, a refusal
 * kept there included (`refusalKept`). A repository run's step is handed off by its `handoff`, asked of `place`, and marked only on its
 * answer: one refused or not heard is asked again on the next pass, and one refused holds what comes after the step until it is made.
 */
const handOffAll = Effect.fnUntraced(function* (run: Run, r: RunRead, place: Place) {
  const home = yield* StoreRoot;
  const door = yield* RunDoor;
  let marked = false;
  let refused = false;
  const collected: string[] = [];
  for (const name of handOffOwed(r.steps, run, r.phaseOf)) {
    if (!(yield* door.runs.exists(RunId.read(run.id)))) continue;
    const record = run.steps[name];
    if (!record?.taskId || !record.workspace) continue;
    const handed = isRepositoryRun(run)
      ? yield* handedOffBy(place, run, record.workspace, name)
      : { unhanded: folderPlace(home).handOff(run, name) };
    const { unhanded } = handed;
    if (unhanded === undefined) {
      const { handOffRefused: _, ...rest } = record;
      run.steps[name] = { ...rest, handedOff: record.taskId };
      marked = true;
    } else if ('refused' in handed && handed.refused !== undefined) refused = refusalKept(run, name, handed.refused) || refused;
    collected.push(...(unhanded === undefined ? [] : [`${name}: ${unhanded}`]), ...collectArtifacts(home, run, name, r.signedOff(name)));
    const step = r.steps.find((s) => s.name === name);
    const said = r.signedOff(name);
    if (!step || !said) continue;
    const dir = artifactsDir(home, run, name);
    const files = filesNamed(dir, said, workFolderOf(run, name));
    const paths = files.flatMap((file) => nameUnder(file.path, dir) ?? []);
    const there = yield* door.products.namedNow(RunId.read(run.id), name, paths);
    const rows = new Map(there.map((file) => [file.path, file]));
    const [paired = []] = (yield* filesPaired(home, place, run, name, [files], rows)).paired;
    collected.push(...handCloseout(home, run, step, said, paired));
  }
  return { collected, marked, wrote: marked || refused };
});

/** Why the place refused to hand off the task `name` is on, kept on its record: whether it was not there already. */
function refusalKept(run: Run, name: string, message: string) {
  const record = run.steps[name];
  if (!record?.taskId || unhandedOf(record)[0] === message) return false;
  run.steps[name] = { ...record, handOffRefused: { taskId: record.taskId, message } };
  return true;
}

/**
 * Read off the disk the files each step due it named in its closeout (`filesDue`), after the pass collected them (`handOffAll`) and
 * before it judges the run, and keep on the step's record that its task was read and each file the run does not have
 * (`StepRecord.filesRead`), which unsigns the step where there is one: so no later pass reads that task's files again. Answers how
 * many steps it read, each a write the record is owed, and a note for each whose closeout is not accepted.
 */
function readFiles(home: string, run: Run, r: RunRead) {
  const due = filesDue(r.steps, run, r.phaseOf, r.signedOff);
  const notes: string[] = [];
  for (const name of due) {
    const record = run.steps[name];
    if (!record?.taskId) continue;
    const lacked = filesLacked(home, run, name, r.signedOff(name));
    const why = Object.fromEntries(lacked.map((file) => [file.path, file.why]));
    run.steps[name] = { ...record, filesRead: { taskId: record.taskId, lacked: why } };
    if (lacked.length) {
      notes.push(`${name}: its closeout named ${lacked.map((file) => file.path).join(', ')}, which the run does not have — not accepted`);
    }
  }
  return { read: due.length, notes };
}

/**
 * What `place` did with `step`'s hand-off of `workspace`, its `handoff` asked off the event loop, as a filter or a signature may take
 * minutes: `unhanded` undefined once it answered, else why not, in words, with the place's own where it refused (`refused`).
 */
const handedOffBy = Effect.fnUntraced(function* (place: Place, run: Run, workspace: string, step: string) {
  const outcome = yield* place.ask('handoff', { workspace, step, why: '', run: run.id });
  if ('answer' in outcome) return { unhanded: undefined };
  const words = (why: string) => `not handed off — ${why}; asked again on the next pass`;
  if ('refused' in outcome) return { unhanded: words(`the place refused: ${outcome.refused}`), refused: outcome.refused };
  return { unhanded: words(`the place's handoff was not heard: ${outcome.unread.said}`) };
});

/**
 * Lift a person's hold once every run it names has released its waiters, each read through `parents`, and only the hold this pass read:
 * answers with its note, and with the moment the hold it lifted was put (`lifted`), which the feed writes as this pass's own deed and not
 * a person's (`holdOnce`) — by the time it is worded the hold is off the record, and nothing but this knows who took it off.
 */
const liftHold = Effect.fnUntraced(function* (e: Engine, run: Run, parents: Parents) {
  const nothing: { notes: string[]; lifted?: string } = { notes: [] };
  const held = holdOf(run);
  if (!held || run.cancelledAt || !heldFor(held).length) return nothing;
  const parentOf = yield* waitsRead(run, parents).pipe(over(e));
  const releasedBy = (key: string) => parentOf(key).standing.kind === 'released';
  const names = { runs: held.until.map(releasedBy), cards: (held.cards ?? []).map((card) => releasedBy(cardKey(card))) };
  if (!holdLifts(names)) return nothing;
  const to = yield* (yield* WaitPoint).lift(holdWait(run), { at: held.at });
  if (to === null) return nothing;
  const { at } = held;
  const until = [...held.until, ...(held.cards ?? []).map((card) => `card ${card}`)];
  dropHold(run, to);
  return {
    notes: [
      `the hold is lifted: ${until.length > 1 ? `${until.slice(0, -1).join(', ')} and ${until.at(-1)} have` : `${until[0]} has`} succeeded or been released`,
    ],
    lifted: at,
  };
});

/** The pass's closer (`Closer`), with the tasks waiting for a word as the pass read them (`waits`) and those it closed (`closed`). */
type PassCloser = Closer & { waits: (taskId: string) => boolean; closed: Set<string> };

/** One closer for the pass: every close it makes, the sweep's and the filings', counted in one `closed`. */
function closerOf(e: Engine, views: ReadonlyMap<string, TaskView>) {
  const waits = waitsForWord(views);
  const closed = new Set<string>();
  const closeWaiting = Effect.fnUntraced(function* (name: string, taskId: string) {
    const refused = yield* closeHeld(e, taskId);
    if (!refused) closed.add(taskId);
    return refused && `${name}: ${refused}`;
  });
  const awaitsWord = (taskId: string | null | undefined) => Boolean(taskId && waits(taskId) && !closed.has(taskId));
  return { closeWaiting, awaitsWord, waits, closed } satisfies PassCloser as PassCloser;
}

/**
 * Close each step's task held open that waits for a word nobody is to give (`holdsOpen`), or whose follower was filed without it: answers
 * with the engine's refusals, worded.
 */
const closeHeldOpen = Effect.fnUntraced(function* (run: Run, r: RunRead, closer: PassCloser) {
  const notes: string[] = [];
  for (const step of r.steps) {
    const taskId = run.steps[step.name]?.taskId;
    if (!taskId || !closer.waits(taskId)) continue;
    const settled = filedWithout(run, step.name) !== undefined;
    if (!settled && holdsOpen(step, run, r.phaseOf, r.signedOff, r.asked, r.steps, r.spendOf, r.verdictOf)) continue;
    const refused = yield* closer.closeWaiting(step.name, taskId);
    if (refused) notes.push(refused);
  }
  return notes;
});

/**
 * Write what each step due is about to be filed without (`StepRecord.without`), on the pass before its filing: a pass that dies between
 * the filing and its record finds the task by its id, and the record already says which steps it runs without. Answers whether it wrote.
 */
const noteOmissions = (run: Run, steps: readonly StepSpec[], assessed: Assessment) => {
  for (const step of steps.filter((s) => assessed.omit.includes(s.name))) {
    const { without: _, ...record } = run.steps[step.name] ?? { taskId: null };
    const without = omittedBefore(step, (name) => assessed.stepWords.get(name)?.status ?? 'pending');
    run.steps[step.name] = { ...record, ...(without.length ? { without } : {}) };
  }
  return assessed.omit.length > 0;
};

/**
 * Whether the run files its roots on this pass: the runs it waits on as they stand (`parent`), whether it has started, what it needs of a
 * slot (`slotNeed`), the slot it is held at, the steps it files, and the runs whose success it waits on (`waitsOf`).
 */
type Admission = {
  parent: (id: string) => ParentRun;
  starting: boolean;
  need: ReturnType<typeof slotNeed>;
  held: RunSlot | undefined;
  ready: string[];
  waiting: Wait[];
};

/**
 * Admit the run's ready steps: while it has nothing filed, once every run it waits on, read through `parents`, has released its waiters
 * and the cap
 * leaves it a slot.
 */
const admit = Effect.fnUntraced(function* (
  e: Engine,
  run: Run,
  slot: RunSlot | undefined,
  r: RunRead,
  assessed: Assessment,
  parents: Parents,
) {
  const parent = yield* waitsRead(run, parents).pipe(over(e));
  const starting = !hasStarted(run);
  const need = slotNeed(run, r.phaseOf, assessed, (id) => parent(id).standing.kind === 'released', r.steps);
  const admitted = runAdmitted(run, slot, r.steps);
  const held = need.wants && !admitted ? slot : undefined;
  const ready = runReady(run, (id) => parent(id).standing.kind === 'released') && admitted ? assessed.ready : [];
  const admission: Admission = { parent, starting, need, held, ready, waiting: waitsOf(run, parent) };
  return admission;
});

/** Write when the cap first held the run (`slotHeldAt`), and say so once, while the pass may file still: answers whether it did. */
const holdFirst = Effect.fnUntraced(function* (f: Filing, held: RunSlot | undefined, ready: readonly string[]) {
  if (!held || f.run.slotHeldAt || !(yield* f.mayFile)) return false;
  f.run.slotHeldAt = new Date().toISOString();
  f.notes.push(`${ready.join(', ')}: ${slotWord(held)} — filed once a run in flight settles`);
  return true;
});

/**
 * Every branch of the run's repository and its commit, read once when first asked: off what the pass read (`standing`, `headsFor`),
 * undefined where it did not, or asked of its place now (`headsNow`, of `place`) where no pass read them (`advanceRun`) or the run
 * committed a hand-off since (`handOffAll`).
 */
const headsOf = (run: Run, standing: PassStanding | undefined, place: Place) => {
  let read: { heads: Readonly<Record<string, string>> | undefined } | undefined;
  return () => {
    if (!isRepositoryRun(run)) return undefined;
    read ??= { heads: standing ? headsFor(standing, run) : headsNow(run, place) };
    return read.heads;
  };
};

/**
 * Keep each result branch's tip as the pass read it (`tipsSeen`, off `heads`), on the record where one moved: the branches read, and the
 * tips kept. None kept where the pass did not read them.
 */
function keepTips(
  run: Run,
  steps: readonly StepSpec[],
  status: Assessment['status'],
  heads: () => Readonly<Record<string, string>> | undefined,
) {
  const tipped = isRepositoryRun(run) ? tipBranches(run, steps, status) : [];
  const seen = tipped.length ? heads() : undefined;
  const tips = seen && isRepositoryRun(run) ? tipsSeen(run, tipped, seen) : undefined;
  if (tips) run.tips = tips;
  return { tipped, tips };
}

/**
 * The earliest moment a condition a step of `run` waits on turns overdue (`conditionDueAt`), or null where none will.
 * @param run The run, whose step records hold what was written.
 * @param steps The run's steps, whose checks name the conditions.
 */
const conditionWakeOf = (run: Run, steps: readonly StepSpec[]) => {
  let earliest: number | null = null;
  for (const spec of steps) {
    const names = stepChecks(spec).flatMap((c) => (c.condition === undefined ? [] : [c.condition]));
    if (names.length === 0) continue;
    const due = conditionDueAt(run, spec.name, names);
    if (due !== null && (earliest === null || due < earliest)) earliest = due;
  }
  return earliest;
};

/** What a pass filed and said, as `Advanced` carries it. */
type Done = Pick<Advanced, 'filed' | 'checked' | 'tried' | 'looped' | 'notes' | 'feed' | 'facts'>;

/**
 * The pass's answer: what it did (`Advanced`), what holds the run out of rest (`restBlockers`), the one read it was judged by (`read`),
 * whether it wrote the record, its stats' rows or closed a task (`acted`), and at rest the branches it read the tips of, and its feed words
 * marked `atRest`, or `counted` where writing those rows (`acts.counted`) is all that kept it out.
 */
function answerOf(
  run: Run,
  r: RunRead,
  assessed: Assessment,
  admission: Admission,
  done: Done,
  pass: { acts: { moved: boolean; counted: boolean }; tipped: string[]; openWait: boolean; wakes: readonly (number | null)[] },
) {
  const { steps, views, phaseOf } = r;
  const { held, waiting } = admission;
  const { filed, checked, tried, looped, notes, feed } = done;
  const { status, unreachable } = assessed;
  const acted = pass.acts.moved || pass.acts.counted;
  const inFlight = !takesNoSlot(steps) && (admission.need.inFlight || [filed, checked, tried, looped].some((names) => names.length > 0));
  const facts: RestFacts = {
    run,
    status,
    due: assessed,
    notes,
    waiting,
    inFlight,
    held: Boolean(held),
    openWait: pass.openWait,
    openJoin: openJoins(run).length > 0,
    settled: [...views.values()].every((v) => doneWith(v, runOver(status))),
    acted,
    handOffDue: handOffOwed(steps, run, phaseOf),
  };
  const blockers = restBlockers(facts);
  const counted = pass.acts.counted && restBlockers({ ...facts, acted: pass.acts.moved }).length === 0;
  const wakes = [conditionWakeOf(run, steps), ...pass.wakes].filter((at) => at !== null);
  const wakeAt = wakes.length ? Math.min(...wakes) : null;
  const advanced: Advanced = {
    run,
    filed,
    checked,
    tried,
    looped,
    status,
    unreachable,
    notes,
    waiting,
    inFlight,
    ...(held ? { held } : {}),
    ...(done.facts?.length ? { facts: done.facts } : {}),
    ...(blockers.length ? { blockers } : {}),
    ...(wakeAt === null ? {} : { wakeAt }),
    feed: blockers.length ? { ...feed, ...(counted ? { counted } : {}) } : { ...feed, atRest: true },
  };
  return { advanced, blockers, read: r, acted, ...(blockers.length ? {} : { rest: { tipped: pass.tipped } }) } satisfies {
    advanced: Advanced;
    blockers: string[];
    read: RunRead;
    acted: boolean;
    rest?: { tipped: string[] };
  };
}

/**
 * The steps a pass hands off now (`handOffDue`), where there is somewhere to hand one off from: none of a pruned run, which owed none when
 * its worktrees went (`pruneRefusal`), none of a run stored as working in the repository's own checkout (`isolate` false), where a
 * commit would take a person's edits, and no step whose workspace is not on disk — removed by hand, or with no record of the removal —
 * since what the step left went with it; a hand-off tried there would fail on every pass, keep the run out of the tick's memo of runs at
 * rest, and have `nemia prune` refuse the run as still owed one. What the pass hands off, what its memo judges, and what `nemia prune`
 * waits for, read off this one function.
 * @param steps The steps the run is judged by.
 * @param run The run.
 * @param phaseOf The phase of a task, by its id, as the engine views it.
 */
export const handOffOwed = (steps: readonly StepSpec[], run: Run, phaseOf: (taskId: string) => TaskPhase) =>
  run.pruned || (isRepositoryRun(run) && !run.isolate)
    ? []
    : handOffDue(steps, run, phaseOf).filter((name) => {
        const workspace = run.steps[name]?.workspace;
        return workspace !== undefined && fs.existsSync(workspace);
      });
