/**
 * A run's worktree given its `node_modules` before anything is filed in it, on the pass's side: what the disk alone settles is done here
 * and now (`worktree.store.ts`), and an npm install is filed as a task of the engine on the `check` harness, walled as a check is, admitted
 * by an amount and at a rank of its own (`installMemoryRequest`, `INSTALL_PRIORITY`), with the folder, what the run's place says it needs
 * besides itself, a cache of its own and no sign-in. A pass never waits for it, since the engine that runs it ticks on the same loop: what
 * waits on the folder is left out of the pass, and a later one reads where the task stands (`installMove`). The checkout of a clone Nemia
 * keeps is installed the same way, one task for every run that needs it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Clock, Effect } from 'effect';
import type { InstallTask } from '../../contracts/install-move.contract.ts';
import { CHECK_NICENESS, INSTALL_ARGS } from '../check/index.ts';
import { checkMounts } from '../check/check-mounts/check-mounts.ts';
import { isCloneFolder } from '../factory/clones/index.ts';
import { besideMounts } from '../filed/beside/beside.ts';
import { withinEffect } from '../meter/tally.store.ts';
import { setting } from '../config/config.store.ts';
import { cloneCache, runCache } from '../record/places.store.ts';
import { lstatOf } from '../record/record.store.ts';
import { isRepositoryRun, type RepositoryRun, type Run } from '../record/record.ts';
import type { Refusal } from '../refusal/refusal.ts';
import { asked, type Engine } from '../runtime-client.ts';
import { INSTALL_PRIORITY } from '../status/status.ts';
import { besideHeard } from './beside.store.ts';
import { folderHash, installMove, installTaskId, isInstallTask } from './install.ts';
import { npmSaid } from './npm-said.verb.ts';
import type { Provisioned } from './workspace.ts';
import {
  checkoutDue,
  clearDeps,
  keptNotes,
  provisionDeps,
  provisionedNotes,
  worktreeDue,
  type CheckoutKept,
  type Reinstalled,
} from './worktree.store.ts';

/** How long an install may take before it is ended and the step is told. */
const INSTALL_DEADLINE_SECONDS = 10 * 60;

/** The install of a run's worktree whose lockfile asks for what the checkout has not. */
const CI_ARGS = ['ci', '--no-audit', '--no-fund'] as const;

/**
 * Why a tree is asked for: a workspace just cut, which is given what it lacks whatever its lockfile says; a filing in one that stands; or
 * one whose tree is never replaced (`absent`): a session held open, and a command that takes its parent's workspace.
 */
export type TreeAsk = 'absent' | 'filing' | 'cut';

/** A worktree's tree on this pass: ready, with what was done to it, or waited for while an install is at work. */
export type Tree = { readonly state: 'ready'; readonly again?: Reinstalled; readonly deps?: Provisioned } | { readonly state: 'waiting' };

/** What a pass read of the trees it was due to file in, by worktree, so each is read and told once a pass. */
export type Trees = Map<string, { readonly ask: TreeAsk; readonly tree: Tree }>;

/** What of the pass's filing an install reads and writes. */
export type Installing = {
  readonly e: Engine;
  readonly run: Run;
  /** The store's root. */
  readonly home: string;
  readonly notes: string[];
  readonly mayFile: Effect.Effect<boolean, Refusal>;
  readonly trees: Trees;
};

const WAITING: Tree = { state: 'waiting' };

/** How much each ask looks at: what one read settles, it settles for every lesser ask of the same pass. */
const REACH: Readonly<Record<TreeAsk, number>> = { absent: 0, filing: 1, cut: 2 };

/** Where the last install the run waits on for a folder stands, and the id the next one takes where none does. */
type Standing = { readonly task: InstallTask; readonly id: string; readonly filed: number; readonly because: string; readonly ms: number };

/**
 * Where the install of `folder` stands, off the engine: the one the run's record waits on, else the next one the run would file, which a
 * pass that died before it wrote the run down may have filed. One another run filed that was stopped or forgotten is none.
 */
