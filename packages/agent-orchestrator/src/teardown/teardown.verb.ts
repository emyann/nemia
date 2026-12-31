/**
 * The teardown sweep: an ended run gives back its worktrees once it is due, and its row says where that stands (`teardownOnce`, one
 * sweep; `teardown`, the loop the daemon forks). It reads the rows that are due for a look and no others (`runs.teardownDue`), judges and
 * removes as `nemia prune` does (`judging`, `freedByRepo`), and is the one writer of what a run's teardown is found at (`runs.looked`). A
 * verb: it keeps nothing in memory of a teardown, so a daemon restarted in the middle of one finds the run marked pruned with its folder
 * still standing, due at once, and finishes it. It touches no cgroup: a run is judged once every task of it is settled, after each
 * session's end has been read. Once a run is owed, the duties its factory's programs hold in its teardown are asked, one transaction
 * guarded by the stamp it was judged at, and its worktree waits for them, a while at most (`WF_TEARDOWN_DUTY_HOURS`). Beside it, in the
 * same loop and for a reason of their own: the processes a run left are ended when the run is over (`endLeftBehind`), and a resting run's
 * dependencies cleared after an hour, ended or not (`clearIdleDeps`).
 */
import { toGoCounted, toGoOf } from './to-go.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Clock, type Duration, Effect, Exit, type PubSub } from 'effect';
import { NEVER_DAYS, type TeardownReason } from 'objects';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { clearIdleDeps, freshDepsMemory } from '../forget/prune/deps.verb.ts';
import { freedBytes } from '../forget/prune/freed.store.ts';
import { endLeftBehind, LEFT_GRACE } from '../forget/prune/left-behind.verb.ts';
import { dutyAt, dutyWords, heldNow, isLate, isOwed, teardownOwes, type DutyHolders, type DutyTold } from '../duty/index.ts';
import { dutyTelling } from '../duty/duty.verb.ts';
import { dutyHoldersAt } from '../program/program.verb.ts';
import { freedLine, heldWords, leftLines, pruneLines, type Answered, type Pruning } from '../forget/prune/prune.ts';
import { folderUnsettled, forgetGone, freedByRepo, judging, sized, type Judged, type Ready } from '../forget/prune/prune.verb.ts';
import { paced, whyOf } from '../pace/paced.verb.ts';
import { RunId } from '../record/record.model.ts';
import type { EndedRow, TeardownFound, TeardownLooked, TranscriptsFound } from '../runs/index.ts';
import { workFoldersOf, workStands } from '../store-files/paths.store.ts';
import { worktreesThere } from '../store-files/run-files.store.ts';
import { foldersTold, transcriptsSwept, workFolderRemoved } from './folders.verb.ts';
import { retentionOf, type Retention } from './retention.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { standingLive } from '../standing/standing.verb.ts';
import {
  besideWords,
  dutiesWaitWords,
  endingOf,
  foundAt,
  heldKeptWords,
  keepsWords,
  readOfFacts,
  TEARDOWN_AGAIN,
  followedWords,
  goesOf,
  teardownLook,
  teardownNext,
  teardownRetry,
  teardownStanding,
  waitingWords,
} from './teardown.ts';

/** The sweep's backstop: how long after one the next starts, where no run ends before. */
const TEARDOWN_EVERY: Duration.Input = '5 seconds';

/** The most runs one sweep asks the place about, and so removes the worktrees of. */
export const TEARDOWN_A_SWEEP = 4;

/** The most rows one sweep reads: those with nothing on disk are settled together. */
const ROWS_A_SWEEP = 1000;

/** An hour, in milliseconds. */
const HOUR = 60 * 60 * 1000;

/** The reasons a person must act on, said once in the daemon's log while their words stand. */
const WARNED: ReadonlySet<TeardownReason> = new Set(['Locked', 'InUse', 'Unread', 'Unsaved', 'RemoveFailed']);

