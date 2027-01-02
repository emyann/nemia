/**
 * A run's record, as data: its shape (`Run`, a `RepositoryRun` or a `FolderRun`), the facts a person files beside it (`Hold`, `Assignee`,
 * `Approval`, `Acceptance`, `Pruned`), the words a step's status is said in (`StepStatus`), a step's own record (`StepRecord`,
 * the try it is on (`tryOf`) and the task ids a run files (`runTasks`), and the small words every part of the run's
 * judgement shares (`andList`, `fenced`, `oneLine`, `prunedWords`, …); and the store's interface a run is read and written through
 * (`RunStore`). Pure: `record.store.ts` reads and writes the record.
 */
import type { ProductsFate } from 'objects';
import type { JoinedPart } from '../../contracts/parts-joined.contract.ts';
import type { Answer } from '../../contracts/answer.contract.ts';
import type { FileAt, GateFilesRead } from '../../contracts/gate-files.contract.ts';
import type { FilesAnswer } from '../../contracts/files-answered.contract.ts';
import type { CardClaim } from '../../contracts/card-claim.contract.ts';
import type { PictureHeld } from '../filed/pictures/pictures.ts';
import type { Verdict } from '../check/index.ts';
import type { StepSpec } from '../step/step.ts';
import type { EarlierTry, RetryAsk } from '../retry/index.ts';
import type { MergeOf, RoundAsk } from '../status/status.ts';
import type { Pin } from '../revisions/revisions.ts';
import type { Labels } from '../labels/labels.ts';
import type {
  Actor,
  CardAct,
  CheckUnblock,
  ConditionReason,
  Decided,
  DutyPhase,
  PartOn,
  PlaceKind,
  ProposalAct,
  Remedy,
  StepStatusWord,
  TryCause,
} from 'objects';
import type { HonoursAsks, SetAside, TakesAsks } from '../../contracts/honours-asks.contract.ts';
import type { AskHeld } from '../../contracts/ask-take-back.contract.ts';
import type { FolderRun as FolderRunModel, RepositoryRun as RepositoryRunModel } from './record.model.ts';
import { MARK_MEANS, runMarkOf } from '../run-marks/run-marks.ts';
import type { Answered, Asked } from '../door/asked.ts';
import type { EndedRow, RunRef, RunWhere, TeardownLooked } from '../runs/index.ts';
import type { DutyAnswer, DutyHolders, RunDuty } from '../duty/index.ts';
import type { DutyWriter, DutyWriteRefusal } from '../../contracts/run-duty.contract.ts';
import type { RunTold } from '../../contracts/run-events-due.contract.ts';
import type { RunLine } from '../feed/index.ts';
import type { FeedAppended } from '../feed/index.ts';

/**
 * A folder a step may reach beyond its workspace, as the runtime takes it (`config.mounts`): an absolute path, and whether the step may
 * only read it.
 */
export type Mount = {
  path: string;
  readOnly: boolean;
  /** Whether the step's own rules alone decide its writes there (the runtime's `Mount.ruled`): the workspace beside a session's home. */
  ruled?: true;
  /** Whether the folder's memory files load, frozen from its volume's switch (`switchesOf`): absent is off. */
  claudeMd?: true;
  /** Whether the folder's skills are offered, frozen from its volume's switch (`switchesOf`): absent is on. */
  skills?: false;
};

/** What the engine says about one step's task. `unknown` is a task we filed and cannot find. */
export type TaskPhase = 'pending' | 'running' | 'succeeded' | 'failed' | 'stopped' | 'unknown';

/**
 * What the engine's record of a task says of its closeout: `false`, never asked for one; `true`, asked; `unsigned`, asked, and its
 * last attempt ended without it (`closedOut: false` on its end, or `former: 'unsigned'`). `stepStatus` reads it; a caller with only a yes
 * or a no gives that (`closeoutAsked` in views.verb.ts reads all three).
 */
export type CloseoutAsked = boolean | 'unsigned';

/**
 * A run record: a repository run (`RepositoryRun`), whose steps work on branches of one repository, or a folder run (`FolderRun`), whose
 * steps work in folders the run makes and which needs no repository. Which is `place`, frozen at start: absent on a repository run, as
 * on any record that names no kind, and `{ kind: 'folder' }` on a folder run. The record as stored: the model's encoded side
 * (`record.model.ts`), whose keys say what each field means. Imported for its type alone, so this file loads no Effect.
 */
export type Run = RepositoryRun | FolderRun;
export type RepositoryRun = Held<typeof RepositoryRunModel.Encoded>;
export type FolderRun = Held<typeof FolderRunModel.Encoded>;

/**
 * A record as its reader holds it: a copy of its own, read off the disk, whose fields and steps a pass sets in place before it writes the
 * record back once (`rewriteRun`) — every helper of the pass reads the one copy, so a field set by one is read by the next. The model's
 * encoded side with its own fields and its `steps` writable; the arrays it holds stay read-only.
 */
type Held<R extends { readonly steps: object }> = {
  -readonly [K in keyof R]: K extends 'steps' ? Record<string, R['steps'][keyof R['steps']]> : R[K];
};

/**
 * The kinds of place a run's steps work in, as a step's `place:` says them: `git`, which a record without `place` is, and `folder`. Held
 * here, in a pure file the package's entries reach, and decoded by the place's model (`PlaceKind`, place/place.model.ts), which a pure
 * file may not import (test/boundary.test.ts). `objects`' list word for word (`packages/objects/src/words.ts`), held equal by `wordsHeld`
 * (`object/run.model.ts`).
 */
export const PLACE_KINDS = ['git', 'folder'] as const satisfies readonly PlaceKind[];
export type { PlaceKind };

/**
 * Which kind of workspace a run's steps work in. Pure.
 * @param run The run, whose `place` says its kind; a run with none works in git.
 */
export const placeOf = (run: Pick<Run, 'place'>) => run.place?.kind ?? 'git';

/**
 * Whether a run is a repository run: what reading its repository, base and branches needs.
 * @param run The run judged.
 */
export const isRepositoryRun = (run: Run): run is RepositoryRun => placeOf(run) === 'git';

/**
 * A person's hold on a run, as its file says it: when it was put, the runs it waits on to succeed, in the order they were named, the
 * person's words for why (`why`, absent when none were given) and who put it (`by`, absent on a file older code wrote), each one line; and
 * the caller who put it (`actor`, objects' `Actor`): absent on a hold put in-process, and on a file older code wrote.
 */
export type Hold = {
  at: string;
  until: readonly string[];
  /** The cards it waits on besides: only a hold an approval put names any (`nemia approve`, for a wait on a card). */
  cards?: readonly string[];
  /** The approval that put it, by its step and try: absent on a hold a person put themselves (`nemia hold`). */
  gate?: { step: string; try: number };
  why?: string;
  by?: string;
  actor?: Actor;
};

/** The hold an approval puts with it, written in the approval's own transaction (`asks.write`): a `Hold` but its moment. */
export type ApprovalHoldPut = Omit<Hold, 'at' | 'by'> & Required<Pick<Hold, 'gate'>>;

/**
 * Who lifted a person's hold by hand (`nemia hold <run> --off`, the api's `DELETE …/hold`), as its file says it: the moment of the hold
 * lifted (`since`, the hold's `at`), which pairs it with that hold's lift on the feed, and the caller who lifted it (`actor`). The last
 * lift's alone: a lift by a caller the api did not resolve leaves none.
 */
export type Unheld = { since: string; actor: Actor };

/**
 * A hold that stood on a run and was lifted, by the tick, by hand or with the approval that put it: from when to when it stood, and what
 * it waited on, the runs (`until`) and the cards; neither, for one a person alone lifts. Each is written as its hold lifts, in the order
 * they stood, and a hold that says no moment it was put leaves none.
 */
export type LiftedHold = { from: string; to: string; until: readonly string[]; cards?: readonly string[] };

/**
 * The holds lifted off a run once one more is. Pure.
 * @param before The holds lifted before it, in the order they stood.
 * @param hold The hold being lifted.
 * @param to The moment it lifts, an ISO instant.
 */
export const liftedWith = (before: readonly LiftedHold[], hold: Pick<Hold, 'at' | 'until' | 'cards'>, to: string) => {
  if (hold.at === '') return [...before];
  const cards = hold.cards?.length ? { cards: [...hold.cards] } : {};
  return [...before, { from: hold.at, to, until: [...hold.until], ...cards } satisfies LiftedHold as LiftedHold];
};

