/**
 * A run's teardown: when an ended run gives back what it holds, and why it has not. When it is due (`teardownDueAt`), where it stands
 * (`teardownStanding`), where one duty of it stands (`teardownDuty`) and when the sweep looks again (`teardownLook`), each proved by
 * `contracts/run-teardown.contract.ts`; the duties Nemia holds itself (`DUTIES`); where a run's transcripts stand (`transcriptsLook`), a
 * clock of their own beside the folders'; what the feed is told of either (`foldersNews`); what a person reads of
 * each reason; and the teardown as it is served (`teardownOf`). Where a teardown stands is worked out at each look (`teardown.verb.ts`) and
 * kept on the run's row as what was observed, beside the run's result. Pure.
 */
import { bytesWords, NEVER_DAYS, type RunTeardown, type TeardownDuty as ServedDuty, type WorkLeft } from 'objects';
import type {
  TeardownDueAt,
  TeardownDuty,
  TeardownEnding,
  TeardownLook,
  TeardownNext,
  TeardownStanding,
  TeardownState,
  TeardownWork,
} from '../../contracts/run-teardown.contract.ts';
import { dutiesIn, dutyServed, type DutyTold, type RunDuty } from '../duty/index.ts';
import type { PruneFacts } from '../forget/prune/prune.ts';
import type { EndedRow, TeardownFound, TranscriptsFound } from '../runs/index.ts';
import { folderGoes, noticeUntil } from './retention.ts';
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

/**
 * When the sweep looks at a run again, over the looks its folders and its transcripts each ask for; null once both are done. Pure.
 * @param folders When its folders ask for a look, or null where they are done.
 * @param transcripts When its transcripts do, or null where they are done.
 */
export const teardownNext: TeardownNext = (folders, transcripts) => {
  if (folders === null) return transcripts;
  return transcripts === null || folders < transcripts ? folders : transcripts;
};

/** The duties Nemia holds itself: a run's worktrees, or the work folder of a folder run, and its sessions' transcripts. */
const DUTIES = {
  worktree: { holder: 'nemia', required: true },
  work: { holder: 'nemia', required: true },
  transcripts: { holder: 'nemia', required: true },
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
  succeeded: 'it succeeded',
  failed: 'it failed',
  cancelled: 'it was cancelled',
};

/** What a finished run leaves to go: the worktrees of a run of a repository, or the folder a folder run's steps worked in. */
export type LeftFolder = 'worktree' | 'work folder';

/**
 * What a person reads of a run that waits out its delay: when its folder goes, or that it does not, and how to have it gone now. Pure.
 * @param run The run's id, how it ended, and what it left.
 * @param dueAt When it is due, in milliseconds since the epoch, or null where its days are never.
 */
export const waitingWords = (
  run: { readonly id: string; readonly ending: TeardownEnding; readonly left: LeftFolder },
  dueAt: number | null,
) => {
  const { id, ending, left } = run;
  const unmerged = ending === 'succeeded' && left === 'worktree' ? ' and is not merged' : '';
  const now =
    left === 'worktree'
      ? `nemia prune ${id}${ending === 'cancelled' ? '' : ' --unmerged'} removes it now`
      : `nemia delete runs/${id} removes the run now`;
  return `${ENDED_WORDS[ending]}${unmerged}: its ${left} ${dueAt === null ? 'is kept with no date, its days being never' : `is removed after ${minuteOf(dueAt)}`}, and ${now}`;
};

/**
 * What a person reads of a run with nothing on disk that waits out its delay before its programs' duties are asked. Pure.
 * @param ending How it ended.
 * @param dueAt When it is due, in milliseconds since the epoch.
 */
export const dutiesWaitWords = (ending: TeardownEnding, dueAt: number | null) =>
  `${ENDED_WORDS[ending]}: its programs are ${dueAt === null ? 'not asked for its teardown, its days being never' : `asked for its teardown after ${minuteOf(dueAt)}`}`;

/**
 * What a person reads of a run a hold keeps, and how to let it go. Pure.
 * @param id The run's id.
 * @param left What it left.
 */
export const heldKeptWords = (id: string, left: LeftFolder) =>
  `it is held, and a held run keeps its ${left}: lift the hold with nemia hold ${id} --off`;

/**
 * What a person reads of a run the server's setting keeps, and how to let it go. Pure.
 * @param id The run's id.
 * @param left What it left.
 */