/** What a sweep reads once for every run it looks at. */
type Sweep = {
  readonly now: number;
  readonly keeps: boolean;
  /** How long each clock keeps a thing in a factory. */
  readonly retentionIn: (factory: string) => Retention;
  /** The folder runs whose work folder is on disk, or was being removed. */
  readonly works: ReadonlySet<string>;
  /** The folder runs a program's duty is asked of whose work folder this server keeps: theirs is looked at again. */
  readonly answers: ReadonlySet<string>;
  /** The runs a run that is not over was started after. */
  readonly followed: ReadonlySet<string>;
  /** What this sweep found of the transcripts of each run that has any. */
  readonly transcripts: ReadonlyMap<string, TranscriptsFound>;
  /** The longest a worktree waits for a program's duty, in milliseconds. */
  readonly mostMs: number;
  /** What the duties of a run are told against. */
  readonly telling: (row: EndedRow) => DutyTold;
  /** Who holds each duty of a factory now. */
  readonly holdersIn: (factory: string) => DutyHolders;
  readonly holds: ReadonlyMap<string, Parameters<typeof heldWords>[0]>;
};

/**
 * What a look answers of a run: what is written of it, its duties to ask (`ask`), or its worktrees to remove, judged ready, or what is left
 * of them to settle.
 */
type Looked =
  | { readonly row: EndedRow; readonly wrote: TeardownLooked }
  | { readonly row: EndedRow; readonly ask: true }
  | { readonly row: EndedRow; readonly ready: Ready }
  | { readonly row: EndedRow; readonly work: true }
  | { readonly row: EndedRow; readonly gone: Parameters<typeof forgetGone>[0] };

/** What a factory keeps where its days do not read: everything, until they do. */
const NEVER = {
  succeeded: { days: NEVER_DAYS, by: 'factory' },
  failed: { days: NEVER_DAYS, by: 'factory' },
  transcripts: { days: NEVER_DAYS, by: 'factory' },
} as const satisfies Retention;

/** The days that hold in `factory`, or `NEVER` where they do not read, so one row nobody can read stops no other factory's sweep. */
const retentionOrNever = Effect.fnUntraced(function* (factory: string) {
  const exit = yield* Effect.exit(retentionOf(factory));
  if (Exit.isSuccess(exit)) return exit.value;
  yield* Effect.logWarning(`nothing of the runs of ${factory} goes, since its days do not read: ${whyOf(exit.cause)}`);
  const never: Retention = NEVER;
  return never;
});

/** When the folder of `row` goes, null for never, and whether to announce it now; `merged` where its result was read as merged. */
const dueOf = (row: EndedRow, merged: boolean, { retentionIn, works, now }: Pick<Sweep, 'retentionIn' | 'works' | 'now'>) => {
  const { succeeded, failed } = retentionIn(row.factory);
  const facts = { merged, begun: row.pruned, dated: works.has(row.id), announced: row.found?.announced, now };
  return goesOf(row, { succeeded: succeeded.days, failed: failed.days }, facts);
};

/** Whether what goes `at` a moment, null for never, is due at `now`. */
const isDue = (at: number | null, now: number) => at !== null && at <= now;

/** What `row` left to go. */
const leftBy = (row: EndedRow, { works }: Pick<Sweep, 'works'>) => (works.has(row.id) ? ('work folder' as const) : ('worktree' as const));

/** The folder on disk of what `row` left. */
const folderOf = (home: string, row: EndedRow, sweep: Pick<Sweep, 'works'>) =>
  sweep.works.has(row.id) ? (workFoldersOf(home, row.id)[0] ?? home) : path.join(home, 'worktrees', row.id);

/** Whether the work folder of the run at `row` is there, or its removal began and left something. */
const workLeft = (home: string, row: EndedRow) =>
  workStands(home, row.id) || (row.work !== null && workFoldersOf(home, row.id).some((folder) => fs.existsSync(folder)));

/** The duties of `row` nobody was asked for yet: they are asked together, once it is owed. */
const unasked = (row: EndedRow) => row.duties.some((duty) => duty.mark === 'idle');

/** What the programs' duties ask of the look at `row`: nothing before they are asked, since the look decides that. */
const owedOf = (row: EndedRow, sweep: Sweep) => (unasked(row) ? 'none' : teardownOwes(row.duties, sweep.now, sweep.mostMs));

/** What a person reads of the duties of `row` that are not done. */
const dutiesWords = (row: EndedRow, sweep: Sweep) => row.duties.flatMap((duty) => dutyWords(duty, sweep.telling(row)) ?? []).join('; ');

/** When a duty of `row` next changes what the sweep does or says, for a run that waits on one or owes one: null for any other. */
const dutyNext = (row: EndedRow, { now, mostMs, telling }: Sweep, reason: TeardownReason | null) => {
  if (reason !== 'DutyAsked' && reason !== 'DutyOwed') return null;
  const { lateMs } = telling(row);
  return dutyAt(row.duties, now, reason === 'DutyAsked' ? [lateMs, mostMs] : [lateMs]) ?? now;
};