/**
 * A person's release of a run's waiters (`nemia release <run>`), as its file says it: when it was written (`at`) and the caller who
 * wrote it (`actor`), absent on one made in-process. Written once and never taken back: waiters that started cannot be un-started.
 */
export type Released = { at: string; actor?: Actor };

/**
 * Who has a run in hand (`nemia assign`), as its file says it: when it was put (`at`), how long an ask may wait on them before the run is
 * the person's move again (`forMs`), who they are (`name`: `--to`, else the OS user of the client, absent where none is known), the words
 * for why (`why`), and the caller who put it (`actor`, objects' `Actor`), absent on one put in-process. Whether it still stands is
 * `assigneeStanding`'s, judged on every read and pass.
 */
export type Assignee = { at: string; forMs: number; name?: string; why?: string; actor?: Actor };

/**
 * How an assignee ended, as its receipt says it: given back by hand (`nemia assign <run> --off`), lapsed (an ask waited on them past
 * their time) or ended with its run.
 */
export type AssigneeEnd = 'given-back' | 'lapsed' | 'ended';

/**
 * The receipt of the run's last assignee that ended: the moment it was put (`since`, its `at`), which pairs it with that assignee's put on
 * the feed, how it ended (`how`), and the caller who gave it back (`actor`), absent where the tick ended it or the caller is not known.
 */
export type Unassigned = { since: string; how: AssigneeEnd; actor?: Actor };

/**
 * Words said to a step before it was filed (`nemia say` to a step with no task and no try behind it): when, and the words as said — an
 * agent's in the frame that names it (`framedForStep`), as the engine journals words said to a session. A person's fact, kept beside the
 * record and composed onto it as `saidBefore` (the model's), for the step's first try's brief (`saidBeforeSection`). `actor` is who said
 * them and `by` the same as a person reads it (`actorWords`); each absent on words kept before it was.
 */
export type SaidBefore = { at: string; text: string; by?: string; actor?: Actor };

/** The longest a hold's why is kept and shown (`nemia hold --why`): what is over it is clipped with `…` (`oneLine`). */
export const WHY_CAP = 200;

/** The folder under a run's `inputs/` that `nemia start --card` copies each card it is handed into, as `<name>.md`. */
export const CARDS_FOLDER = 'cards';

/** The longest a hold's name for who put it is kept and shown (`nemia hold --by`). */
export const BY_CAP = 64;

/**
 * What `nemia prune` removed of a run, as its file says it: when, and each worktree with the bytes it held (`du`), which are what it freed
 * — and, for a folder run, when the folders its steps worked in went and what that freed (`work`)
 * — and, once `nemia prune --artifacts` removed its files directory (`runs/<id>/artifacts/`), when that was and what it freed. `at` is when
 * its worktrees went; a prune of the files alone, of a run whose worktrees were already gone or never cut, says its own time there too.
 */
export type Pruned = { at: string; worktrees: ReadonlyArray<{ path: string; bytes: number }>; artifacts?: PrunedFiles; work?: PrunedFiles };

/**
 * The transcripts Nemia let go of a run: when, the tasks whose sessions they were, and what they took. A run is marked before the first is
 * removed, so no try continues a session that is going. `early` where they were found gone before their time, by no act of Nemia's.
 */
export type LetGo = { readonly at: string; readonly tasks: readonly string[]; readonly bytes: number; readonly early?: true };

/** When `nemia prune --artifacts` removed a run's files directory, and the bytes that freed. */
export type PrunedFiles = { at: string; bytes: number };

/** What recent runs of a workflow measured of a step's cost, by step: how many did, their median and their 90th percentile, in dollars. */
export type MeasuredCosts = Readonly<Record<string, { readonly runs: number; readonly median: number; readonly p90: number }>>;

/**
 * A person's word at a gate, as its file says it (`nemia approve`): the step, the try it approves, when, and what they said with it — the
 * words every step after the gate is handed under `## Approved` (`approvedSection`). `message` is absent on an approval given without any.
 * `answers`: the person's answers to the questions the step asked, in the order asked, and `note` the words they gave beside them, both as
 * data where `message` says them; absent on an approval that answered none and on a file older code wrote, and never read off its words.
 * `budgets`: the caps it sets for the steps after the gate, by step, in dollars — the budgets the gated step proposed, with the amounts the
 * person gave over them (`approvedCaps`) — read on every pass as those steps' caps (`budgetOf`); absent where it sets none.
 * `measured`: what recent runs had measured of those steps as it was given, by step, so the figures it was approved on stay readable;
 * absent where none measured one, where they could not be read, and on a file older code wrote.
 * `declined`: the changes it says no to, each by its applying node and its name in that node's list (`answersFor`); absent where it
 * declines none. `accepted`: the changes that widen access it says yes to by name, which a bare approve leaves unanswered; absent where
 * none. `files`: at a gate that lists files, each it accepts at its content; absent at any other. `filesAnswer`: beside them, the answer
 * whole, which its step keeps once the approval is spent; absent on a file older code wrote. `actor`: who
 * approved (objects' `Actor`), absent on an approval given in-process and on a file older code wrote. `decided`: whose decision it was, as
 * who approved says (objects' `Decided`): their statement, not proof; absent, they did not say.
 *  */
export type Approval = {
  step: string;
  try: number;
  at: string;
  message?: string;
  answers?: readonly Answer[];
  note?: string;
  budgets?: Record<string, number>;
  measured?: MeasuredCosts;
  declined?: { node: string; name: string }[];
  accepted?: { node: string; name: string }[];
  files?: readonly FileAt[];
  filesAnswer?: FilesAnswer;
  actor?: Actor;
  decided?: Decided;
};

/**
 * That a person took an ask back before the pass spent it — an approval or a loop's acceptance (`nemia approve <run> <step> --off`), a
 * try (`nemia retry <run> <step> --off`), a round (`nemia retry <run> [<step>] --round --off`), a merge of the base (`nemia refresh <run>
 * [<step>] --base --off`): when, and who (objects' `Actor`, absent where the caller is not known). Written on the ask's record as the
 * take-back sets it aside in the run's `done/`, as a spent ask is set aside, beside what the ask said; never on an ask in force.
 */
export type TakenBack = { at: string; actor?: Actor };

/**
 * A person's word at a loop out of rounds, as its file says it (`nemia approve`): the looping step, the try it accepts, when, and what they
 * said — the words every step after the loop is handed under `## Accepted`, beside the findings the loop left open (`acceptedSection`).
 *
 * `message` is required, where an approval's is not: an approval says yes to work a step handed on, and an acceptance says yes to work a
 * reviewer has just said is not done. What makes that a decision rather than a shrug is the reason, and it is the one thing the shipper and
 * whoever reads the merge have. `actor`: who accepted, and `decided`, whose decision it was as they say, both as an approval's.
 */
export type Acceptance = { step: string; try: number; at: string; message: string; actor?: Actor; decided?: Decided };

/**
 * Where one step stands. ONE vocabulary, shared by `assess`, `listing` and `decision`, so the DAG,
 * `nemia get runs` and `nemia decide` cannot disagree about a step.
 *
 *   pending          not filed
 *   running          filed, and not settled
 *   blocked          it signed off `blocked`: it finished its session, not the work
 *   unsigned         it ended without the closeout it was asked for, or without a field its `output:` declares, or its closeout
 *                    named a file the run did not have (`StepRecord.filesRead`)
 *   checking         signed off, and its `check:` is due or running
 *   verified         its check exited 0
 *   unverified       signed off, and it declared no `check:` — nothing but its own word says it worked
 *   awaiting approval verified or unverified, at a gate (`hasGate`), with no approval of the try it is on: nothing after it is filed until
 *                    a person says so — `nemia approve`, or `nemia retry --message` to send it back.
 *   exhausted        verified or unverified, and it asked for another round of its `loop:` on the last one `rounds:` allows
 *   over budget      its tries have together cost its `budget:` or more, so nothing is left to spend, and the way on is another session
 *                    of it — its last try ended without letting what waits on it run (a check that did not finish is not that: it
 *                    runs again for nothing), or its loop asks for a round that would file it again — or, on a looping step that asked
 *                    for one, a step of its loop is. Never a step of a loop whose round is due: `nemia retry --round --budget` raised the
 *                    cap (`roundSpans`)
 *   budget exhausted its harness ended its session at the step's `budget:` (a `claude` job: the runtime's `limit: 'budget'` on the
 *                    attempt)
 *   denied           it signed off, and its harness denied its try a call, on a step that says `denials: fail`: nothing after it is
 *                    filed and no check is run on work done without the tool; `retries:` never files a try of it, since the try would run
 *                    under the same frozen `allowedTools:` — a person does, `nemia retry`
 *   failed (check)   its check did not exit 0
 *   failed, stopped  the engine's own words for the step's task
 *   lost             the engine has no record of the step's task (`unknown`): nothing of its session is left to continue, and a try of it
 *                    is a fresh one
 *   skipped          a node on a route its condition did not take, or every parent of which is skipped: never filed (`nodeFate`)
 *   omitted          it stopped, and every step after it runs on what finished (`triggerRule:`): the run goes on without it
 *                    (`omittedSteps`)
 *   sent             a workflow node (`workflow:`) that started its run, or a card node that sent the run's card back or acted on a
 * list of cards (`StepRecord.sent`)
 *
 * Only `verified`, `unverified` and `sent` let a follower be filed. The engine's `succeeded` means the session
 * ended, never that the work is done.
 */