export const keepsWords = (id: string, left: LeftFolder) =>
  `this server keeps the ${left}s of every run (WF_KEEP_WORKTREES=1): unset it and restart the daemon, or remove this one with ${left === 'worktree' ? `nemia prune ${id} --unmerged` : `nemia delete runs/${id}`}`;

/** What a person reads of a run a later one was started after: what it left may still be read there. */
export const followedWords = 'a run started after it is not over, and may still read what it left';

/** The most transcripts' clocks go unlooked at: what no write says, a transcript a person removed or the server's days changed. */
const TRANSCRIPTS_AGAIN = 24 * 60 * 60_000;

/** How long what a run that ended before its folders had a clock left still stands once its going is announced. */
const NOTICE = 7 * 24 * 60 * 60_000;

/** A day, in milliseconds. */
const DAY = 24 * 60 * 60_000;

/** A clock of an ended run read: when what it is of goes, null for never, and whether that is to be announced now. */
type Goes = { readonly at: number | null; readonly announce: boolean };

/**
 * When what an ended run left goes, by its clock and the date the run was given, and whether to announce it now. Pure.
 * @param row The ended run's row.
 * @param days How long it is kept: what a run that succeeded leaves, and what any other does.
 * @param facts Whether it is on its base, whether its removal began, whether the run's date holds it, when it was announced and the time
 * now.
 */
export const goesOf = (
  row: Pick<EndedRow, 'cancelled' | 'outcome' | 'activeAt' | 'notBefore'>,
  days: { readonly succeeded: number; readonly failed: number },
  facts: {
    readonly merged: boolean;
    readonly begun: boolean;
    readonly dated: boolean;
    readonly announced: string | undefined;
    readonly now: number;
  },
) => {
  const { merged, begun, dated, announced, now } = facts;
  const ending = endingOf(row);
  if (!begun && !merged && (ending === 'succeeded' ? days.succeeded : days.failed) >= NEVER_DAYS)
    return { at: null, announce: false } satisfies Goes as Goes;
  const clockAt = teardownDueAt({
    begun,
    ending,
    merged,
    activeAt: row.activeAt,
    succeededMs: days.succeeded * DAY,
    failedMs: days.failed * DAY,
  });
  const saidAt = announced === undefined ? null : Date.parse(announced);
  const notBefore = dated && !begun ? noticeUntil({ notBefore: row.notBefore, saidAt, clockAt, now, noticeMs: NOTICE }) : null;
  return folderGoes({ clockAt, notBefore, now }) satisfies Goes as Goes;
};

/** The transcripts of `row` that are there and whose run was marked before they go: a removal cut short, finished at once. */
const goingOf = (row: EndedRow) => row.transcripts.some((t) => t.there && t.task !== null && (row.letGo?.tasks.includes(t.task) ?? false));

/** What transcripts take, by their rows: absent where none was measured. */
const bytesOf = (row: EndedRow) => {
  const sizes = row.transcripts.flatMap((t) => (t.there && t.size !== null ? [t.size] : []));
  return sizes.length === 0 ? {} : { bytes: sizes.reduce((sum, n) => sum + n, 0) };
};

/** What a look that leaves transcripts where they are carries on: what they take, and when their going was announced, said once. */
const carriedOf = (row: EndedRow) => {
  const announced = row.found?.transcripts?.announced;
  return { ...bytesOf(row), ...(announced === undefined ? {} : { announced }) };
};

/**
 * What is written of transcripts that are to go and that this sweep has no room for: left due, their notice kept. Pure.
 * @param row The ended run's row.
 * @param now The time now, in milliseconds since the epoch.
 */
export const transcriptsQueued = (row: EndedRow, now: number) =>
  ({ state: 'owed', reason: null, message: null, ...carriedOf(row), again: now }) satisfies TranscriptsFound as TranscriptsFound;

/** What is found of transcripts none of which is there: `gone` where the run is not marked so, before their time or after, else done. */
const transcriptsGone = (row: EndedRow, early: boolean) => {
  const covered = row.transcripts.every((t) => t.task === null || (row.letGo?.tasks.includes(t.task) ?? false));
  if (!covered) return { gone: early ? ('early' as const) : ('late' as const) };
  return {
    state: 'done',
    reason: null,
    message: row.letGo?.early ? 'they were gone before their time, removed by something other than Nemia' : null,
    ...(row.letGo === null ? {} : { bytes: row.letGo.bytes }),
    again: null,
  } satisfies TranscriptsFound as TranscriptsFound;
};