/** What is written of `row`: what the look found, with when it is due while its delay runs, and when the sweep looks again. */
const wroteOf = (row: EndedRow, sweep: Sweep, dueAt: number | null, found: Omit<TeardownFound, 'at' | 'transcripts'>) => {
  const transcripts = sweep.transcripts.get(row.id);
  const announced = found.state === 'done' ? undefined : (found.announced ?? row.found?.announced);
  return {
    id: row.id,
    stamp: row.stamp,
    found: foundAt(row.found, sweep.now, {
      ...found,
      ...(found.reason === 'NotDue' && dueAt !== null ? { dueAt: new Date(dueAt).toISOString() } : {}),
      ...(announced === undefined ? {} : { announced }),
      ...(transcripts === undefined ? {} : { transcripts }),
    }),
    again: teardownNext(
      teardownLook({
        state: found.state,
        dueAt: dueAt ?? sweep.now,
        dutyAt: dutyNext(row, sweep, found.reason),
        now: sweep.now,
        againMs: TEARDOWN_AGAIN,
        retryMs: teardownRetry(found.failures ?? 0),
      }),
      transcripts?.again ?? (sweep.answers.has(row.id) ? sweep.now + TEARDOWN_AGAIN : null),
    ),
  } satisfies TeardownLooked;
};

/** The bytes a judged run's worktrees take on disk. */
const unsavedBytes = (judged: Judged) =>
  Effect.map(freedBytes((judged.facts?.worktrees ?? []).map((w) => w.path)), (bytes) => bytes.reduce((sum, n) => sum + n, 0));

/** Why the judgement left a run, in the prune's words. */
const refusalOf = (judged: Judged) => ('ready' in judged ? '' : (judged.pruning.refusal ?? pruneLines(judged.pruning).join(' ')));

/** The judgement of a run asked of its place, or, where it failed, the words of why, which read nothing of the run. */
const judgedOrWhy = Effect.fnUntraced(function* (row: EndedRow, standing: Effect.Success<ReturnType<typeof standingLive>>) {
  const exit = yield* Effect.exit(judging(row.id, { unmerged: true, standing }));
  const judged: Judged = Exit.isSuccess(exit)
    ? exit.value
    : { pruning: { id: row.id, kind: 'refused', refusal: `it could not be judged: ${whyOf(exit.cause)}`, worktrees: [], left: [] } };
  return judged;
});

/** Why a judged run keeps its worktrees: the processes `holders` that work in their `folder`, else the judgement's own words. */
const keptWords = (judged: Judged, holders: Parameters<typeof heldWords>[0] | undefined, folder: string) =>
  holders === undefined ? refusalOf(judged) : heldWords(holders, folder);

/**
 * One run looked at off its row and the place: where its teardown stands, or what of it is to be removed now. One with nothing left to
 * remove is settled at once, but for a duty nobody was asked for, which waits the run's delay as it does beside a worktree.
 */
const lookedAt = Effect.fnUntraced(function* (row: EndedRow, sweep: Sweep, standing: Effect.Success<ReturnType<typeof standingLive>>) {
  const home = yield* StoreRoot;
  const judged = yield* judgedOrWhy(row, standing);
  const nothing = !('ready' in judged) && judged.pruning.kind === 'nothing';
  const { at: dueAt } = dueOf(row, judged.facts?.decided === 'merged', sweep);
  const holders = sweep.holds.get(row.id);
  const read = nothing ? { settled: judged.left !== undefined, locked: false, work: 'saved' as const } : readOfFacts(judged.facts);
  const stands = teardownStanding({
    stands: true,
    held: false,
    keeps: false,
    due: isDue(dueAt, sweep.now) || (nothing && !unasked(row)),
    inUse: holders !== undefined,
    failed: false,
    duties: owedOf(row, sweep),
    ...read,
  });
  if (stands.state === 'owed') {
    if (unasked(row)) return { row, ask: true } satisfies Looked;
    if ('ready' in judged) return { row, ready: { ...judged.ready, stamp: row.stamp } } satisfies Looked;
    if (judged.left) return { row, gone: judged.left } satisfies Looked;
  }
  const waits = nothing
    ? dutiesWaitWords(endingOf(row), dueAt)
    : waitingWords({ id: row.id, ending: endingOf(row), left: 'worktree' }, dueAt);
  const message =
    stands.reason === 'NotDue'
      ? waits
      : keptWords(judged, stands.reason === 'InUse' ? holders : undefined, path.join(home, 'worktrees', row.id));
  const bytes = stands.reason === 'Unsaved' ? { bytes: yield* unsavedBytes(judged) } : {};
  return { row, wrote: wroteOf(row, sweep, dueAt, { ...stands, message, ...bytes }) } satisfies Looked;
});