export type StepStatus = StepStatusWord;

/**
 * Whether nothing is kept for the run: it was called off (`nemia cancel`), or pruned (`nemia prune`) and nobody asked anything of it
 * since. A hold sets nothing aside, since it lifts and the run files on after it: a read of what the run still needs once a hold lifts
 * reads this. Pure, and proved by `contracts/honours-asks.contract.ts`.
 * @param run The run, with its marks composed on it.
 */
export const setAside: SetAside = (run) => MARK_MEANS[marksOf(run)].setAside;

/**
 * Whether a verb takes a new ask of the run, and a page offers one: never of a run called off or held, nor of one pruned with its files;
 * of one whose worktrees alone were removed it does, and the ask brings them back. Pure, and proved by
 * `contracts/honours-asks.contract.ts`.
 * @param run The run's marks, with whether its files were removed (`askedOf` reads both off a run).
 */
export const takesAsks: TakesAsks = (run) => MARK_MEANS[marksOf(run)].takesAsks && !(run.pruned !== undefined && run.filesGone);

/**
 * A run as `takesAsks` reads it: its marks, and whether what a later step needs was removed for good.
 * @param run The run, with its marks composed on it.
 */
export const askedOf = (run: Pick<Run, 'cancelledAt' | 'pruned' | 'hold'>) => ({ ...run, filesGone: nothingLeftToRun(run) });

/**
 * Whether what a later step of the run needs was removed for good: its files, or the folders its steps worked in, which no branch holds.
 * Pure.
 * @param run The run, with its prune marker.
 */
export const nothingLeftToRun = (run: Pick<Run, 'pruned'>) => run.pruned?.artifacts !== undefined || run.pruned?.work !== undefined;

/**
 * Whether a person's ask of the run is honoured, and anything may be asked of a person, on this pass: never of a run called off, pruned
 * or held (a hold until it lifts). A read of what the run does on this pass reads this. Pure, and proved by
 * `contracts/honours-asks.contract.ts`.
 * @param run The run, with its marks composed on it.
 */
export const honoursAsks: HonoursAsks = (run) => MARK_MEANS[marksOf(run)].honoursAsks;

/**
 * The marks a run carries, as its record reads with them composed on it (`runMarkOf`): called off, pruned, held.
 * @param run The run's record, with when it was called off, its prune marker and its hold, each absent where it has none.
 */
const marksOf = (run: { cancelledAt?: string | null | undefined; pruned?: unknown; hold?: unknown }) =>
  runMarkOf({ cancelled: Boolean(run.cancelledAt), pruned: run.pruned !== undefined, held: run.hold !== undefined });

/**
 * The first line of some prose that is not blank, trimmed; empty where there is none. Pure.
 * @param body The prose read.
 */
export const firstLine = (body: string) =>
  body
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean) ?? '';

export const SETTLED: ReadonlySet<TaskPhase> = new Set(['succeeded', 'failed', 'stopped']);

/**
 * The try a step is on: the first, and one more for each try its record keeps behind it.
 * @param run The run.
 * @param step The step's name.
 */
export const tryOf = (run: Run, step: string) => (run.steps[step]?.tries?.length ?? 0) + 1;

/**
 * The try the task a step is on was first filed for, from 1: the try it is on, unless a later try kept the same task — a recheck, which
 * replaces the check alone, or one answered into the session the task holds open — in which case the try that filed it. What a fact read
 * off the task's own journal belongs to, since the journal does not move when the try does. Pure.
 * @param run The run.
 * @param step The step's name.
 */
export const taskTryOf = (run: Run, step: string) => {
  const record = run.steps[step];
  const tries = record?.tries ?? [];
  const first = tries.findIndex((t) => t.taskId === record?.taskId);
  return first === -1 ? tries.length + 1 : first + 1;
};

/**
 * Whether what moved a try behind replaced its check alone, and kept its task and the session's turn: a recheck, or a condition written
 * again (`condition`). Pure.
 * @param cause Why the try was moved behind.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- inferred, it is a predicate, a cast tsverify does not take
export const checkAlone = (cause: TryCause | undefined): boolean => cause === 'recheck' || cause === 'condition';

/**
 * The try the current turn of a step's task was given, from 1: the try it is on, less each recheck behind it, since a recheck replaces the
 * check alone and the session's turn — and the closeout it gave — stays the try's before it. A try answered into the session the task
 * holds open is a turn of its own, and its own try. What a closeout read off the task's current turn belongs to (`closeoutsOf`). Pure.
 * @param run The run.
 * @param step The step's name.
 */
export const turnTryOf = (run: Run, step: string) => {
  const tries = run.steps[step]?.tries ?? [];
  let at = tries.length + 1;
  while (at > 1 && checkAlone(tries[at - 2]?.cause)) at--;
  return at;
};

/**
 * The id of a step's check task. Derived, never generated: a pass that files the check and dies
 * before writing the run down finds it under this id on the next pass, and adopts it rather than
 * filing a second — the engine's own rule for a session, one layer up.
 *
 * The current try's, unless another is named: `<run>-<step>-check` on the first try, and
 * `<run>-<step>-try<n>-check` on the n-th.
 * @param run The run.
 * @param step The step's name.
 * @param n The try, from 1; the try the step is on where absent.
 * @param name The check's name: `check`, the one check of `check: <line>`, keeps the id above; any other is `…-check-<name>`.
 */
export const checkTaskId = (run: Run, step: string, n = tryOf(run, step), name = 'check') => checkTaskOf(stepTaskId(run, step, n), name);

/**
 * The id of the task of a check of the try whose own task is `task`: `checkTaskId`, off that id.
 * @param task The id of the try's own task.
 * @param name The check's name.
 */
export const checkTaskOf = (task: string, name: string) => (name === 'check' ? `${task}-check` : `${task}-check-${name}`);

/**
 * Each check task a record of a step's check names, by the check's name, in the step's order: its `tasks`, or its one task under the name
 * `check` where it names no `tasks` (`check: <line>`, and every record written before `checks:`).
 * @param check The check on a step's or a try's record.
 */
export const checkTasksOf = (check: { readonly taskId: string; readonly tasks?: Readonly<Record<string, string>> }) =>
  Object.entries(check.tasks ?? { check: check.taskId });

/**
 * The id of a step's own task on its n-th try: `<run>-<step>`, then `<run>-<step>-try<n>`. Derived, for the reason a check's is.
 * @param run The run, by its id.
 * @param step The step's name.
 * @param n The try, from 1; the first where absent.
 */
export const stepTaskId = (run: { readonly id: string }, step: string, n = 1) =>
  n <= 1 ? `${run.id}-${step}` : `${run.id}-${step}-try${n}`;

/**
 * The names on a run's record in the order its steps run — `steps` as `stepsOf` gives them (`orderSteps`) — then any the record has that
 * the workflow does not, in the record's order. Pure. What `nemia decide` prints each step in: a record may be keyed in the folder's order,
 * and read by its keys a `plan → implement ⇄ review` run would print implement first.
 * @param run The run, whose record's steps are named.
 * @param steps The workflow's steps, in the order they run.
 */