const standingOf = Effect.fnUntraced(function* (f: Installing, folder: string) {
  const kept = f.run.installs?.[folder];
  const waited = kept !== undefined && !kept.told;
  const filed = kept?.filed ?? 0;
  const next = installTaskId(f.run, folder, filed + 1);
  const id = waited ? kept.task : next;
  const { state } = yield* asked('view', f.e.view(id));
  const own = id.startsWith(`${f.run.id}-install.`);
  const none = !state.brief || (!own && state.settled === 'stopped');
  const task: InstallTask = none ? 'none' : !state.settled ? 'atWork' : state.settled === 'succeeded' ? 'succeeded' : 'failed';
  const ms = Math.max(0, (yield* Clock.currentTimeMillis) - (Date.parse(state.filedAt ?? '') || 0));
  return {
    task,
    id: none ? next : id,
    filed: waited || none ? filed : filed + 1,
    because: kept !== undefined && waited ? kept.because : 'node_modules',
    ms: none ? 0 : ms,
  } satisfies Standing;
});

/** The run's word on the install of `folder`, in place of the last one. */
const recorded = (run: Run, folder: string, install: NonNullable<Run['installs']>[string]) => {
  run.installs = { ...run.installs, [folder]: install };
};

/**
 * The step `name` written on each install the run waits on for `worktree` or its repository's checkout, as one it keeps from being filed,
 * so a reader of the run says of the step what its install waits for (`installsHolding`).
 * @param run The run, which is written.
 * @param name The step a pass left out.
 * @param worktree The worktree the step works in.
 */
export const heldByInstall = (run: Run, name: string, worktree: string) => {
  for (const folder of [worktree, run.repo]) {
    const install = folder === undefined ? undefined : run.installs?.[folder];
    if (folder === undefined || install === undefined || install.told || install.steps?.includes(name)) continue;
    recorded(run, folder, { ...install, steps: [...(install.steps ?? []), name] });
  }
};

/** An install to file where one is due: what asks for it, npm's arguments, and the cache it writes. */
type Wanted = { readonly because: string; readonly args: readonly string[]; readonly cache: string };

/** File the install of `folder` as the task `id`: whether it was filed, false where the pass may not or the place did not answer. */
const fileInstall = Effect.fnUntraced(function* (f: Installing, name: string, folder: string, id: string, wanted: Wanted) {
  if (!(yield* f.mayFile)) return false;
  const beside = yield* besideHeard(f, { name }, folder);
  if (!beside) return false;
  const { cache } = wanted;
  fs.mkdirSync(cache, { recursive: true });
  const mounts = checkMounts({
    workspace: folder,
    files: cache,
    reads: [],
    granted: besideMounts({ beside, mounted: [], writes: true }),
  }).map((m) => ({ path: m.path, readOnly: m.readOnly, backendOnly: true as const }));
  yield* asked(
    'file',
    f.e.file({
      id,
      harness: 'check',
      priority: INSTALL_PRIORITY,
      brief: `npm ${wanted.args.join(' ')}`,
      cwd: folder,
      deadlineSeconds: INSTALL_DEADLINE_SECONDS,
      resources: { requests: { memory: yield* setting('installMemoryRequest') } },
      config: {
        command: ['npm', ...wanted.args],
        env: { WF_RUN: f.run.id, ...cacheEnv(cache) },
        niceness: CHECK_NICENESS,
        mounts,
      },
    }),
  );
  return true;
});

/**
 * The variables that send what npm and other tools keep between two commands into `cache`: a walled command's home is memory.
 * @param cache The folder of the store it may write.
 */
export const cacheEnv = (cache: string) => ({ npm_config_cache: path.join(cache, 'npm'), XDG_CACHE_HOME: path.join(cache, 'xdg') });

/** What came of an install asked about: none was due, it is waited for, or it ended, well or with what npm said. */
type Installed =
  | { readonly came: 'none' }
  | { readonly came: 'waiting' }
  | { readonly came: 'installed'; readonly because: string; readonly ms: number }
  | { readonly came: 'failed'; readonly because: string; readonly ms: number; readonly error: string };