/**
 * One folder run looked at whose work folder is due: whether anything of it is still to settle, as a prune judges, whether a later run
 * still follows it and whether a process works there; or that the folder goes now. A removal that began is finished, and judged no more.
 */
const workLooked = Effect.fnUntraced(function* (row: EndedRow, sweep: Sweep, standing: Effect.Success<ReturnType<typeof standingLive>>) {
  const home = yield* StoreRoot;
  const begun = row.work !== null;
  const { at: dueAt } = dueOf(row, false, sweep);
  const judged = begun ? null : yield* Effect.exit(folderUnsettled(row.id, standing));
  const unread = judged !== null && Exit.isFailure(judged);
  const why = judged !== null && Exit.isSuccess(judged) ? judged.value : null;
  const followed = !begun && sweep.followed.has(row.id);
  const holders = sweep.holds.get(row.id);
  const stands = teardownStanding({
    stands: true,
    held: false,
    keeps: false,
    due: true,
    settled: why === null && !followed,
    locked: false,
    inUse: holders !== undefined,
    work: unread ? 'unread' : 'saved',
    failed: false,
    duties: owedOf(row, sweep),
  });
  if (stands.state === 'owed') {
    if (unasked(row)) return { row, ask: true } satisfies Looked;
    if (stands.reason !== 'DutyAsked') return { row, work: true } satisfies Looked;
  }
  const words = () => {
    if (stands.reason === 'InUse' && holders !== undefined) return heldWords(holders, folderOf(home, row, sweep));
    if (stands.reason === 'DutyAsked') return dutiesWords(row, sweep);
    return unread ? `it could not be judged: ${whyOf(judged.cause)}` : (why ?? followedWords);
  };
  return { row, wrote: wroteOf(row, sweep, dueAt, { ...stands, message: words() }) } satisfies Looked;
});

/** Whether the pass that waits for `row` tells its person when its folder goes: once, of a run closed that no later run follows. */
const toAnnounce = (row: EndedRow, sweep: Sweep) => row.found?.announced === undefined && row.closed && !sweep.followed.has(row.id);

/**
 * What the row alone says of a run whose worktrees or work folder stands, one that waits for a duty among them, or null where its place is
 * asked.
 */
const offTheRow = Effect.fnUntraced(function* (row: EndedRow, sweep: Sweep) {
  const { at: dueAt, announce } = dueOf(row, false, sweep);
  const left = leftBy(row, sweep);
  if (left === 'work folder' && row.work !== null) return null;
  const stands = teardownStanding({
    stands: true,
    held: row.held,
    keeps: sweep.keeps,
    due: isDue(dueAt, sweep.now) || (left === 'worktree' && endingOf(row) === 'succeeded'),
    settled: true,
    locked: false,
    inUse: false,
    work: 'saved',
    failed: false,
    duties: owedOf(row, sweep),
  });
  if (stands.reason === null) return null;
  const message =
    stands.reason === 'Held'
      ? heldKeptWords(row.id, left)
      : stands.reason === 'KeepWorktrees'
        ? keepsWords(row.id, left)
        : stands.reason === 'DutyAsked'
          ? dutiesWords(row, sweep)
          : waitingWords({ id: row.id, ending: endingOf(row), left }, dueAt);
  const said = announce && stands.reason === 'NotDue' && toAnnounce(row, sweep);
  if (!said && row.found?.announced === undefined) return wroteOf(row, sweep, dueAt, { ...stands, message });
  const bytes =
    row.found?.bytes ?? row.workBytes ?? (yield* freedBytes(workFoldersOf(yield* StoreRoot, row.id))).reduce((sum, n) => sum + n, 0);
  return wroteOf(row, sweep, dueAt, { ...stands, message, bytes, ...(said ? { announced: new Date(sweep.now).toISOString() } : {}) });
});

