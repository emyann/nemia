/**
 * The daemon's retention of installed dependencies: a run at rest — finished, failed, cancelled, waiting on a person or at a gate, or
 * finished by its row whatever the pass found and whether its row is open or closed — keeps its worktrees but not the `node_modules` an
 * install made in them, once it has rested an hour at one stamp (`depsIdle`, one sweep `clearIdleDeps`). It stays apart from the teardown,
 * whose loop runs it (`src/teardown/teardown.verb.ts`): it reaches runs that have not ended, at a gate or a question, and takes no
 * worktree. The checkout stays whole, and so does all a person reads to decide the run; the next filing in a worktree installs its
 * dependencies again (`treeFor`), by a copy of the checkout's or by an npm install. A verb: it reads the runs a pass
 * answered, the store's worktrees and this user's processes on every sweep; the clocks it keeps (`DepsMemory`) are lost at a restart,
 * which only delays a clear.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Clock, Effect } from 'effect';
import { setting } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { RunDoor } from '../../runs/runs.store.ts';
import { isRepositoryRun } from '../../record/record.ts';
import { RunId } from '../../record/record.model.ts';
import { processesNow } from '../../runtime-client.ts';
import { clearDeps, depsFolders, emptyClearing } from '../../workspace/worktree.store.ts';
import { installsWaited } from '../../workspace/index.ts';
import { runCache } from '../../store-files/paths.store.ts';
import { freedBytes } from './freed.store.ts';
import type { DepsSeen } from '../../../contracts/deps-idle.contract.ts';
import { depsClearedLine, depsIdle, LEFT_MARKS, runOfEnvironment, worksIn, type Answered } from './prune.ts';

/** What the clearings of one daemon remember: since when each resting run's dependencies have waited to be cleared, by run. */
export type DepsMemory = { readonly resting: Map<string, DepsSeen> };

/** What a daemon's clearings remember when it starts: nothing. */
export const freshDepsMemory = () => ({ resting: new Map() }) satisfies DepsMemory as DepsMemory;

/** How long a run rests at one stamp before its dependencies are cleared: most gates and questions are answered within it. */
export const DEPS_IDLE = 60 * 60 * 1000;

/** The most runs one sweep clears the dependencies of: a store with many resting runs is cleared over as many sweeps as that takes. */
export const DEPS_A_SWEEP = 4;

/** The name of each folder under `<home>/worktrees/` but the hidden ones (`.clearing`): a run's id each, where the store has that run. */
function runFolders(home: string) {
  try {
    return fs
      .readdirSync(path.join(home, 'worktrees'), { withFileTypes: true })
      .flatMap((n) => (n.isDirectory() && !n.name.startsWith('.') ? [n.name] : []));
  } catch {
    return [];
  }
}

/** Each worktree of the run `id` under `<home>/worktrees/<id>/` whose root holds a `node_modules` directory: one `lstat` each. */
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
    return fs.lstatSync(path.join(worktree, 'node_modules'), { throwIfNoEntry: false })?.isDirectory() ? [worktree] : [];
  });
}

/**
 * The runs one sweep asks about, among what the latest pass answered (`answers`) and the run folders of the store `home`: each
 * repository run, not pruned, with a `node_modules` in a worktree. A run is at rest for its dependencies where the pass found it at rest,
 * or where its row says it is finished (`runs.finished()`), in the pass or out of it, its row open or closed; a run out of the pass whose
 * row is closed (`runs.opened()`) is at rest too. Answered with those out of the pass (`resting`) and every run's stamp now
 * (`runs.stamps()`).
 * @param home The store's root folder.
 * @param answers What the working set holds of each run.
 */
const candidatesOf = Effect.fnUntraced(function* (home: string, answers: readonly Answered[]) {
  const door = (yield* RunDoor).runs;
  const installedIn = answers.flatMap((a) => {
    if (!isRepositoryRun(a.run) || a.run.pruned) return [];
    const installed = installedOf(home, a.run.id);
    return installed.length ? [{ answer: a, installed }] : [];
  });
  const inPass = new Set(answers.map((a) => a.run.id));
  const outside = runFolders(home).flatMap((id) => {
    if (inPass.has(id)) return [];
    const installed = installedOf(home, id);
    return installed.length ? [{ id, installed }] : [];
  });
  const any = installedIn.length + outside.length > 0;
  const stamps = any ? yield* door.stamps() : new Map<string, string>();
  const finished = new Set(any ? yield* door.finished() : []);
  const opened = new Set(outside.length > 0 ? yield* door.opened() : []);
  const answered = installedIn.map(({ answer, installed }) => ({
    id: answer.run.id,
    atRest: (answer.feed.atRest === true || finished.has(answer.run.id)) && installsWaited(answer.run).length === 0,
    installed,
  }));
  const resting: { id: string; atRest: boolean; installed: string[] }[] = [];
  for (const c of outside) {
    if ((opened.has(c.id) && !finished.has(c.id)) || !stamps.has(c.id)) continue;
    const run = yield* door.find(RunId.read(c.id));
    if (run !== undefined && isRepositoryRun(run) && !run.pruned) resting.push({ ...c, atRest: true });
  }
  return { candidates: [...answered, ...resting], resting, stamps };
});

