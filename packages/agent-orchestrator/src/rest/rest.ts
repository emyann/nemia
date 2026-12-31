/**
 * A run at rest: one whose pass would read the same things and decide the same nothing until one of its inputs changes — the pure half of
 * the runs the daemon answers from memory. What makes a run at rest (`atRest`), which task ids name a run on the engine's
 * feed (`evictedBy`). Whether its result branches still stand where it saw them is
 * `tipsSeen`'s, as a full pass asks it.
 *
 * The memo is a cache of a pure function, never a source of truth: a pass answers a run at rest from it only while the run's inputs are as
 * they were when a pass last judged it — its record and every file a person keeps beside it (the Run door's stamps), each of its
 * tasks' journals (the engine's feed), and its result branches' tips — and a restarted daemon starts with none, and reads and judges every
 * run afresh. While a run's stamp holds, the memo answers it from the run it read, and its record is not read again until the stamp moves.
 * Nothing is written for it, and no verb, `nemia get runs` or the api reads it. Pure: it reads no disk, spawns nothing and imports no
 * runtime.
 */
import type { Run } from '../record/record.ts';
import { holdOf } from '../wait-point/wait-point.ts';
import type { RunPart } from '../../contracts/run-write.contract.ts';
import type { Assessment } from '../tick/assess.ts';
import type { Informed } from '../../contracts/informed.contract.ts';
import type { AskWaitKeepsOut, HoldKeepsOut } from '../../contracts/rest-hold.contract.ts';

/**
 * What one pass of a run read and did, as `advance` knows it once it has decided — every fact that says the next pass, with the same
 * inputs, would decide the same and do nothing.
 */
export type RestFacts = {
  run: Pick<Run, 'stepsFiles' | 'pruned' | 'hold' | 'assignee' | 'cancelledAt'>;
  status: Assessment['status'];
  /** What the pass found due: a step to file, a check, a try, or a round. */
  due: Pick<Assessment, 'ready' | 'omit' | 'check' | 'retry' | 'round'>;
  /** Whether the engine had settled every task of the run the pass read. A task at work, or waiting for a word, moves on its own. */
  settled: boolean;
  /** What the pass did: filed, checked, tried or looped anything, or wrote the record. */
  acted: boolean;
  /** Its notes, which `nemia up` prints on every pass that has them. */
  notes: readonly string[];
  /**
   * Steps whose hand-off is still due (`handOffOwed`): one git refused is tried again on the next pass, with no note. Never one whose
   * workspace is gone, which nothing hands off from: whether a workspace is on disk is read by the pass and not watched by the memo, since
   * nothing but a filing, which writes the record, makes a step's workspace again.
   */
  handOffDue: readonly string[];
  /** The runs it waits on (`waitsOf`): whether they succeeded is theirs. */
  waiting: readonly unknown[];
  /** Whether it counts against the cap on runs in flight, or the cap holds it: both read other runs. */
  inFlight: boolean;
  held: boolean;
  /** Whether a step waits at its gate with a wait it asks still open: whether that work succeeds is theirs. */
  openWait: boolean;
  /** Whether a join of the run waits on its parts (`openJoins`, none of a run called off): whether they end is theirs. */
  openJoin: boolean;
};

/**
 * Whether a run is at rest after the pass that read `f`: it is not `running` — it succeeded, failed, was cancelled, or stopped on a
 * person, at a gate or on a question — or it is pruned; its steps are frozen on its record (a record without them reads its folder,
 * which is not an input the memo watches); every task it has is settled; nothing is due and nothing was done; it has no notes; and
 * nothing it was judged by is another run's — no hold on a run nobody cancelled (`holdKeepsOut`), no run
 * waited on, no join open, no slot — nor the clock's: no assignee on a run nobody cancelled, whose time runs out with no input the memo
 * watches. Pure.
 * @param f What the pass read of the run.
 */
export const atRest = (f: RestFacts) => restBlockers(f).length === 0;

/**
 * Whether a person's hold keeps a run out of rest (`rest-hold.contract.ts`): the pass of a held run reads the runs the hold names to lift
 * it, which no input the memo watches says; a cancelled run's pass reads none of them (`liftHold` returns at once, `waitedOn` names no
 * run), so its hold keeps it out of nothing. Pure.
 * @param run Whether the run is held, and whether it was cancelled.
 * @public
 */
export const holdKeepsOut: HoldKeepsOut = (run) => run.held && !run.cancelled;

/**
 * Whether a wait a step asks at its gate keeps a run out of rest: the pass of such a run reads the work it waits on, to say where it
 * stands, which no input the memo watches says. Pure.
 * @param run Whether a step waits at its gate with a wait open, and whether the run was cancelled.
 * @public
 */
export const askWaitKeepsOut: AskWaitKeepsOut = (run) => run.openWait && !run.cancelled;

/**
 * The files a person keeps beside a run that keep it out of the memo while it is not called off: a hold, whose runs succeed on their own,
 * and an assignee, who lapses with time. Pure.
 * @param run The run's record: its hold, its assignee and whether it was called off.
 */
const personFilesOut = (run: RestFacts['run']) => [
  ...(holdKeepsOut({ held: holdOf(run) !== undefined, cancelled: Boolean(run.cancelledAt) }) ? ['hold'] : []),
  ...(run.assignee && !run.cancelledAt ? ['assignee'] : []),
];