/**
 * What a look makes of a run with no folder of worktrees: done where no duty of it is left, else its duties waited out, asked, and owed
 * until each is done. A server that keeps worktrees (`WF_KEEP_WORKTREES`) keeps none here, so it asks them all the same.
 */
const bareLook = Effect.fnUntraced(function* (row: EndedRow, sweep: Sweep) {
  const { at: dueAt } = dueOf(row, false, sweep);
  const stands = teardownStanding({
    stands: false,
    held: row.held,
    keeps: false,
    due: isDue(dueAt, sweep.now),
    settled: true,
    locked: false,
    inUse: false,
    work: 'saved',
    failed: false,
    duties: teardownOwes(row.duties, sweep.now, sweep.mostMs),
  });
  if (stands.state === 'owed' && unasked(row)) return { row, ask: true } satisfies Looked;
  const message =
    stands.state === 'done'
      ? besideWords(row.id, yield* (yield* RunDoor).runs.keptBeside(RunId.read(row.id)))
      : stands.reason === 'Held'
        ? heldKeptWords(row.id, 'worktree')
        : stands.reason === 'NotDue'
          ? dutiesWaitWords(endingOf(row), dueAt)
          : dutiesWords(row, sweep);
  return { row, wrote: wroteOf(row, sweep, dueAt, { ...stands, message }) } satisfies Looked;
});

/**
 * The rows with who holds each of their duties now. A run whose duty was asked and has moved to another program, or to none, is written so
 * and left for the next sweep, which reads it as it stands.
 */
const heldRows = Effect.fnUntraced(function* (rows: readonly EndedRow[], holdersIn: Sweep['holdersIn']) {
  const door = yield* RunDoor;
  const read: EndedRow[] = [];
  for (const row of rows) {
    const holders = holdersIn(row.factory);
    const duties = row.duties.map((duty) => heldNow(duty, holders));
    const moved = duties.some((duty, i) => isOwed(duty) && duty !== row.duties[i]);
    if (moved) yield* door.duties.ask(RunId.read(row.id), 'teardown', holders, row.stamp);
    else read.push({ ...row, duties });
  }
  return read;
});

/**
 * What each removal did, by run: the worktrees of those ready measured, then through one `remove` a repository, each marked only while its
 * row is at the stamp it was judged at; then the folders of those with none. A run written since is left out, and looked at again.
 */
const removed = Effect.fnUntraced(function* (looks: readonly Looked[], now: number) {
  const done = new Map<string, Pick<Pruning, 'id' | 'worktrees' | 'left'>>();
  const ready = yield* Effect.forEach(
    looks.flatMap((l) => ('ready' in l ? [l.ready] : [])),
    sized,
    { concurrency: TEARDOWN_A_SWEEP },
  );
  for (const { group, exit } of yield* freedByRepo(ready, TEARDOWN_A_SWEEP))
    group.forEach((r, k) => {
      const pruning = Exit.isSuccess(exit) ? exit.value[k] : undefined;
      if (pruning?.kind === 'refused') return;
      const failed = Exit.isSuccess(exit) ? 'the removal answered nothing of it' : whyOf(exit.cause);
      done.set(r.run.id, pruning ?? { id: r.run.id, worktrees: [], left: [{ path: r.within, unread: failed }] });
    });
  for (const l of looks) if ('gone' in l) done.set(l.row.id, { id: l.row.id, worktrees: [], ...(yield* forgetGone(l.gone)) });
  for (const l of looks) {
    const went = 'work' in l ? yield* workFolderRemoved(l.row, now) : null;
    if (went !== null) done.set(l.row.id, { id: l.row.id, worktrees: [], ...went });
  }
  return done;
});

/** What is written of a run once its removal was tried, with its row as it reads then; null where the run moved meanwhile. */
const triedOf = Effect.fnUntraced(function* (before: EndedRow, did: Pick<Pruning, 'id' | 'left'>, sweep: Sweep) {
  const at = (row: EndedRow, found: Omit<TeardownFound, 'at' | 'transcripts'>) => ({ row, wrote: wroteOf(row, sweep, sweep.now, found) });
  const home = yield* StoreRoot;
  const door = (yield* RunDoor).runs;
  const [row] = yield* door.ended([before.id]);
  if (row === undefined || row.activeAt !== before.activeAt) return null;
  const gone = did.left.length === 0 && !worktreesThere(home, row.id) && !workLeft(home, row);
  if (gone && row.duties.some((duty) => duty.mark !== 'done'))
    return at(row, { state: 'owed', reason: 'DutyOwed', message: dutiesWords(row, sweep) });
  if (gone)
    return at(row, {
      state: 'done',
      reason: null,
      message: besideWords(row.id, yield* door.keptBeside(RunId.read(row.id))),
    });
  const message = did.left.length ? leftLines(did).join(' ').trim() : `${folderOf(home, row, sweep)} still stands`;
  const failures = (before.found?.failures ?? 0) + 1;
  return at(row, { state: 'owed', reason: 'RemoveFailed', message, failures });
});