/**
 * One sweep over what the latest pass answered (`answers`), given what this daemon's sweeps remember (`memory`). First, whatever an earlier
 * clearing left to remove is removed (`emptyClearing`). Then nothing more, where the store keeps its worktrees (`keepsWorktrees`). Else:
 *
 * - the candidates are the repository runs, not pruned, with a `node_modules` in a worktree under `worktrees/<id>/`: those the pass
 *   answered, at rest where it found them at rest or where their row says finished (`runs.finished()`), and those it did not that are
 *   finished or whose row is closed (`runs.opened()`), at rest: a finished run is at rest for its dependencies whatever else holds its
 *   pass out of rest; a row opens again when a try writes it;
 * - each is asked `depsIdle`, with the stamp it has now (`runs.stamps()`) and the clock kept of it, and the clock it answers is kept;
 * - of those due, a run with a process of its own, or one working in any of its worktrees, keeps its dependencies this sweep;
 * - up to `DEPS_A_SWEEP` of the rest have each `node_modules` cleared (`clearDeps`), and the run's cache of what its installs fetched, said
 *   once (`depsClearedLine`), and a look at the run asked for, so its folders' rows say they are gone. A run that waits on an install is
 *   not at rest.
 *
 * Level-triggered: a run moved has a new stamp and a new clock; one cleared holds none and is no candidate.
 * @param answers What the working set holds of each run.
 * @param memory What the sweeps remember: its clocks are read and written here.
 */
export const clearIdleDeps = Effect.fn('clearIdleDeps')(function* (answers: readonly Answered[], memory: DepsMemory) {
  const home = yield* StoreRoot;
  yield* Effect.tryPromise(() => emptyClearing(home)).pipe(
    Effect.catchCause((cause) =>
      Effect.logWarning(
        `What an earlier clearing left in ${path.join(home, 'worktrees', '.clearing')} could not be removed (${Cause.pretty(cause)}): remove that folder by hand; the next sweep tries again`,
      ),
    ),
  );
  if (yield* setting('keepWorktrees')) {
    memory.resting.clear();
    return [] as string[];
  }
  const { runs: door, products } = yield* RunDoor;
  const { candidates, resting, stamps } = yield* candidatesOf(home, answers);
  const standing = new Set(candidates.map((c) => c.id));
  for (const id of memory.resting.keys()) if (!standing.has(id)) memory.resting.delete(id);
  if (candidates.length === 0) return [] as string[];
  const now = yield* Clock.currentTimeMillis;
  const due = candidates.filter((c) => {
    const id = c.id;
    const asked = depsIdle({ atRest: c.atRest, stamp: stamps.get(id) ?? null, seen: memory.resting.get(id) ?? null }, now, DEPS_IDLE);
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
  const holds = (id: string) =>
    processesNow(LEFT_MARKS).some(
      (p) => runOfEnvironment(p.env, home) === id || worksIn(p.cwdDeleted ? undefined : p.cwd, path.join(real, id)),
    );
  const free = due.filter((c) => !holds(c.id));
  const cleared: string[] = [];
  for (const { id, installed } of free.slice(0, DEPS_A_SWEEP)) {
    const outcome = yield* Effect.gen(function* () {
      const modules = installed.flatMap((worktree) => depsFolders(worktree));
      const cache = runCache(home, id);
      const bytes = (yield* freedBytes([...modules, cache])).reduce((sum, n) => sum + n, 0);
      if ((yield* door.stamp(RunId.read(id))) !== stamps.get(id) || holds(id)) return { moved: true as const, bytes: 0 };
      yield* Effect.tryPromise(() => Promise.all(installed.map((worktree) => clearDeps(home, worktree))));
      yield* Effect.tryPromise(() => fs.promises.rm(cache, { recursive: true, force: true }));
      yield* products.lookAgain(id);
      return { moved: false as const, bytes };
    }).pipe(Effect.result);
    if (outcome._tag === 'Success' && outcome.success.moved) continue;
    if (outcome._tag === 'Success') {
      cleared.push(id);
      memory.resting.delete(id);
      yield* Effect.logInfo(depsClearedLine(id, installed.length, outcome.success.bytes)).pipe(Effect.annotateLogs({ run: id }));
    } else {
      yield* Effect.logWarning(
        `${id}  dependencies not cleared: ${String(outcome.failure)}; the next sweep tries again — where it keeps failing, remove the worktrees' node_modules by hand, or set WF_KEEP_WORKTREES=1 to keep them`,
      ).pipe(Effect.annotateLogs({ run: id }));
    }
  }
  yield* Effect.annotateCurrentSpan({
    candidates: candidates.length,
    resting: resting.length,
    due: due.length,
    held: due.length - free.length,
    cleared: cleared.length,
  });
  return cleared;
});