/** The one step of the install of `folder` this pass takes (`installMove`), written on the run. */
const installStep = Effect.fnUntraced(function* (f: Installing, name: string, folder: string, at: Standing, wanted: Wanted | null) {
  const move = installMove({ due: wanted !== null, task: at.task });
  if (move === 'goOn') return { came: 'none' } satisfies Installed;
  if (move === 'wait') {
    const steps = f.run.installs?.[folder]?.steps;
    recorded(f.run, folder, { task: at.id, filed: at.filed, told: false, because: at.because, ...(steps ? { steps } : {}) });
    return { came: 'waiting' } satisfies Installed;
  }
  if (move === 'file' && wanted) {
    if (yield* fileInstall(f, name, folder, at.id, wanted)) {
      recorded(f.run, folder, { task: at.id, filed: at.filed + 1, told: false, because: wanted.because });
      f.notes.push(`${name}: node_modules: npm ${wanted.args[0]} started in ${folder}, and the step waits for it: ae logs ${at.id}`);
    }
    return { came: 'waiting' } satisfies Installed;
  }
  recorded(f.run, folder, { task: at.id, filed: at.filed, told: true, because: at.because });
  const { because, ms } = at;
  if (move === 'installed') return { came: 'installed', because, ms } satisfies Installed;
  return { came: 'failed', because, ms, error: yield* npmSaid(f.e, at.id) } satisfies Installed;
});

/** What came of the checkout, from the end its install came to. */
const keptOf = (step: Exclude<Installed, { readonly came: 'waiting' }>) => {
  if (step.came === 'none') return { kept: 'untouched' } satisfies CheckoutKept as CheckoutKept;
  const { because } = step;
  return step.came === 'installed' ? { kept: 'installed' as const, because } : { kept: 'failed' as const, because, error: step.error };
};

/** What came of the checkout's install said in the pass's notes, where no tree it is told with is ready on this pass. */
const checkoutTold = (f: Installing, repo: string, name: string, kept: CheckoutKept) => {
  f.notes.push(...keptNotes(repo, kept).map((note) => `${name}: ${note}`));
};

/**
 * The checkout of a clone Nemia keeps, brought to its lockfile before a worktree is given copies of it: what came of it, or undefined while
 * an install of it is at work, this run's or another's. A person's checkout is never written.
 */
const checkoutKept = Effect.fnUntraced(function* (f: Installing, run: RepositoryRun, name: string) {
  const untouched: CheckoutKept = { kept: 'untouched' };
  if (!isCloneFolder(f.home, run.repo)) return untouched;
  const at = yield* standingOf(f, run.repo);
  if (at.task === 'none') {
    const { views } = yield* asked('unfinished', f.e.unfinished());
    const others = views.find((v) => isInstallTask(v.id) && v.state.cwd === run.repo && !v.state.settled);
    if (others) {
      recorded(run, run.repo, { task: others.id, filed: at.filed, told: false, because: 'node_modules' });
      return undefined;
    }
  }
  const due = at.task === 'none' ? checkoutDue(f.home, run.repo) : ({ due: false } as const);
  const wanted = due.due ? { because: due.because, args: INSTALL_ARGS, cache: cloneCache(f.home, folderHash(run.repo)) } : null;
  const step = yield* installStep(f, name, run.repo, at, wanted);
  return step.came === 'waiting' ? undefined : keptOf(step);
});

/** What was done to a worktree's tree, from why it was due. */
const reinstalled = (because: string, rest: Omit<Reinstalled, 'act' | 'because'>) =>
  ({ act: because === 'node_modules' ? 'provision' : 'reprovision', because, ...rest }) satisfies Reinstalled;

/** The tree the install already filed for `worktree` leaves: waited for, or as it ended; undefined where none is untold. */
const treeInstalled = Effect.fnUntraced(function* (f: Installing, name: string, worktree: string) {
  if (!lstatOf(path.join(worktree, 'package-lock.json'))) return undefined;
  const at = yield* standingOf(f, worktree);
  if (at.task === 'none') return undefined;
  const step = yield* installStep(f, name, worktree, at, null);
  if (step.came === 'waiting' || step.came === 'none') return WAITING;
  const deps: Provisioned = step.came === 'installed' ? { tree: 'own', installed: true } : { tree: 'failed', error: step.error };
  return { state: 'ready', deps, again: reinstalled(step.because, { kept: { kept: 'untouched' }, deps, ms: step.ms }) } satisfies Tree;
});