/** Whether what was found of `row` asks a person to act: by its reason, or since a duty of it is late or nobody holds it. */
const toWarn = (row: EndedRow, reason: TeardownReason | null, sweep: Sweep) =>
  reason !== null &&
  (WARNED.has(reason) ||
    ((reason === 'DutyAsked' || reason === 'DutyOwed') &&
      row.duties.some((duty) => isOwed(duty) && (!duty.held || isLate(duty, sweep.telling(row))))));

/** What was found of each run written on its row, and said in the log where a person must act and its words are new. */
const written = Effect.fnUntraced(function* (
  looks: ReadonlyArray<{ readonly row: EndedRow; readonly wrote: TeardownLooked }>,
  sweep: Sweep,
) {
  const told = yield* foldersTold(looks);
  const ids = new Set(yield* (yield* RunDoor).runs.looked(told.map((l) => l.wrote)));
  const said: string[] = [];
  for (const { row, wrote } of told) {
    const { reason, message } = wrote.found;
    if (!ids.has(row.id) || !toWarn(row, reason, sweep) || row.found?.message === message) continue;
    const line = `${row.id}  not torn down: ${message}`;
    said.push(line);
    yield* Effect.logWarning(line).pipe(Effect.annotateLogs({ run: row.id }));
  }
  return said;
});

/**
 * One sweep. The processes ended runs left are ended first, whatever the store keeps. Then, of the rows due for a look:
 *
 * - those with no folder of worktrees are done, written together, and never looked at again until the run is written, unless a program's
 *   duty is left of them: it is asked once they are due, and they stay owed until it is done;
 * - those that wait for a duty that was asked are written off their row, with nothing asked of git;
 * - those held, kept by `WF_KEEP_WORKTREES`, or failed or cancelled and inside their delay are written off their row;
 * - up to `TEARDOWN_A_SWEEP` of the rest are judged, each repository's branches read once, and those due with their work saved are asked
 *   their duties, or, once none holds them, have their worktrees removed, once measured and only while their row is unmoved; what the
 *   removal did is written over the row as it reads then.
 *
 * What it writes is no activity of the run and never moves its stamp, and is dropped where the run moved while it was judged: its row is
 * due still. Answers what it tore down, and the lines it said of what it left.
 * @param grace How long a process a run left is given to end.
 */