export const namesInOrder = (run: Pick<Run, 'steps'>, steps: readonly Pick<StepSpec, 'name'>[]) => [
  ...steps.map((s) => s.name).filter((name) => Object.hasOwn(run.steps, name)),
  ...Object.keys(run.steps).filter((name) => !steps.some((s) => s.name === name)),
];

/** One step on the run's record: its current try's task and check, where it works, and the tries before (`Run.steps`). */
/** Who said a condition's route: its table, its script's answer file, its judge's closeout, or a person (`nemia route`). */
export type RouteBy = 'table' | 'script' | 'judge' | 'person';

/** The route a condition answered on a try, copied onto its record once (`StepRecord.route`). */
type RouteRecord = { route: string; try: number; by: RouteBy };

/**
 * A condition as written for a try of a step (`nemia condition`, or a program of the template): what the writer gave (`status`,
 * `message`), when (`at`), when the status last changed (`transitionedAt`), and who wrote it (`by`, an agent's name, or null for a person).
 */
export type ConditionWritten = {
  readonly step: string;
  readonly name: string;
  readonly try: number;
  readonly status: 'True' | 'False' | 'Unknown';
  readonly message: string;
  readonly at: string;
  readonly transitionedAt: string;
  readonly by: string | null;
  /** The person who wrote it on a thing a step asks them to do (`nemia condition`); absent on every other condition. */
  readonly actor?: Actor;
  /** What the writer said unblocks a False (`--unblock`, `CHECK_UNBLOCKS`); absent where it said none. */
  readonly unblock?: CheckUnblock;
  /** The writer's own CamelCase code beside its message (`--reason`, `ConditionReason`); absent where the writer gave none. */
  readonly reason?: ConditionReason;
  /** What the condition is about, in one short line (`--subject`); absent where the writer gave none. */
  readonly subject?: string;
  /** The web address that opens the subject (`--link`); absent where the writer gave none. */
  readonly link?: string;
  /** The ways out the writer gave with a False (`--remedies`), the recommended one first; absent where it gave none. */
  readonly remedies?: Remedy[];
};

/**
 * A part of a split as its join last read it: beside where it stands, what its own run is on (`on`), absent where nothing of it runs on
 * this machine nor waits on a condition and on a record written before joins kept it, and what that run asks of a person (`needs`),
 * absent where it asks nothing. Of a run that never succeeds without a person, what its fixes are offered from: the step another try with
 * nothing said is taken on (`tried`), when it was called off (`cancelledAt`) and its factory (`factory`), each absent where there is
 * none and on a record written before joins kept them, which the next pass fills in.
 */
export type JoinPart = JoinedPart & {
  readonly on?: PartOn;
  readonly needs?: string;
  readonly tried?: string;
  readonly cancelledAt?: string;
  readonly factory?: string;
};

/**
 * What a join last read, written by the pass only where it differs: the `split` it waits for, each of its parts in the split's order,
 * when it last turned to or from asking a person (`since`), and when it passed (`passedAt`), after which no pass reads its parts again.
 */
export type JoinRecord = {
  readonly split: string;
  readonly parts: readonly JoinPart[];
  readonly since: string;
  readonly passedAt?: string;
};

export type StepRecord = {
  taskId: string | null;
  /**
   * The conditions written for the try the step is on, by name, composed onto the record as it is read from the run's asks and never
   * written into it (`withConditions`). Absent where nothing was written for this try.
   */
  conditions?: Readonly<Record<string, ConditionWritten>>;
  /**
   * The conditions written for the step's earlier tries, by the try's number and then by name, composed as `conditions` is and never
   * written: the record of what was said of each. Absent where nothing was written for one.
   */
  earlierConditions?: Readonly<Record<string, Readonly<Record<string, ConditionWritten>>>>;
  /** The route a condition answered on the try it is on, written once per try by the tick. Absent on any other step. */
  route?: RouteRecord;
  /**
   * The run a workflow node started (`run`), the run it started for each part of its `forEach:` list (`runs`, in the list's order), the
   * run's own card a send-back card node sent back (`card`), or what a card node did to each card of its `forEach:` list (`cards`, in the
   * list's order), and when: once, never taken back. Absent on any other step, and on a node not yet sent.
   */
  sent?:
    | { run: string; at: string }
    | { runs: readonly { part: string; run: string; at: string }[] }
    | { card: string; at: string }
    | {
        cards: readonly { card: string; act: CardAct; message?: string }[];
        proposals?: readonly { item: string; proposal: string | null; act: ProposalAct; message?: string }[];
        at: string;
      };
  /**
   * The steps before it that were omitted when it was filed, in the order it waits on them: written on the pass before
   * the one that files it (`omissionsWritten`). Absent where it ran on all of them.
   */
  without?: readonly string[];
  /** What a join last read of the runs it waits for (`JoinRecord`). Absent on any other step, and on a join no pass has reached. */
  join?: JoinRecord;
  /** Why a workflow node's run could not be started now, and when it was told: tried again on each pass. Absent where none was refused. */
  refused?: { message: string; at: string };
  workspace?: string;
  branch?: string;
  check?: { taskId: string; tip?: string; laidAt?: string; tasks?: Readonly<Record<string, string>> };
  tries?: readonly EarlierTry[];
  /**
   * The task whose leftovers the run has committed (`handOffDue`): once for each try, so what a person leaves in the workspace after is
   * theirs.
   */
  handedOff?: string;
  /**
   * Why the run's place refused to commit what a task of the step left uncommitted, in its words, which say what to do: written by the tick
   * and asked again on each pass until the hand-off is made. A step whose current task has one reads `unsigned` (`unhandedOf`), since
   * what comes after would start without that work. Gone with the try, as `handedOff` is.
   */
  handOffRefused?: { taskId: string; message: string };
  /**
   * What the run read of the files the closeout of a task of the step named (`FilesRead`): written by the tick on the pass that first
   * read the task signed (`filesDue`), whether or not a file lacked, so the files of a task are read once. The step whose current task
   * named a file the run did not have reads `unsigned` (`lackedOf`): a closeout the run does not accept. Gone with the try, as
   * `handedOff` is, and kept by a recheck, which is the same task.
   */
  filesRead?: FilesRead;
  /**
   * The waits of the current task's closeout that the store refused (`readAsks`), by the ask's name, and the cards it lists that the store
   * refused, by their field and name (`changes[<name>]`), each with why and what to do: read once a task, as `filesRead` is, and kept and
   * dropped with it. A step with one reads `unsigned`.
   */
  asksRead?: { taskId: string; refused: Readonly<Record<string, string>> };
  /**
   * The rules of its factory the session of the task `taskId` holds, once they are others than the step's frozen agent says: the digest's
   * hex of their folder in the frozen store (`files`, `rulesFilesOf`), and of those its harness had no way to be told (`refused`).
   * `untoldAt` is when others last could not be said to it, to be said again later.
   * Written by the pass that tells the session (`tellRules`) and by the one that moves the frozen steps under it (`renderAgain`). Absent
   * where the session holds the frozen ones. Gone with the task.
   */
  rulesHeld?: { taskId: string; files: string; refused?: string; untoldAt?: string };
  /**
   * The files the step's gate still asks a yes for, as a pass last read them off the run's branch (`readGateFiles`): the task and the
   * commit they were read for, and what the gate asked then (`asked`). Read again once any of the three is another. Gone with the try.
   */
  gateFiles?: GateFilesRead & { readonly asked: string; readonly unaskedMore?: number };
  /** Why the run's place did not say what the branch changed, for the task the step is on: the gate holds until it does. */
  gateFilesUnread?: { taskId: string; message: string };
  /** The files a person accepted at the step's gate, each at its content: kept for the run, whatever try the step is on. */
  filesAccepted?: readonly FileAt[];
  /** The answers the step's gate of files was given, oldest first, but the one of the approval that stands: kept for the run. */
  filesAnswered?: readonly FilesAnswer[];
  /**
   * The agent and skill revisions the step's current try was filed on (`stepPins`): what a step that has landed says it ran on, which the
   * board reads beside the run's own pins once a refresh has moved those past it. Written at each filing, so a try filed again says the
   * revisions that try took. Absent on a step nothing has filed, and on a record written before revisions.
   */
  pinned?: readonly Pin[];
  /**
   * The digest of the closeout schema the step's current try was filed with (`closeoutHashOf`): read when a later filing would continue
   * that session, and the session started fresh instead where the schema has moved — a continued session is asked for its closeout in the
   * schema it was given, and one asked in another would pay for the whole conversation again for an answer in the wrong shape. Absent on a
   * record written before it, which resumes as it always did.
   */
  closeoutHash?: string;
  /**
   * The fields the step's `output:` declared when its current try was filed (`outputFields`), in the schema's order: what that try's
   * closeout owes of them (`filedFields`), whatever its run follows later. Written at each filing beside `closeoutHash`, so a try filed
   * again owes what its new definition declares. Absent on a record written before it, which falls back on `closeoutHash`.
   */
  declared?: readonly string[];
  /**
   * The pictures handed to the run its first filing showed the step in its first message, by name, and each held back with why
   * (`picturesFiled`): written when a step that waits on no other step is filed a session of its own, read by the stats (`nemia stats`).
   * Absent on any other step, and on a run handed no picture.
   */
  pictures?: { readonly shown: readonly string[]; readonly held: readonly PictureHeld[] };
};

