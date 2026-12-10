/**
 * The daemon's retention of installed dependencies: a run at rest — finished, failed, cancelled, waiting on a person or at a gate — keeps
 * its worktrees but not the `node_modules` an install made in them, once it has rested an hour at one stamp (`depsIdle`, one sweep
 * `clearIdleDeps`, which `free` runs beside `freeOnce`). The checkout stays whole, and so does all a person reads to decide the run; the
 * next filing in a worktree installs its dependencies again (`keepWorktreeInstalled`), from the checkout's hardlinks or from npm's cache.
 * A verb: it reads the runs a pass answered, the store's worktrees and this user's processes on every sweep; the clocks it keeps
 * (`FreeMemory.resting`) are lost at a restart, which only delays a clear.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect } from 'effect';
import { setting } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { isRepositoryRun } from '../../record/record.ts';
import { processesNow } from '../../runtime-client.ts';
import { clearDeps, depsFolders, emptyClearing } from '../../workspace/worktree.store.ts';
import { freedBytes } from './freed.store.ts';
import type { DepsSeen } from '../../../contracts/deps-idle.contract.ts';
import { depsClearedLine, depsIdle, LEFT_MARKS, runOfEnvironment, worksIn, type Answered } from './prune.ts';

/** How long a run rests at one stamp before its dependencies are cleared: most gates and questions are answered within it. */
export const DEPS_IDLE = 60 * 60 * 1000;

/** The most runs one sweep clears the dependencies of: a store with many resting runs is cleared over as many sweeps as that takes. */
export const DEPS_A_SWEEP = 4;

/** Each `node_modules` the run `id` holds in its worktrees under `<home>/worktrees/<id>/`, by worktree. */
function installedOf(home: string, id: string) {
  const at = path.join(home, 'worktrees', id);
  let names: fs.Dirent[];
  try {
    names = fs.readdirSync(at, { withFileTypes: true });
  } catch {
    return [];
  }
  return names.flatMap((n) => {
    if (!n.isDirectory()) return [];
    const worktree = path.join(at, n.name);
    try {
      const modules = depsFolders(worktree);
      return modules.length ? [{ worktree, modules }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * One sweep over what the latest pass answered (`answers`), given what this daemon's sweeps remember (`memory`). First, whatever an earlier
 * clearing left to remove is removed (`emptyClearing`). Then nothing more, where the store keeps its worktrees (`keepsWorktrees`). Else:
 *
 * - the candidates are the repository runs, not pruned, with a `node_modules` in a worktree under `worktrees/<id>/`;
 * - each is asked `depsIdle`, with the stamp it has now (`runs.stamps()`) and the clock kept of it, and the clock it answers is kept;
 * - of those due, a run with a process of its own, or one working in any of its worktrees, keeps its dependencies this sweep;
 * - up to `DEPS_A_SWEEP` of the rest have each `node_modules` cleared (`clearDeps`), said once (`depsClearedLine`).
 *
 * Level-triggered: a run moved has a new stamp and a new clock; one cleared holds none and is no candidate.
 * @param answers What the working set holds of each run.
 * @param memory What the sweeps remember: its clocks are read and written here.
 */
export const clearIdleDeps = Effect.fn('clearIdleDeps')(function* (
  answers: readonly Answered[],
  memory: { readonly resting: Map<string, DepsSeen> },
) {
  const home = yield* StoreRoot;
  yield* Effect.promise(() => emptyClearing(home));
  if (yield* setting('keepWorktrees')) {
    memory.resting.clear();
    return [] as string[];
  }
  const candidates = answers.flatMap((a) => {
    if (!isRepositoryRun(a.run) || a.run.pruned) return [];
    const installed = installedOf(home, a.run.id);
    return installed.length ? [{ answer: a, installed }] : [];
  });
  const standing = new Set(candidates.map((c) => c.answer.run.id));
  for (const id of memory.resting.keys()) if (!standing.has(id)) memory.resting.delete(id);
  if (candidates.length === 0) return [] as string[];
  const stamps = yield* (yield* RunDoor).runs.stamps();
  const now = yield* Clock.currentTimeMillis;
  const due = candidates.filter((c) => {
    const id = c.answer.run.id;
    const asked = depsIdle(
      { atRest: c.answer.feed.atRest === true, stamp: stamps.get(id) ?? null, seen: memory.resting.get(id) ?? null },
      now,
      DEPS_IDLE,
    );
    if (asked.seen) memory.resting.set(id, asked.seen);
    else memory.resting.delete(id);
    return asked.clear;
  });
  if (due.length === 0) return [] as string[];
  const real = (() => {
    try {
      return fs.realpathSync(path.join(home, 'worktrees'));
    } catch {
      return path.resolve(path.join(home, 'worktrees'));
    }
  })();
  const processes = processesNow(LEFT_MARKS).map((p) => ({
    runOf: runOfEnvironment(p.env, home),
    cwd: p.cwdDeleted ? undefined : p.cwd,
  }));
  const free = due.filter((c) => {
    const id = c.answer.run.id;
    return !processes.some((p) => p.runOf === id || worksIn(p.cwd, path.join(real, id)));
  });
  const cleared: string[] = [];
  for (const { answer, installed } of free.slice(0, DEPS_A_SWEEP)) {
    const id = answer.run.id;
    const outcome = yield* Effect.gen(function* () {
      const bytes = (yield* freedBytes(installed.flatMap((i) => i.modules))).reduce((sum, n) => sum + n, 0);
      yield* Effect.tryPromise(() => Promise.all(installed.map((i) => clearDeps(home, i.worktree))));
      return { bytes };
    }).pipe(Effect.result);
    if (outcome._tag === 'Success') {
      cleared.push(id);
      memory.resting.delete(id);
      yield* Effect.logInfo(depsClearedLine(id, installed.length, outcome.success.bytes)).pipe(Effect.annotateLogs({ run: id }));
    } else {
      yield* Effect.logWarning(`${id}  dependencies not cleared: ${String(outcome.failure)}`).pipe(Effect.annotateLogs({ run: id }));
    }
  }
  yield* Effect.annotateCurrentSpan({
    candidates: candidates.length,
    due: due.length,
    held: due.length - free.length,
    cleared: cleared.length,
  });
  return cleared;
});