/** Whether what was found of transcripts is a removal that failed, to be tried again only after `now`. */
const triedLater = ({ failures, again }: TranscriptsFound, now: number) => failures !== undefined && again !== null && again > now;

/**
 * Where transcripts that are there stand: a removal that began (`begun`) waits for nothing; one that has not waits for the run to settle.
 */
const transcriptsStood = (
  row: EndedRow,
  { begun, due, keeps, followed }: { readonly begun: boolean; readonly due: boolean; readonly keeps: boolean; readonly followed: boolean },
) =>
  teardownStanding({
    stands: true,
    duties: 'none',
    due,
    settled: begun || (row.closed && !followed),
    held: row.held && !begun,
    keeps: keeps && !begun,
    locked: false,
    inUse: false,
    work: 'saved',
    failed: false,
  });

/** Why transcripts are still kept, in words: until `at`, null for never, or until the run, or one that follows it, settles. */
const transcriptsWords = (reason: TeardownFound['reason'], at: number | null, followed: boolean) => {
  if (reason === 'NotDue')
    return at === null ? 'they are kept with no date, their days being never' : `they are removed after ${minuteOf(at)}`;
  if (reason !== 'NotSettled') return null;
  return followed ? followedWords : 'something of the run is still to settle';
};

/**
 * Where the transcripts of an ended run stand, off its row alone: `none` where it has none, `go` where they are to be removed now,
 * `gone` where they are gone and the run is not marked so, else what is written of them. Pure.
 * @param row The ended run's row.
 * @param sweep How long they are kept, whether the store keeps what runs leave, whether a later run still follows it, and the time now.
 */
export const transcriptsLook = (
  row: EndedRow,
  sweep: { readonly days: number; readonly keeps: boolean; readonly followed: boolean; readonly now: number },
) => {
  const before = row.found?.transcripts;
  const { now } = sweep;
  if (row.transcripts.length === 0) return 'none' as const;
  const begun = goingOf(row);
  const { at, announce } = goesOf(
    row,
    { succeeded: sweep.days, failed: sweep.days },
    { merged: false, begun, dated: true, announced: before?.announced, now },
  );
  if (!row.transcripts.some((t) => t.there)) return transcriptsGone(row, at === null || at > now);
  if (before !== undefined && triedLater(before, now)) return before;
  const stood = transcriptsStood(row, { begun, due: at !== null && at <= now, keeps: sweep.keeps, followed: sweep.followed });
  if (stood.state === 'owed') return 'go' as const;
  const waits = stood.reason === 'NotDue';
  const announced = before?.announced ?? (announce && waits ? new Date(now).toISOString() : undefined);
  return {
    ...stood,
    message: transcriptsWords(stood.reason, at, sweep.followed),
    ...(waits && at !== null ? { dueAt: new Date(at).toISOString() } : {}),
    ...bytesOf(row),
    ...(announced === undefined ? {} : { announced }),
    again: teardownLook({
      state: stood.state,
      dueAt: at ?? now,
      now,
      againMs: waits ? TRANSCRIPTS_AGAIN : TEARDOWN_AGAIN,
      retryMs: TEARDOWN_RETRY,
      dutyAt: null,
    }),
  } satisfies TranscriptsFound as TranscriptsFound;
};

/**
 * What is written of transcripts whose removal was tried and that are not all gone: kept until another run's task lets go of the session
 * it shares, or, where one did not go, tried again after a wait. Pure.
 * @param row The ended run's row, as it was before the removal.
 * @param left Why those that stay do: whether all of them are another task's still, and the words.
 * @param now The time now, in milliseconds since the epoch.
 */
export const transcriptsStay = (row: EndedRow, left: { readonly shared: boolean; readonly message: string }, now: number) => {
  if (left.shared)
    return {
      state: 'kept',
      reason: 'InUse',
      message: left.message,
      ...carriedOf(row),
      again: now + TRANSCRIPTS_AGAIN,
    } satisfies TranscriptsFound as TranscriptsFound;
  const failures = (row.found?.transcripts?.failures ?? 0) + 1;
  const again = now + teardownRetry(failures);
  return {
    state: 'owed',
    reason: 'RemoveFailed',
    message: left.message,
    failures,
    ...carriedOf(row),
    again,
  } satisfies TranscriptsFound as TranscriptsFound;
};

/** Whether the folders of a run are gone, as a look found it: nothing is left on disk, whatever is still owed. */
const foldersDone = (found: TeardownFound | null) => found !== null && (found.state === 'done' || found.reason === 'DutyOwed');