/**
 * A file a closeout named that the run did not have when the step signed off, and why, in a word of `filesLacked` (artifacts.store.ts),
 * which the step can answer by writing the file where its brief says or taking the name off. The record is decoded by its shape, so `why`
 * is text here, and worded by `lackWords`.
 */
export type LackedFile = { path: string; why: string };

/**
 * That the files the closeout of task `taskId` named were read off the disk, and those the run did not have then: none, or why for each,
 * by its path as the closeout gave it.
 */
type FilesRead = { taskId: string; lacked: Readonly<Record<string, string>> };

/**
 * The files the closeout of the task a step is on named that the run did not have (`StepRecord.filesRead`): none of another task's.
 * @param record The step's record; undefined where the step has none.
 */
export const lackedOf = (record: StepRecord | undefined) =>
  record?.filesRead && record.filesRead.taskId === record.taskId
    ? Object.entries(record.filesRead.lacked).map(([path, why]) => ({ path, why }))
    : [];

/**
 * Why the place refused the hand-off of the task a step is on (`StepRecord.handOffRefused`): none of another task's.
 * @param record The step's record; undefined where the step has none.
 */
export const unhandedOf = (record: StepRecord | undefined) =>
  record?.handOffRefused && record.handOffRefused.taskId === record.taskId ? [record.handOffRefused.message] : [];

/**
 * Why the store refused each wait the closeout of the task a step is on asked for, and each card it listed (`StepRecord.asksRead`): none
 * of another task's.
 * @param record The step's record; undefined where the step has none.
 */
export const refusedAsksOf = (record: StepRecord | undefined) =>
  record?.asksRead && record.asksRead.taskId === record.taskId ? Object.values(record.asksRead.refused) : [];

/**
 * Whether a check that did not pass REFUSED the work, rather than not finishing.
 *
 * Refused: it ran to its end and exited non-zero — settled `failed`, with an exit code. Did not finish:
 * `stopped` — killed, or never started — or `failed` without an exit code, which is a check stopped at its
 * deadline or lost. That is no verdict on the work: `retries:` spends no try on it, and `nemia decide` offers
 * `nemia retry --recheck`.
 *
 * Only a number is a refusal. A verdict nobody read (`undefined`) is no evidence of one, and is read as `listing`
 * words it: `unfinished`. Read the other way, a caller that passed none would call a check stopped at its
 * deadline refused, and a run the tick left waiting on a person would read running, with a try due that the
 * tick never files.
 * @param phase The phase the check's task settled in.
 * @param verdict The check's exit code, or its verdict; undefined where nobody read one.
 */
export const refusedCheck = (phase: TaskPhase, verdict: Verdict | undefined) => phase === 'failed' && typeof verdict === 'number';

/**
 * `a` and `b`, or `a, b and c`.
 * @param items The words listed, in order.
 */
export const andList = (items: readonly string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : (items[0] ?? '');

/**
 * A pruned run in words, as `nemia decide` says it under the run's line and where a decision would otherwise wait on a person's verb: when
 * it was pruned — or that its marker no longer says — and what was removed. Pure.
 * @param pruned The run's prune marker, as read.
 */
export const prunedWords = (pruned: Pruned) => {
  if (pruned.work) return `torn down at ${pruned.work.at || 'a time its marker no longer says'} — its work folder was removed`;
  const files = pruned.artifacts ? filesPrunedWords(pruned.artifacts) : '';
  if (pruned.artifacts && !pruned.worktrees.length)
    return `pruned at ${pruned.artifacts.at || 'a time its marker no longer says'} — ${files}`;
  return `pruned at ${pruned.at || 'a time its marker no longer says'} — its worktrees were removed (nemia prune)${files ? `, and ${files}` : ''}`;
};

/**
 * What a person does first on a pruned run for a verb that takes none of it: bring its worktree back by a retry, or start a new run where
 * its files are gone. Pure.
 * @param run The pruned run.
 */
export const pastPrune = (run: Pick<Run, 'id' | 'pruned'>) =>
  nothingLeftToRun(run)
    ? 'Start a new run for the work with nemia start.'
    : `Retry a step of it first, which brings its worktree back: nemia retry ${run.id} <step>.`;

/**
 * That `nemia prune --artifacts` removed a run's files, and when, as every surface that reads a pruned run says it: `nemia decide`, a
 * refusal, and the api's answer for a file that was there. Pure.
 * @param files What the marker says of the files removed: when, empty where it no longer says.
 */
export const filesPrunedWords = (files: PrunedFiles) =>
  `its files were removed at ${files.at || 'a time its marker no longer says'} (nemia prune --artifacts)`;

/**
 * Free text from outside — a harness's word, a closeout's `needs` — made one line of at most `cap` characters: every run of whitespace, a
 * newline included, becomes one space, and what is over the cap is clipped with `…`. Pure. What `waitingWords` does to a harness's word,
 * for every screen that prints such text into a line of its own.
 * @param text The free text.
 * @param cap The most characters the line may hold.
 */
export function oneLine(text: string, cap: number) {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length <= cap ? line : `${line.slice(0, cap - 1).trimEnd()}…`;
}

/**
 * The first sentence of free text, on one line: up to its first full stop before a space, or its first line's end.
 * @param text The free text: a condition's message, or what an asker said.
 */
export const firstSentence = (text: string) => (text.trim().split(/(?<=\.)\s|\n/)[0] ?? '').replace(/\.$/, '').trim();

/** The most denied calls a line names before it counts the rest: `denied: A, B, C, D, E and 3 more`. */
export const DENIED_SHOWN = 5;

/** The longest one denied call a line prints: a file tool's is its path, which can be long, and a command's first word is free text. */
export const DENIED_CAP = 60;

/**
 * Text in a fence longer than any run of backticks inside it, so what it quotes cannot close the fence, nor open a section of the brief's.
 * @param text The text quoted.
 * @param info The word after the opening fence, as `json`; none where empty.
 */
export function fenced(text: string, info = '') {
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((ticks) => ticks.length + 1)));
  return [`${fence}${info}`, text, fence];
}

/**
 * JSON in a fence longer than any run of backticks inside it (`fenced`).
 * @param value The value written as JSON.
 */
export function dataBlock(value: unknown) {
  return fenced(JSON.stringify(value, null, 2), 'json');
}

/** Every task a step has filed: its current try's and its check's, and each earlier try's and its check's, in that order. */
export const stepTasks = ({ taskId, check, tries }: StepRecord) => [
  ...(taskId ? [taskId] : []),
  ...(check ? checkTasksOf(check).map(([, id]) => id) : []),
  ...(tries ?? []).flatMap((t) => [...(t.taskId ? [t.taskId] : []), ...(t.check ? checkTasksOf(t.check).map(([, id]) => id) : [])]),
];

/**
 * Every task a run has filed (`stepTasks`), step by step: what a read of the whole run reads, and what a journal that does not read can
 * cost it.
 * @param run The run, whose steps' records are read.
 */
export const runTasks = (run: Pick<Run, 'steps'>) => Object.values(run.steps).flatMap(stepTasks);

/**
 * Why a run is not judged, whole, when a task it reads has a journal that does not read: `own`, the task of its own that does not
 * (`runTasks`), or undefined for a task of a run it waits on; `why`, the runtime's words; `by`, what does not judge it — `the board`,
 * `nemia get runs`, `nemia decide`. One sentence wherever a run is left unjudged, as the tick leaves it: what reads, what does not, and
 * what that costs.
 * @param runId The id of the run left unjudged.
 * @param own The task of its own whose journal does not read; undefined for a task of a run it waits on.
 * @param why The runtime's words for why the journal does not read.
 * @param by What does not judge the run: `the board`, `nemia get runs`, `nemia decide`.
 */