/** The tree of `worktree`, read and brought on by the one step this pass can take. */
const treeRead = Effect.fnUntraced(function* (f: Installing, run: RepositoryRun, name: string, worktree: string, ask: TreeAsk) {
  const { home } = f;
  const filed = yield* treeInstalled(f, name, worktree);
  if (filed) return filed;
  const due = worktreeDue(home, run.id, run.repo, worktree, ask === 'absent');
  if (due === undefined && ask !== 'cut') {
    if (run.installs?.[run.repo]?.told === false) {
      const step = yield* installStep(f, name, run.repo, yield* standingOf(f, run.repo), null);
      if (step.came !== 'waiting') checkoutTold(f, run.repo, name, keptOf(step));
    }
    return { state: 'ready' } satisfies Tree;
  }
  const kept = yield* checkoutKept(f, run, name);
  if (kept === undefined) return WAITING;
  const began = Date.now();
  const ended = (deps: Provisioned) =>
    ({
      state: 'ready',
      deps,
      ...(due ? { again: reinstalled(due.because, { kept, deps, ms: Date.now() - began }) } : {}),
    }) satisfies Tree as Tree;
  if (due?.act === 'reprovision') {
    const failed = yield* Effect.promise(() =>
      clearDeps(home, worktree).then(
        () => undefined,
        (err: Error) => err.message,
      ),
    );
    if (failed !== undefined) return ended({ tree: 'failed', error: failed });
  }
  const got = yield* provisionDeps(run.repo, worktree);
  if (got.tree === 'due') {
    const wanted = { because: due?.because ?? got.because, args: CI_ARGS, cache: runCache(home, run.id) };
    checkoutTold(f, run.repo, name, kept);
    yield* installStep(f, name, worktree, yield* standingOf(f, worktree), wanted);
    return WAITING;
  }
  return ended(kept.kept === 'failed' && got.tree === 'absent' ? { tree: 'failed', error: kept.error } : got);
});

/**
 * The `node_modules` of the worktree a step is about to be filed in, brought to its lockfile: ready, with what was done to it, or waited
 * for, and then nothing is filed there on this pass. Read once a pass for each worktree, and told in the pass's notes once. A run that
 * cuts no worktree waits for nothing.
 * @param f The pass's filing.
 * @param name The step it is asked for, which the notes name.
 * @param worktree The worktree.
 * @param ask Why it is asked for.
 */
export const treeFor = Effect.fn('treeFor')(function* (f: Installing, name: string, worktree: string, ask: TreeAsk) {
  const { run } = f;
  if (!isRepositoryRun(run) || !run.isolate) return { state: 'ready' } satisfies Tree;
  const had = f.trees.get(worktree);
  if (had && (had.tree.state === 'waiting' || had.tree.again || REACH[had.ask] >= REACH[ask])) return had.tree;
  const tree = yield* withinEffect('act', treeRead(f, run, name, worktree, ask));
  f.trees.set(worktree, { ask, tree });
  if (tree.state === 'ready') f.notes.push(...provisionedNotes(run.repo, tree, ask === 'cut').map((note) => `${name}: ${note}`));
  return tree;
});

/**
 * Whether an install the run waits on for `worktree`, or for its repository's checkout, is still at work, so that a pass asks its place for
 * nothing meanwhile.
 * @param f The pass's filing.
 * @param worktree The worktree, whether it is cut yet or not.
 */
export const installAtWork = Effect.fnUntraced(function* (f: Installing, worktree: string) {
  const { run } = f;
  for (const folder of [worktree, run.repo]) {
    if (typeof folder !== 'string' || run.installs?.[folder]?.told !== false) continue;
    if ((yield* standingOf(f, folder)).task !== 'atWork') continue;
    f.trees.set(worktree, { ask: 'absent', tree: WAITING });
    return true;
  }
  return false;
});
