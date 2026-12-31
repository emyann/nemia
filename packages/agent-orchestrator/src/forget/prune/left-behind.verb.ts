/**
 * The backstop behind the runtime, its effectful half (`endLeftBehind`): this user's processes read, each an ended run's session left
 * running ended, a line of each run whose processes it ended written on the feed, and the processes that work in a run's worktrees answered
 * (`holds`, `workingIn`), for a teardown or a prune to leave them. It stays apart from the teardown: a process left running is ended as
 * soon as its run is over, days before its worktree goes. `prune.ts` decides (`leftBehindOf`); this reads `/proc` and signals, through
 * the runtime's client.
 */
import path from 'node:path';
import fs from 'node:fs';
import { Cause, Effect, Schedule, type Duration } from 'effect';
import { endProcesses, processesNow, type ProcessNow } from '../../runtime-client.ts';
import { procStartOf } from '../../daemon/daemon.store.ts';
import { emitStoreLines } from '../../feed/feed.verb.ts';
import { leftEndedLine } from '../../feed/index.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { runsReal, worktreesReal } from '../../store-files/run-files.store.ts';
import type { EndedRow } from '../../runs/index.ts';
import { heldWords, LEFT_MARKS, leftBehindOf, leftLineNote, runOfEnvironment, worksIn } from './prune.ts';

/** How long a process the sweep sent SIGTERM is given to end before it is sent SIGKILL. */
export const LEFT_GRACE: Duration.Input = '2 seconds';

/** How often the sweep looks whether the processes it sent SIGTERM have ended, within the grace. */
const LEFT_LOOK: Duration.Input = '25 millis';

/**
 * What one sweep's ending did: the processes it ended, by run, and those that work in each candidate's worktrees or work folder, by run.
 */
type LeftEnded = {
  readonly ended: ReadonlyMap<string, readonly ProcessNow[]>;
  readonly holds: ReadonlyMap<string, readonly ProcessNow[]>;
};

/** Whether `p` still runs: its pid names the process that was read, by its start. */
const stillRuns = (p: ProcessNow) => String(procStartOf(p.pid)) === p.start;

/** `folder` as the kernel names a working folder: its real path where it is there, else as it was given. */
const real = (folder: string) => {
  try {
    return fs.realpathSync(folder);
  } catch {
    return path.resolve(folder);
  }
};

/** The folder a process works in, or undefined where it was deleted under it or did not read. */
const cwdOf = (p: ProcessNow) => (p.cwdDeleted ? undefined : p.cwd);

/**
 * The words that name the processes working in `folder` and what frees it, or null where none does.
 * @param folder The folder asked about.
 */
export const workingIn = (folder: string) => {
  const at = real(folder);
  const working = processesNow(LEFT_MARKS).filter((p) => p.pid !== process.pid && worksIn(cwdOf(p), at));
  return working.length === 0 ? null : heldWords(working, folder);
};

/**
 * Ends what the sessions of ended runs left running, and answers what works in the worktrees and the work folders of `candidates`. This
 * user's processes are read once (`processesNow`), each told apart by its environment (`runOfEnvironment`), then the rows of the runs
 * they are of, and no other, right before any signal, so a run tried again meanwhile keeps its own: one closed that `over` takes has each
 * of its processes (`leftBehindOf`) sent SIGTERM, given up to the grace to end, and sent SIGKILL if it has not. The feed is told one line
 * a run whose processes were ended (`leftEndedLine`). A process sent a signal is named by its pid and its start, so a pid taken since is
 * never signalled. A line the feed would not take is a warning: the ending stands.
 * @param candidates The runs whose worktrees or work folders may be removed, by id.
 * @param over Whether nothing more of an ended run is to run, by its row.
 * @param grace How long a process sent SIGTERM is given to end.
 */
export const endLeftBehind = Effect.fn('endLeftBehind')(function* (
  candidates: readonly string[],
  over: (row: EndedRow) => boolean,
  grace: Duration.Input = LEFT_GRACE,
) {
  const home = yield* StoreRoot;
  const door = (yield* RunDoor).runs;
  const worktrees = worktreesReal(home);
  const runs = runsReal(home);
  const read = processesNow(LEFT_MARKS);
  const seen = read.map((p) => ({ p, as: { own: p.pid === process.pid, runOf: runOfEnvironment(p.env, home), cwd: cwdOf(p) } }));
  const named = [...new Set(seen.flatMap(({ as }) => (as.runOf === undefined ? [] : [as.runOf])))];
  const rows = (yield* door.ended(named)).filter((row) => row.closed && over(row));
  const finished = new Set(rows.map((row) => row.id));

  const toEnd = new Map<string, ProcessNow[]>();
  for (const { p, as } of seen) {
    if (as.runOf === undefined) continue;
    const run = { id: as.runOf, finished: finished.has(as.runOf) };
    if (leftBehindOf(as, run) === 'end') toEnd.set(as.runOf, [...(toEnd.get(as.runOf) ?? []), p]);
  }
  const ending = [...toEnd.values()].flat();
  const termed = new Set(endProcesses(ending, 'SIGTERM'));
  const sent = ending.filter((p) => termed.has(p.pid));
  if (sent.length > 0) {
    yield* Effect.sync(() => sent.filter(stillRuns)).pipe(
      Effect.repeat({ schedule: Schedule.spaced(LEFT_LOOK), until: (left) => left.length === 0 }),
      Effect.timeoutOption(grace),
    );
    endProcesses(sent.filter(stillRuns), 'SIGKILL');
  }
  const ended = new Map<string, ProcessNow[]>();
  for (const [id, ps] of toEnd) {
    const theirs = ps.filter((p) => termed.has(p.pid));
    if (theirs.length > 0) ended.set(id, theirs);
  }
  const at = new Date().toISOString();
  yield* emitStoreLines([...ended].map(([id, ps]) => leftEndedLine(id, leftLineNote(id, ps), at))).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`the feed's lines of the processes ended were not written: ${Cause.pretty(cause)}`)),
  );

  const holds = new Map<string, ProcessNow[]>();
  for (const id of candidates) {
    const folders = [path.join(worktrees, id), path.join(runs, id, 'work')];
    const theirs = seen
      .filter((s) => !s.as.own && !termed.has(s.p.pid) && folders.some((folder) => worksIn(s.as.cwd, folder)))
      .map((s) => s.p);
    if (theirs.length > 0) holds.set(id, theirs);
  }
  yield* Effect.annotateCurrentSpan({ processes: read.length, ended: sent.length, held: holds.size });
  return { ended, holds } satisfies LeftEnded;
});