export function unjudgedWords(runId: string, own: string | undefined, why: string, by: string) {
  const what = own ? `the journal of its task ${own} does not: ${why}` : `the journal of a task of a run it waits on does not: ${why}`;
  return `${runId}'s record reads, but ${/[.!?]$/.test(what) ? what : `${what}.`} So ${by} does not judge the run, and the tick does not advance it, until that journal reads again.`;
}

/**
 * Why `by` leaves a run unjudged whose steps do not read — its unfrozen workflow folder does not load, or the steps it froze do not
 * read — followed by the refusal's words (`unloadedFolder`), which name what did not read and the way on: one sentence wherever such a
 * run is left unjudged, as the tick leaves it.
 * @param runId The id of the run left unjudged.
 * @param why The refusal's words (`unloadedFolder`).
 * @param by What does not judge the run: `the board`, `nemia get runs`, `nemia decide`.
 */
export function unloadedWords(runId: string, why: string, by: string) {
  return `${runId}'s steps do not read, so ${by} does not judge the run, and the tick does not advance it, until they read again: ${why}`;
}

/** The asks waiting beside a run, tries and rounds, and a line for each file named as one that cannot be read as one. */
export type AsksRead = { asks: RetryAsk[]; rounds: RoundAsk[]; notes: string[] };

/**
 * The verb a person's ask answers with: a try or a round (`nemia retry`, `--round` for a round), a yes at a gate or to a loop out of
 * rounds (`nemia approve`), the base brought into a loop's work (`nemia refresh --base`).
 * @public
 */
export type AskKind = 'retry' | 'approve' | 'refresh';

/**
 * Which ask of its verb, as its file is named: a try (`retry-…`), a round (`round-…`), an approval at a gate (`approve-…`), a loop out of
 * rounds ended as it stands (`accept-…`), a merge of the base (`merge-…`). The files keep the names they had, so no ask on disk is
 * orphaned.
 */
export type AskOf = 'try' | 'round' | 'gate' | 'loop' | 'base';

/**
 * Which ask: which of its verb (`of`), its step, and its number — the try it names, or the round a round ask asks for; for a merge, the
 * loop's target and its try that merges.
 */
export type AskKey = { of: AskOf; step: string; n: number };

/**
 * Whether the write of an ask takes the run's pruned mark back (`unprune`), where the ask is written; absent where the verb read none, and
 * the ask is then not written if the run carries one by its write.
 */
export type TakesMark = { readonly unprune?: true };

/**
 * The run's stamp the ask was judged at (`runs.stamp`, read before the run was), where the ask is good only while the run stands as it was
 * read: the ask is then not written once the run has moved from it. Absent where the ask is judged by its own number alone.
 */
export type JudgedAt = { readonly stamp?: string | undefined };

/**
 * A person's request beside a run, of its verb and which, as its verb writes it, whether it takes the run's pruned mark back, and the stamp
 * it was judged at.
 */
/** The task whose session an ask continues, where it continues one: not written once its transcript was let go. */
type Continues = { readonly continues?: string };

export type PersonRequest = TakesMark &
  JudgedAt &
  Continues &
  (
    | { kind: 'retry'; of: 'try'; ask: RetryAsk }
    | { kind: 'retry'; of: 'round'; ask: RoundAsk }
    | { kind: 'approve'; of: 'gate'; ask: Approval; hold?: ApprovalHoldPut }
    | { kind: 'approve'; of: 'loop'; ask: Acceptance }
    | { kind: 'refresh'; of: 'base'; ask: RoundAsk & { merge: MergeOf } }
  );

/**
 * What writing a person's ask did, and `where` a person finds its file: written; or not, since a file already stood at its name — `stray`
 * says why that file is not an ask of its kind, read as the tick reads it, and is null when it reads as one or is gone since — or not,
 * since the hold it was to put could not be (`unheld`): the run is held already, or was called off — or not, since the run was pruned
 * after the verb read it (`pruned`), and the ask takes no mark back — or not, since the run moved from the stamp the ask was judged at
 * (`moved`) — or not, since the transcript of the session it would continue was let go after the verb read the run (`letGo`).
 */
export type AskWritten =
  | { written: true; where: string }
  | { written: false; where: string; stray: string | null; unheld?: true; pruned?: true; moved?: true; letGo?: true };

/**
 * A try's row in `tries`: its place in the run (`step`, `try`), whether it ended, and the figures its session and checks gave, each null
 * where not measured; `doc` holds the figures with no column (the calls refused, the skills, the rules, the tallies, the memory), as JSON.
 */
export type TryRow = {
  readonly step: string;
  readonly try: number;
  readonly ended: boolean;
  readonly agent: string | null;
  readonly day: string | null;
  readonly ranMs: number | null;
  readonly checkMs: number | null;
  readonly costUsd: number | null;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly cacheReadTokens: number | null;
  readonly cacheWriteTokens: number | null;
  readonly uncachedTokens: number | null;
  readonly toolCalls: number | null;
  readonly verdict: string | null;
  readonly gateWaitMs: number | null;
  readonly denials: number | null;
  readonly doc: string | null;
};

/** A check's row in `checks`: the try it ran for, its name, how long it ran and its verdict, each null where not known yet. */
export type CheckRow = {
  readonly step: string;
  readonly try: number;
  readonly name: string;
  readonly ms: number | null;
  readonly verdict: string | null;
};

/**
 * A run's row in `run_facts`, written when the run is over, and again where its clock comes out otherwise: the keys the stats compare it
 * by, whether a journal of it did not read (`unreadable`), its cost and merge, and `doc`, its clock and the rest of what it froze and
 * finished, as JSON.
 */
export type RunFactsRow = {
  readonly factory: string;
  readonly workflow: string;
  readonly repo: string | null;
  readonly createdAt: string;
  readonly day: string;
  readonly unreadable: boolean;
  readonly costUsd: number | null;
  readonly merged: boolean | null;
  readonly doc: string;
};

/** What a pass writes of a run's tries beside its record: the rows of the tries and checks it read settled, and the run's own row. */
export type SpentRows = {
  readonly tries: readonly TryRow[];
  readonly checks: readonly CheckRow[];
  readonly runFacts?: RunFactsRow;
};

/**
 * What a pass's settle writes (`runs.settle`): whether the record is written back (`write`), and the asks it read — the tries and rounds
 * asked for, and those it found void (`voided`: an ask `nemia pause --now` wrote, a no at a gate the run went on past) — each it answers
 * set aside with the record, in one transaction.
 */
export type Spent = {
  readonly rows?: SpentRows;
  readonly write: boolean;
  readonly asks: readonly RetryAsk[];
  readonly rounds: readonly RoundAsk[];
  readonly voided?: readonly (RetryAsk | RoundAsk)[];
};

/** What was left beside a run's worktrees and is kept with its files: how many entries, and the folder that holds them. */
export type Beside = { readonly entries: number; readonly at: string };

/**
 * The run store's shape, as a plain value of synchronous methods: a run's record, its claim on the card it was started from, a person's
 * asks and the files a person keeps beside it, by run id and never by path. The tick writes the record; a person's verbs write their own
 * asks and files; no method lets one writer write the other's, but the tick's settle of the asks its record answers and a hold lifted. The
 * Run door (`RunDoor`, `src/runs/runs.store.ts`) answers each method as an Effect: over the keyspace (`src/runs/records.store.ts`), and
 * over the memory stand-in (`memory.store.ts`), which keeps this plain shape. What the tick's pass and a person's verbs read and write of
 * the store, grouped as `runs`, `asks`, `holds`, `said`, `labels`, `refresh` and `forgetting`, the tasks `nemia delete runs`
 * has yet to see the
 * engine forget; and the inbox, `inbox`: a person's cards, which their verbs write, and the tick's tries of a queued card's start, which
 * the tick alone writes.
 */