/** One line for the feed of what a look found: that a run's folders or transcripts are to go, or went. */
type FolderNews = { readonly reason: 'FoldersDue' | 'FoldersGone'; readonly note: string };

/**
 * What the feed is told of a run's work folder and transcripts once a look is written: each announced now, and each gone now by Nemia's
 * own removal, with its size. Said again for nothing already told, so a restart between a removal and its line still says it. Pure.
 * @param row The run's row before the look is written.
 * @param found What the look found.
 */
export const foldersNews = (row: EndedRow, found: TeardownFound) => {
  const news: FolderNews[] = [];
  const goes = (what: string, clock: string, part: { readonly bytes?: number; readonly dueAt?: string }) =>
    `${row.id}: its ${what}${part.bytes === undefined ? '' : `, ${bytesWords(part.bytes)},`} ${what === 'transcripts' ? 'are' : 'is'} removed after ${part.dueAt === undefined ? 'a week' : minuteOf(Date.parse(part.dueAt))}; nemia retention ${row.factory} ${clock} never keeps it`;
  const went = (what: string, bytes: number) => `${row.id}: its ${what} went, ${bytesWords(bytes)}`;
  if (found.announced !== undefined && row.found?.announced === undefined)
    news.push({
      reason: 'FoldersDue',
      note: goes('work folder', endingOf(row) === 'succeeded' ? '--succeeded-days' : '--failed-days', found),
    });
  if (row.work !== null && foldersDone(found) && !foldersDone(row.found))
    news.push({ reason: 'FoldersGone', note: went('work folder', row.work.bytes) });
  const [was, is] = [row.found?.transcripts, found.transcripts];
  if (is?.announced !== undefined && was?.announced === undefined)
    news.push({ reason: 'FoldersDue', note: goes('transcripts', '--transcripts-days', is) });
  if (
    is?.state === 'done' &&
    was?.state !== 'done' &&
    row.letGo !== null &&
    row.letGo.bytes > 0 &&
    Date.parse(row.letGo.at) >= row.activeAt
  )
    news.push({ reason: 'FoldersGone', note: went('transcripts', row.letGo.bytes) });
  return news;
};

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
 * Its duties are Nemia's own — the folder its steps worked in, its transcripts — and then those its factory's programs hold. The worktree
 * is gone once a program's duty is all that is left. Pure.
 * @param run Whether the run has ended, which folder of its own its steps work in, where they do, what the last look found of it, and its
 * duties.
 * @param told What the programs' duties are told against.
 */
export const teardownOf = (
  run: {
    readonly ended: boolean;
    readonly left: 'worktree' | 'work' | null;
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
  const own = (
    name: keyof typeof DUTIES,
    at: {
      readonly state: TeardownState;
      readonly done: boolean;
      readonly failed: boolean;
      readonly message: string | null;
      readonly dueAt?: string | undefined;
    },
  ) =>
    ({
      name,
      ...DUTIES[name],
      ...teardownDuty({ teardown: at.state, done: at.done, failed: at.failed }),
      message: at.message,
      ...(at.dueAt === undefined ? {} : { dueAt: at.dueAt }),
    }) satisfies ServedDuty;
  const folder =
    run.left === null
      ? []
      : [own(run.left, { state, done: state === 'done' || reason === 'DutyOwed', failed, message: failed ? message : null, dueAt })];
  const kept = run.found?.transcripts;
  const transcripts =
    kept === undefined ? [] : [own('transcripts', { ...kept, done: kept.state === 'done', failed: kept.reason === 'RemoveFailed' })];
  const duties = [...folder, ...transcripts, ...dutiesIn(run, 'teardown').map((duty) => dutyServed(duty, told))];
  return { state, reason, at, dueAt: dueAt ?? null, message, duties } satisfies RunTeardown;
};

/**
 * What a step left, with the day its work folder goes laid on it, where the run's teardown has that day.
 * @param step What a step left, as its rows say.
 * @param teardown The run's teardown as served, null for a run not over.
 */
export const leftGoing = <S extends { readonly workLeft?: WorkLeft }>(step: S, teardown: RunTeardown | null) => {
  const goesAt = teardown?.duties.find((duty) => duty.holder === 'nemia' && duty.name === 'work')?.dueAt ?? null;
  return step.workLeft === undefined || goesAt === null ? step : { ...step, workLeft: { ...step.workLeft, goesAt } };
};
