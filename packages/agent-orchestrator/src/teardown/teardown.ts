/**
 * A run's teardown: when an ended run gives back what it holds, and why it has not. When it is due (`teardownDueAt`), where it stands
 * (`teardownStanding`), where one duty of it stands (`teardownDuty`) and when the sweep looks again (`teardownLook`), each proved by
 * `contracts/run-teardown.contract.ts`; the duties Nemia holds itself (`DUTIES`): the worktree, the one there is; what a person reads of
 * each reason; and the teardown as it is served (`teardownOf`). Where a teardown stands is worked out at each look (`teardown.verb.ts`) and
 * kept on the run's row as what was observed, beside the run's result. Pure.
 */
import type { RunTeardown, TeardownDuty as ServedDuty } from 'objects';
import type {
  TeardownDueAt,
  TeardownDuty,
  TeardownEnding,
  TeardownLook,
  TeardownStanding,
  TeardownWork,
} from '../../contracts/run-teardown.contract.ts';
import { dutiesIn, dutyServed, type DutyTold, type RunDuty } from '../duty/index.ts';
import type { PruneFacts } from '../forget/prune/prune.ts';
import type { EndedRow, TeardownFound } from '../runs/index.ts';
import { retryDelay } from '../workqueue/workqueue.ts';

/**
 * When an ended run is due: at once where it succeeded and is merged or its worktrees were taken back once, else after its delay. Pure.
 * @param facts How the run ended, whether it is merged, whether its teardown began, its last activity and the two delays.
 */
export const teardownDueAt: TeardownDueAt = (facts) => {
  if (facts.begun || (facts.ending === 'succeeded' && facts.merged)) return facts.activeAt;
  return facts.activeAt + (facts.ending === 'succeeded' ? facts.succeededMs : facts.failedMs);
};

/**
 * Where an ended run's teardown stands, and why: a person's hold before the clock, the clock before what is read of the worktree. Pure.
 * @param f What was read of the run, its row and what it holds on disk.
 */
export const teardownStanding: TeardownStanding = (f) => {
  if (!f.stands && f.duties === 'none') return { state: 'done', reason: null };
  if (f.held) return { state: 'kept', reason: 'Held' };
  if (f.keeps) return { state: 'kept', reason: 'KeepWorktrees' };
  if (!f.due) return { state: 'waiting', reason: 'NotDue' };
  if (!f.settled) return { state: 'waiting', reason: 'NotSettled' };
  if (!f.stands) return { state: 'owed', reason: 'DutyOwed' };
  if (f.locked) return { state: 'kept', reason: 'Locked' };
  if (f.inUse) return { state: 'kept', reason: 'InUse' };
  if (f.work !== 'saved') return { state: 'kept', reason: f.work === 'unread' ? 'Unread' : 'Unsaved' };
  if (f.duties === 'holding') return { state: 'owed', reason: 'DutyAsked' };
  return { state: 'owed', reason: f.failed ? 'RemoveFailed' : null };
};

/**
 * Where one duty of a teardown stands, and why. Pure.
 * @param facts Where the teardown stands, whether the duty is done, and whether its last attempt failed.
 * @public
 */
export const teardownDuty: TeardownDuty = (facts) => {
  if (facts.done) return { state: 'done', reason: null };
  if (facts.teardown === 'waiting' || facts.teardown === 'kept') return { state: 'pending', reason: 'NotAsked' };
  return facts.failed ? { state: 'failed', reason: 'Failed' } : { state: 'pending', reason: 'Asked' };
};

/**
 * When the sweep looks at a run again, in milliseconds since the epoch, or null once its teardown is done. Pure.
 * @param facts Where the teardown stands, when it is due, the time now, the backstop, and the wait its failures call for.
 */
export const teardownLook: TeardownLook = (facts) => {
  if (facts.state === 'done') return null;
  const backstop = facts.now + facts.againMs;
  if (facts.state === 'owed') {
    if (facts.dutyAt === null) return facts.now + facts.retryMs;
    return facts.dutyAt > facts.now && facts.dutyAt < backstop ? facts.dutyAt : backstop;
  }
  return facts.state === 'waiting' && facts.dueAt > facts.now && facts.dueAt < backstop ? facts.dueAt : backstop;
};

/** The duties of a run that made worktrees: who holds each, and whether the teardown needs it. */
const DUTIES = {
  worktree: { holder: 'nemia', required: true },
} as const satisfies Record<string, Pick<ServedDuty, 'holder' | 'required'>>;

/** The longest the sweep goes without looking at a run it left: what no write says, a merge on the base or a worktree a person cleaned. */
export const TEARDOWN_AGAIN = 10 * 60_000;

/** The wait after a first failed removal, doubled for each failure after it. */
const TEARDOWN_RETRY = 30_000;

/**
 * How long a run waits after `failures` removals that failed in a row. Pure.
 * @param failures How many failed, the last one among them; none counts as one.
 */
export const teardownRetry = (failures: number) => retryDelay(Math.max(0, failures - 1), TEARDOWN_RETRY, TEARDOWN_AGAIN);

/**
 * How a run ended, as its row says it: a run whose work succeeded and that nobody decided succeeded. Pure.
 * @param row The ended run's row.
 */
export const endingOf = (row: Pick<EndedRow, 'cancelled' | 'outcome'>) => {
  const ending: TeardownEnding = row.cancelled
    ? 'cancelled'
    : row.outcome === 'succeeded' || row.outcome === 'undecided'
      ? 'succeeded'
      : 'failed';
  return ending;
};