/**
 * Each clause of `atRest` that keeps a run out of the memo, by the name of the fact it reads (`status`, `due.retry`, `handOffDue`, …):
 * none for a run at rest. What the tick's check of its memo names when a full pass finds a run not at rest, and what a count of a store's
 * runs by clause is made of. Pure.
 * @param f What the pass read of the run.
 */
export function restBlockers(f: RestFacts) {
  const out: string[] = [];
  if (f.status === 'running' && !f.run.pruned) out.push('status');
  if (f.run.stepsFiles === undefined) out.push('workflow');
  out.push(...personFilesOut(f.run));
  if (!f.settled) out.push('settled');
  if (f.acted) out.push('acted');
  for (const key of ['ready', 'omit', 'check', 'retry', 'round'] as const) if (f.due[key].length) out.push(`due.${key}`);
  if (f.notes.length) out.push('notes');
  if (f.handOffDue.length) out.push('handOffDue');
  if (f.waiting.length) out.push('waiting');
  if (f.inFlight) out.push('inFlight');
  if (f.held) out.push('held');
  if (askWaitKeepsOut({ openWait: f.openWait, cancelled: Boolean(f.run.cancelledAt) })) out.push('ask');
  if (f.openJoin) out.push('join');
  return out;
}

/**
 * The runs among `ids` whose tasks the engine's feed names: a task's id is its run's id and a dash, then the step (`stepTaskId`,
 * `checkTaskId`), so every id a run's task could have — a try, a check, one a pass filed and died before writing down — starts with it.
 * Each prefix of the task id that ends before a dash is looked up, so a run whose id is a prefix of another's (`a-b`, `a-b-c`) is evicted
 * by that one's tasks too: more work, never less. Pure.
 * @param taskIds The task ids the feed names.
 * @param ids The ids of the runs held.
 */
export function evictedBy(taskIds: Iterable<string>, ids: ReadonlySet<string>) {
  const out = new Set<string>();
  for (const taskId of taskIds) {
    for (let at = taskId.indexOf('-'); at > 0; at = taskId.indexOf('-', at + 1)) {
      const id = taskId.slice(0, at);
      if (ids.has(id)) out.add(id);
    }
  }
  return out;
}

/**
 * Whether the informer serves a kept judgement of a run or judges the run again (`informed.contract.ts`): served while the run's stamp, its
 * tasks' feed, its branch tips and its factory's programs hold, across passes for a run at rest and within the pass that judged it for one
 * still moving. Pure.
 */
export const informedOf: Informed = ({ stampHeld, quiet, tipsHeld, programsHeld, atRest, samePass, wants, holds }) =>
  stampHeld && quiet && tipsHeld && programsHeld && (atRest || samePass) && (holds === 'judgement' || (wants === 'summary' && atRest))
    ? 'serve'
    : 'judge';

/**
 * How an input of a run's judgement is watched: `stamp`, a record of the run in the keyspace, stamped by its revision (`stamps`, the Run
 * door);
 * `feed`, a task's journal, by its line on the engine's feed (`followedFeed`); `tips`, a branch's tip as git reads it
 * (`BranchReader.heads`); `programs`, where the programs of the run's factory stand, read again before a run judged on them is served
 * (`programsStanding`); `request`, read again on every request and never kept (`diskPartsOf`, object/run.verb.ts).
 */
export type Watch = 'stamp' | 'feed' | 'tips' | 'programs' | 'request';

/**
 * Every input a run's judgement and its listed object are read on, each with what watches it (`Watch`): the one list the store's stamp,
 * the informer (`informerRead`) and the parts read on every request (`diskPartsOf`) are held to. An input read and not named here is
 * what `WF_VERIFY_REST=1` refuses: name it here, with its watch, and give it to the one that watches it.
 */
export const RUN_INPUTS = {
  record: 'stamp',
  cancelled: 'stamp',
  pruned: 'stamp',
  letGo: 'stamp',
  hold: 'stamp',
  unheld: 'stamp',
  lifted: 'stamp',
  assignee: 'stamp',
  unassigned: 'stamp',
  labels: 'stamp',
  said: 'stamp',
  refresh: 'stamp',
  released: 'stamp',
  asks: 'stamp',
  duties: 'stamp',
  journals: 'feed',
  tips: 'tips',
  programs: 'programs',
  onDisk: 'request',
  setup: 'request',
  teardown: 'request',
  owes: 'request',
  warning: 'request',
  files: 'request',
  storage: 'request',
  holders: 'request',
} as const satisfies Record<string, Watch>;

/** An input of a run's judgement, by its name in `RUN_INPUTS`. */
type RunInput = keyof typeof RUN_INPUTS;

/** The inputs `RUN_INPUTS` says `watch` watches. */
export type InputsWatchedBy<W extends Watch> = { [K in RunInput]: (typeof RUN_INPUTS)[K] extends W ? K : never }[RunInput];

/**
 * The part of a run's row each stamped input is written as: its record, its asks, its programs' duties and each marker a person keeps
 * beside it. The store's stamp moves when the write of that part does (`runWriteMoves`), so a marker written or removed moves its run's
 * stamp.
 */
export const STAMPED_PARTS: Readonly<Record<InputsWatchedBy<'stamp'>, RunPart>> = {
  record: 'record',
  cancelled: 'cancelled',
  pruned: 'pruned',
  letGo: 'letGo',
  hold: 'hold',
  unheld: 'unheld',
  lifted: 'lifted',
  assignee: 'assignee',
  unassigned: 'unassigned',
  labels: 'labels',
  said: 'said',
  refresh: 'refresh',
  released: 'released',
  asks: 'ask',
  duties: 'duty',
};