export const teardownOnce = Effect.fn('teardownOnce')(function* (grace: Duration.Input = LEFT_GRACE) {
  const home = yield* StoreRoot;
  const door = (yield* RunDoor).runs;
  const now = yield* Clock.currentTimeMillis;
  const due = yield* door.teardownDue(now, ROWS_A_SWEEP);
  const kept = new Map<string, Retention>();
  for (const factory of new Set(due.map((row) => row.factory))) kept.set(factory, yield* retentionOrNever(factory));
  const retentionIn = (factory: string) => kept.get(factory) ?? NEVER;
  const followed = new Set(due.length === 0 ? [] : yield* door.followed());
  const keeps = yield* setting('keepWorktrees');
  const open = due.some((row) => row.duties.some((duty) => duty.mark !== 'done'));
  const holdersIn = open ? yield* dutyHoldersAt(home) : () => null;
  const { rows, found: transcripts } = yield* transcriptsSwept(yield* heldRows(due, holdersIn), { now, keeps, retentionIn, followed });
  const left = rows.filter((row) => workLeft(home, row));
  const answers = new Set(left.filter((row) => keeps && row.work === null && row.duties.length > 0).map((row) => row.id));
  const works = new Set(left.filter((row) => !answers.has(row.id)).map((row) => row.id));
  const [standing, bare] = [true, false].map((there) =>
    rows.filter((row) => (works.has(row.id) || worktreesThere(home, row.id)) === there),
  );
  const { ended, holds } = yield* endLeftBehind(
    (standing ?? []).map((row) => row.id),
    (row) => endingOf(row) !== 'failed' || isDue(dueOf(row, false, { retentionIn, works, now }).at, now),
    grace,
  );
  const mostMs = (yield* setting('teardownDutyHours')) * HOUR;
  const telling = yield* dutyTelling(rows);
  const sweep: Sweep = {
    now,
    keeps,
    retentionIn,
    works,
    answers,
    followed,
    transcripts,
    mostMs,
    telling: ({ id, factory }) => telling({ id, factory, ended: true }),
    holdersIn,
    holds,
  };

  const bareLooks = yield* Effect.forEach(bare ?? [], (row) => bareLook(row, sweep));
  const offRow = (yield* Effect.forEach(standing ?? [], (row) => Effect.map(offTheRow(row, sweep), (wrote) => ({ row, wrote })))).flatMap(
    ({ row, wrote }) => (wrote === null ? [] : [{ row, wrote }]),
  );
  const off = new Set(offRow.map(({ row }) => row.id));
  const asked = (standing ?? []).filter((row) => !off.has(row.id)).slice(0, TEARDOWN_A_SWEEP);
  const runs = (yield* Effect.forEach(asked, (row) => door.find(RunId.read(row.id)))).filter((run) => run !== undefined);
  const branches = yield* standingLive(runs);
  const lookOf = Effect.fnUntraced(function* (row: EndedRow) {
    const looked: Looked = works.has(row.id) ? yield* workLooked(row, sweep, branches) : yield* lookedAt(row, sweep, branches);
    return looked;
  });
  const judged = yield* Effect.forEach(asked, lookOf, { concurrency: TEARDOWN_A_SWEEP });
  const looks: readonly Looked[] = [...bareLooks, ...judged];

  for (const l of looks)
    if ('ask' in l) yield* (yield* RunDoor).duties.ask(RunId.read(l.row.id), 'teardown', sweep.holdersIn(l.row.factory), l.row.stamp);
  const toRemove = looks.filter((l) => 'ready' in l || 'gone' in l || 'work' in l);
  const did = yield* removed(toRemove, now);
  const tried = yield* Effect.forEach(toRemove, ({ row }) => {
    const one = did.get(row.id);
    return one === undefined ? Effect.succeed(null) : triedOf(row, one, sweep);
  });
  const said = yield* written(
    [
      ...offRow,
      ...looks.flatMap((l) => ('wrote' in l ? [{ row: l.row, wrote: l.wrote }] : [])),
      ...tried.flatMap((t) => (t === null ? [] : [t])),
    ],
    sweep,
  );
  if (due.length > 0 || toGoOf(home) === undefined) toGoCounted(home, yield* door.announced());
  const freed = [...did.values()].filter((p) => p.worktrees.length > 0);
  for (const p of freed) yield* Effect.logInfo(freedLine(p)).pipe(Effect.annotateLogs({ run: p.id }));
  yield* Effect.annotateCurrentSpan({
    ended: [...ended.values()].flat().length,
    due: rows.length,
    judged: asked.length,
    freed: freed.length,
  });
  return { freed: freed.map((p) => p.id), said };
});

/**
 * The teardown for as long as the daemon runs: a sweep (`teardownOnce`), then the clearing of resting runs' dependencies
 * (`clearIdleDeps`), woken when a run ends (`finished`, which the run controller publishes to) and again after `TEARDOWN_EVERY`
 * (`paced`), whichever comes first.
 * @param answers What the working set holds of each run, read again at each sweep: the runs not ended whose dependencies may be cleared.
 * @param finished Where the daemon says a run ended; none where the sweep runs on its timer alone.
 */
export const teardown = (answers: () => readonly Answered[], finished?: PubSub.PubSub<string>) => {
  const memory = freshDepsMemory();
  return paced(
    () =>
      teardownOnce().pipe(
        Effect.tap(() =>
          Effect.suspend(() => clearIdleDeps(answers(), memory)).pipe(
            Effect.catchCause((cause) =>
              Effect.logWarning(
                `The dependencies of resting runs could not be cleared this sweep: ${Cause.pretty(cause)}; the next sweep tries again, or set WF_KEEP_WORKTREES=1 to keep them`,
              ),
            ),
          ),
        ),
      ),
    {
      every: TEARDOWN_EVERY,
      words: 'The worktrees of ended runs could not be torn down this sweep',
      ...(finished ? { wakes: { hub: finished, under: [''] } } : {}),
    },
  );
};