export type RunStore = {
  readonly runs: {
    /**
     * A run: its record, with the person's files composed onto it — the cancellation, the pruning, the hold, the labels, what was said to
     * a step before it was filed, the approvals and the acceptances. Refused: an id with no record (`NotFound`), and a record that does
     * not read as a run (`UnreadableRecord`).
     */
    readonly read: (id: string) => Run;
    /**
     * A page of runs, each whole, in the order of their ids: those `where` keeps, after the id `after`, at most `limit` of them and the
     * list's default where none is asked. `next` is the id the next page starts after, absent on the last. A record that does not read
     * as a run is left out and said once on `said`, stderr unless given. There is no read of every run at once: work that goes through
     * them all walks the pages (`walkRuns`).
     */
    readonly page: (asked: Asked<RunWhere>, said?: (line: string) => void) => Answered<Run>;
    /** A page of runs by their rows' columns alone (`RunRef`), asked as `page` is: no record is read. */
    readonly refs: (asked: Asked<RunWhere>) => Answered<RunRef>;
    /** How many runs `where` keeps, every run where none is given: no record is read. */
    readonly count: (where?: RunWhere) => number;
    /**
     * One run by id, found among the ids the store lists, never read by a path made of the id, with the person's files composed onto it
     * as `read` composes them. Undefined for an id the store does not list — one climbing out of the store's own directory among them —
     * for a record removed since the listing, and for one that does not read as a run, which is said once on `said`, stderr unless given,
     * as `list` says it.
     */
    readonly find: (id: string, said?: (line: string) => void) => Run | undefined;
    /**
     * Make a new run's record: `nemia start`'s, the one writer that makes one. A run from a card (`from.inbox`) is refused while another
     * run holds the card's claim, and takes over a claim a card node released (`release`), in the same transaction.
     */
    readonly create: (run: Run) => void;
    /**
     * A card node's release of the claim the run `id` holds on the card it was started from, the claim left naming the run and written
     * `released`: true where it was written; false, nothing written, where the run has no card or its claim is released already or another
     * run's.
     */
    readonly release: (id: string) => boolean;
    /** Every card's claim, by card: the run it names and whether that run sent the card back. A card with no claim is not listed. */
    readonly claims: () => ReadonlyMap<string, CardClaim>;
    /**
     * Write back the record a pass read, without the person's files composed onto it, and only while it is there: false when it is not,
     * and no record is made again.
     */
    readonly rewrite: (run: Run) => boolean;
    /**
     * The pass's writes, in one transaction: the record written back where `spent.write` says so, as `rewrite` writes it, and each ask,
     * approval and acceptance the record answers, and each ask of `spent.voided`, set aside under `done/` — consumed, never edited. False,
     * with nothing written, where the record is gone. A record that says what its open row says already is not written: its stamp does not
     * move, and no pass is woken by it.
     */
    readonly settle: (run: Run, spent: Spent) => boolean;
    /**
     * Each run's stamp: the revision of its row's `stamp_revision`, which moves whenever anything a pass reads of the run changes — its
     * record, a person's marker, an ask, a word said, a claim it holds on a run it started — and that `close` is judged against, never with
     * the observed status the run controller writes. Taken before the pass reads the records, so a change between the two is never
     * missed; a pass reads no record whose stamp holds.
     */
    readonly stamps: () => Map<string, string>;
    /**
     * The id of every run whose row is open, sorted: a run not finished, or finished and not yet closed by the run controller
     * (`close`). Every write of a run's row that moves its stamp opens it again, so a run closed comes back by any write a pass would
     * read, from any process.
     */
    readonly opened: () => string[];
    /**
     * The id of every run whose observed status, as the run controller last wrote it, says it is finished, sorted, its row open or
     * closed.
     */
    readonly finished: () => string[];
    /** The ended runs among `ids` by their rows' columns alone: succeeded, failed or cancelled, as the run controller observed them. */
    readonly ended: (ids: readonly string[]) => readonly EndedRow[];
    /**
     * The ended runs whose teardown is due for a look at `now`, the one due longest first, `limit` at most, those at rest and those that a
     * minute after their last activity still are not: one read of an index, so a run that waits out its delay costs no pass anything.
     */
    readonly teardownDue: (now: number, limit: number) => readonly EndedRow[];
    /** The runs a run that has not ended was started `--after`, by id: what they left may still be read. */
    readonly followed: () => readonly string[];
    /**
     * The factory's ended runs whose last activity is at or before the moment of its clock, in epoch milliseconds, and what those clocks
     * remove of them takes.
     */
    readonly pastDays: (before: {
      readonly factory: string;
      readonly succeededBefore: number;
      readonly failedBefore: number;
      readonly transcriptsBefore: number;
    }) => { readonly runs: number; readonly bytes: number };
    /** The ended runs whose folders or transcripts were announced and still stand, what those take, and the first date one goes. */
    readonly announced: () => { readonly runs: number; readonly bytes: number; readonly first: string | null };
    /** How many ended runs keep their worktrees because their work is unsaved, and the bytes those took when they were last looked at. */
    readonly unsaved: () => { readonly runs: number; readonly bytes: number };
    /**
     * What the teardown sweep found of each run it looked at (`TeardownLooked`), written while the run's stamp holds: the ids written. The
     * sweep is its one writer.
     */
    readonly looked: (all: readonly TeardownLooked[]) => readonly string[];
    /**
     * Closes the run's row, only while its stamp is `stamp` (the one `stamps` or `stamp` read): true where it is closed, false where a
     * write moved the stamp since and the row stands open.
     */
    readonly close: (id: string, stamp: string) => boolean;
    /**
     * One run's stamp, as `stamps` holds it; undefined for a run the store holds nothing of.
     */
    readonly stamp: (id: string) => string | undefined;
    /**
     * The run each of `cards` was started from, by the claim it holds (its `card_claims` row, `cards/<card>/claim`), as `find` reads
     * it: none for a card no run stands for. What the inbox reads where a card's run has finished and left the daemon's working set.
     */
    readonly fromCards: (cards: readonly string[]) => Run[];
    /** Whether the run's record is there. */
    readonly exists: (id: string) => boolean;
    /** Whether a new run may not take the id: a record, a person's file, an ask or a directory of the store already has it. */
    readonly taken: (id: string) => boolean;
    /**
     * Whether a person called the run off: cancelled it, pruned it, or holds it — or paused the whole store. `past`, a hold an approval
     * put, is looked past, and no other: a hold put again since, by its `at` or its gate, still says so.
     */
    readonly calledOff: (id: string, past?: Pick<Hold, 'at' | 'gate'>) => boolean;
    /**
     * Write down that a person cancelled the run (`nemia cancel`), and who did (`actor`, where the caller is known), and answer with the
     * time that stands: the first cancellation is kept, its actor with it.
     */
    readonly cancel: (id: string, actor?: Actor) => string;
    /**
     * Remove what the store keeps under the run's id, whether or not its record is there — the record, its claim while it names the run
     * and its asks, in one transaction; then the cancellation, the prune marker, the hold, the refresh ask, the labels, what was said
     * before a step was filed and the run's own directory, in that order — and answer with each row removed by its name (`runs/<id>`,
     * `runs/<id>/asks/<name>`, `cards/<card>/claim`, …) and each path, from `WF_ROOT`, a directory's with a trailing `/`. The files its
     * steps produced stay where they are with their rows where `fate` is `keep`, and go where it is not said; those an earlier delete kept
     * under the id stay whatever it says.
     */
    readonly forget: (id: string, fate?: ProductsFate) => string[];
    /**
     * The id of every run whose record file is in the store, read or not, sorted: what `nemia delete runs` keeps another run's
     * check logs by,
     * where `list` would leave out a record that does not read. None when there is no store.
     */
    readonly ids: () => string[];
    /** The run's files directory, the files its steps handed on: its path while it is a directory and no link; else undefined. */
    readonly filesAt: (id: string) => string | undefined;
    /**
     * Remove the run's files directory: null once it is gone, there before or not; else the first line of why it would not go. Its files'
     * rows then say `removed`.
     */
    readonly dropFiles: (id: string) => string | null;
    /**
     * Moves what is left in the run's folder of worktrees `within` into its files, at the time `at`, and removes the folder: the next
     * listing gives them rows.
     */
    readonly keepBeside: (id: string, within: string, at: string) => Beside;
    /** What was left beside the run's worktrees and is kept with its files; undefined where nothing is. */
    readonly keptBeside: (id: string) => Beside | undefined;
    /**
     * Write the prune marker a prune or the teardown puts on the run, whole over the one there; `undefined` takes the marker away. With a
     * `stamp`, only while the run's row is at it, in one transaction. Answers whether it wrote.
     */
    readonly prune: (id: string, marker: Pruned | undefined, stamp?: string) => boolean;
    /**
     * Write that the transcripts of the run's sessions are let go, before the first is removed, while its row is at `stamp`: whether it
     * wrote.
     */
    readonly letGo: (id: string, letGo: LetGo, stamp: string) => boolean;
    /** The prune marker as its file reads now, with no read of the record: undefined for a run with none. */
    readonly pruned: (id: string) => Pruned | undefined;
  };
  readonly asks: {
    /** The asks waiting beside the run. */
    readonly read: (id: string) => AsksRead;
    /** Every ask that carried a message, waiting or consumed. */
    readonly answers: (id: string) => RetryAsk[];
    /**
     * Write a person's ask, whole and exclusively, keyed by its kind, its step and its number: never over a file at its name, which is
     * answered as `written: false`, with why that file is no ask of its kind (`AskWritten`). An approval's `hold` is put in the same
     * transaction: both are written, or, where the run takes no hold, neither. With `unprune`, the run's pruned mark is taken
     * back in it too, only where the ask is written; without it, an ask of a run that carries the mark by then is not written.
     * With a `stamp`, only while the run's row is at it, read in the same transaction. One that `continues` a task whose transcript was let
     * go by then is not written.
     */
    readonly write: (id: string, ask: PersonRequest) => AskWritten;
    /** Where a person finds the ask `key` of the run: the key a message names for them to read. */
    readonly where: (id: string, key: AskKey) => string;
    /** What waits at the ask `key` of the run: an ask of its kind, a record that reads as none (a stray), or nothing. */
    readonly held: (id: string, key: AskKey) => AskHeld;
    /**
     * Set aside the record at the ask `key`, taken back by a person: moved into the run's `done/` as a spent ask is, at the first name
     * there no record holds, with `takenBack` written beside what it said — or, of a stray, beside its text kept whole under `stray` —
     * never deleted, never over a record in `done/`. Answers where it was set aside and whether it was a stray, or null where nothing was
     * at the key, spent since it was read. An approval's own hold (`Hold.gate`) is lifted in the same transaction, and no other.
     */
    readonly takeBack: (id: string, key: AskKey, takenBack: TakenBack) => { where: string; stray: boolean } | null;
    /**
     * Write a person's route for try `n` of the condition `step` (`nemia route`), whole over the one there: never spent, read on every
     * pass. Answers where a person finds it.
     */
    readonly route: (id: string, step: string, n: number, route: { route: string; at: string }) => string;
    /**
     * Write the condition `name` of the step `step` for its try `n` (`nemia condition`, a program), whole over the one there: never
     * spent, read on every pass, laid on the step's record while `n` is the try it is on. Answers it as kept, with when its status last
     * changed.
     */
    readonly condition: (id: string, written: Omit<ConditionWritten, 'transitionedAt'>) => ConditionWritten;
  };
  readonly holds: {
    /**
     * Lift the hold put at `at`, and only while it still stands: answers the moment it lifted, null when it is gone or a hold was put
     * since. From when to when it stood is kept beside the run (`Run.lifted`) in the same write, and given who lifts it (`actor`), its
     * `unheld` too, so the pass that reads the hold gone reads who took it.
     */
    readonly lift: (id: string, at: string, actor?: Actor) => string | null;
    /**
     * Hold the run until the runs `until` land, with a person's `why` and who they are (`by`) when given: the hold written, or null when
     * one already stands, which is kept.
     */
    readonly put: (id: string, until: readonly string[], said: Pick<Hold, 'why' | 'by' | 'actor'>) => Hold | null;
    /** Whether a hold's file is there, read as a hold or not: one that does not read still holds the run. */
    readonly stands: (id: string) => boolean;
  };
  readonly released: {
    /** Release the run's waiters, once: the release written, or null when one already stands, which is kept. */
    readonly put: (id: string, actor?: Actor) => Released | null;
  };
  readonly assignees: {
    /**
     * Put the run in someone's hand, with how long an ask may wait on them, who and why: the assignee written, or null when one already
     * stands, which is kept.
     */
    readonly put: (id: string, said: Omit<Assignee, 'at'>) => Assignee | null;
    /**
     * End the assignee put at `at`, and only while it still stands: false when it is gone or another was put since. Its receipt
     * (`unassigned`: how it ended, and who gave it back where known) is written first, so the pass that reads it gone reads how.
     */
    readonly end: (id: string, at: string, how: AssigneeEnd, actor?: Actor) => boolean;
    /** Whether an assignee's file is there, read as one or not. */
    readonly stands: (id: string) => boolean;
  };
  readonly said: {
    /**
     * Keep words said to the step `step` before it was filed, each a row of its own, so two said at once are both kept and in the order
     * taken: the words kept, with when and who said them (`actor`). Never edited, and removed with the run. Null, nothing kept, where the
     * store holds the task of the step's first try (`stepTaskId`), asked in the transaction that keeps them: its brief is written.
     */
    readonly put: (id: string, step: string, text: string, actor?: Actor) => SaidBefore | null;
  };
  readonly labels: {
    /**
     * Write a person's labels on the run, whole over the ones there, through a hidden file renamed over it: an empty map removes the file,
     * and the run reads as labelled by none. The caller has judged the map (`labelsRefusal`).
     */
    readonly put: (id: string, labels: Labels) => void;
    /** The labels a person put on the run, read alone off their record: `{}` where it has none, or the run is not held. */
    readonly of: (id: string) => Labels;
  };
  readonly refresh: {
    /**
     * Write down that a person asked the run to take the new revisions: the ask written, or null when one already stands, which is kept.
     */
    readonly put: (id: string) => { at: string } | null;
    /** Lift the ask, once the pass has taken the revisions it asked for: whether there was one. */
    readonly lift: (id: string) => boolean;
    /** Whether an ask's file is there, read as one or not. */
    readonly stands: (id: string) => boolean;
  };
  readonly duties: {
    /** The duties the programs of its factory hold of the run, in the order it froze them: none where it holds none. */
    readonly of: (id: string) => readonly RunDuty[];
    /**
     * Ask each duty of `phase` nobody was asked for yet, and write who holds each now by `holders`: the run's duties as they stand. Given
     * `stamp`, only while the run's row is at it, in one transaction, and null, nothing written, where it moved.
     */
    readonly ask: (id: string, phase: DutyPhase, holders: DutyHolders, stamp?: string) => readonly RunDuty[] | null;
    /**
     * Answer the duty `name` for the asking `tried`, as `writer`: judged where it is written (`dutyWriteRefusal`), in one transaction, so
     * nothing moves the duty between the two. Why it is refused, nothing written, or null, and the run's duties as they stand.
     */
    readonly answer: (
      id: string,
      name: string,
      by: { readonly writer: DutyWriter; readonly tried: number },
      answer: DutyAnswer,
    ) => { readonly refusal: DutyWriteRefusal | null; readonly duties: readonly RunDuty[] };
    /** Have every duty the run was asked for asked anew when its phase comes again, since the run goes on: its duties as they stand. */
    readonly reopen: (id: string) => readonly RunDuty[];
  };
  readonly events: {
    /**
     * Tell the lifecycle events `due` says of the run, in one transaction: `due` is asked what the run's row keeps of those told before
     * (null where it has none), and its lines go on the feed with the row it answers. The lines written, or null where none was: nothing
     * was due, or the run is gone.
     */
    readonly tell: (
      id: string,
      due: (told: RunTold | null) => { readonly told: RunTold; readonly lines: readonly RunLine[] },
    ) => FeedAppended | null;
  };
  readonly forgetting: {
    /**
     * Write down the engine's tasks `nemia delete runs` forgets of the run, before anything of it is removed: `nemia delete
     * runs`'s alone, whole over the
     * marker there, through a hidden file renamed over it. Throws what the filesystem throws.
     */
    readonly write: (id: string, taskIds: readonly string[]) => void;
    /** The task ids written down for the run, or undefined when no marker is there or it does not read as one. */
    readonly read: (id: string) => string[] | undefined;
    /** The runs a marker stands for, by id. None when there is none. */
    readonly list: () => string[];
    /**
     * Take the run's marker away, there or not: `nemia delete runs` once its tasks are forgotten, or the tick once it forgot
     * what had waited.
     */
    readonly lift: (id: string) => void;
    /** Where a person finds the run's marker: the path a message names for them to read or remove. */
    readonly where: (id: string) => string;
  };
};