/**
 * What a prune's judgement says of what keeps a worktree: whether something of the run is still to settle, whether one is locked, and
 * whether its work is saved. A hand-off still owed is something to settle, unless what it is to commit is there, unsaved. A judgement that
 * got no further than the place not answering read nothing. Pure.
 * @param facts The facts of the judgement, or undefined where the place did not answer.
 */
export const readOfFacts = (facts: PruneFacts | undefined) => {
  if (facts === undefined) return { settled: true, locked: false, work: 'unread' as TeardownWork };
  const unread = facts.worktrees.some((w) => w.unread === true);
  const unsaved = facts.worktrees.some((w) => w.offBranch !== undefined || (w.changes?.length ?? 0) > 0);
  const work: TeardownWork = unread ? 'unread' : unsaved ? 'unsaved' : 'saved';
  return {
    settled:
      facts.decided !== undefined && facts.decided !== 'running' && facts.held === null && (facts.owed.length === 0 || work === 'unsaved'),
    locked: facts.worktrees.some((w) => w.heldBy !== undefined),
    work,
  };
};

/** A moment as a person reads it, to the minute. */
const minuteOf = (ms: number) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/** How a run that waits out its delay ended, as its words say it. */
const ENDED_WORDS: Readonly<Record<TeardownEnding, string>> = {
  succeeded: 'it succeeded and is not merged',
  failed: 'it failed',
  cancelled: 'it was cancelled',
};

/**
 * What a person reads of a run that waits out its delay: when its worktree goes, and how to have it gone now. Pure.
 * @param id The run's id.
 * @param ending How it ended.
 * @param dueAt When it is due, in milliseconds since the epoch.
 */
export const waitingWords = (id: string, ending: TeardownEnding, dueAt: number) =>
  `${ENDED_WORDS[ending]}: its worktree is removed after ${minuteOf(dueAt)}, and nemia prune ${id}${ending === 'cancelled' ? '' : ' --unmerged'} removes it now`;

/**
 * What a person reads of a run with nothing on disk that waits out its delay before its programs' duties are asked. Pure.
 * @param ending How it ended.
 * @param dueAt When it is due, in milliseconds since the epoch.
 */
export const dutiesWaitWords = (ending: TeardownEnding, dueAt: number) =>
  `${ENDED_WORDS[ending]}: its programs are asked for its teardown after ${minuteOf(dueAt)}`;

/**
 * What a person reads of a run a hold keeps, and how to let it go. Pure.
 * @param id The run's id.
 */
export const heldKeptWords = (id: string) => `it is held, and a held run keeps its worktree: lift the hold with nemia hold ${id} --off`;

/**
 * What a person reads of a run the server's setting keeps, and how to let it go. Pure.
 * @param id The run's id.
 */
export const keepsWords = (id: string) =>
  `this server keeps the worktrees of every run (WF_KEEP_WORKTREES=1): unset it and restart the daemon, or remove this one with nemia prune ${id} --unmerged`;

/**
 * What a person reads of files found beside a removed worktree, kept with the run's files: how many and where; null where there are none.
 * Pure.
 * @param id The run's id.
 * @param beside How many entries were kept and the folder that holds them, or undefined where there is none.
 */
export const besideWords = (id: string, beside: { readonly entries: number; readonly at: string } | undefined) =>
  beside === undefined || beside.entries === 0
    ? null
    : `${beside.entries} ${beside.entries === 1 ? 'entry' : 'entries'} left beside its worktree ${beside.entries === 1 ? 'is' : 'are'} kept in ${beside.at}: nemia prune ${id} --artifacts removes them with its files`;

/**
 * What a look found, as the run's row keeps it: since the time the last look found the same, where it did. Pure.
 * @param before What the last look found, or null.
 * @param now The time of this look, in milliseconds since the epoch.
 * @param found Where the teardown stands, why, its words, and what is counted beside it.
 */
export const foundAt = (before: TeardownFound | null, now: number, found: Omit<TeardownFound, 'at'>) => {
  const same = before !== null && before.state === found.state && before.reason === found.reason && before.message === found.message;
  return { ...found, at: same ? before.at : new Date(now).toISOString() } satisfies TeardownFound;
};

/**
 * A run's teardown as it is served, off its rows alone: null while the run has not ended, and waiting where no sweep has looked at it yet.
 * Its duties are Nemia's own, for a run that makes worktrees, and then those its factory's programs hold. The worktree is gone once a
 * program's duty is all that is left. Pure.
 * @param run Whether the run has ended, whether it makes worktrees, what the last look found of it, and its duties.
 * @param told What the programs' duties are told against.
 */
export const teardownOf = (
  run: {
    readonly ended: boolean;
    readonly cuts: boolean;
    readonly found: TeardownFound | null;
    readonly duties?: readonly RunDuty[] | undefined;
  },
  told: DutyTold,
) => {
  if (!run.ended) return null;
  const { state, reason, at, message, dueAt } = run.found ?? {
    state: 'waiting' as const,
    reason: 'NotSettled' as const,
    at: null,
    message: 'it has just ended, and the daemon has not looked at it yet',
    dueAt: undefined,
  };
  const failed = reason === 'RemoveFailed';
  const own = !run.cuts
    ? []
    : Object.entries(DUTIES).map(([name, duty]) => ({
        name,
        ...duty,
        ...teardownDuty({ teardown: state, done: state === 'done' || reason === 'DutyOwed', failed }),
        message: failed ? message : null,
      }));
  const duties = [...own, ...dutiesIn(run, 'teardown').map((duty) => dutyServed(duty, told))];
  return { state, reason, at, dueAt: dueAt ?? null, message, duties } satisfies RunTeardown;
};
