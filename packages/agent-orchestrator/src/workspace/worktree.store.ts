/**
 * A repository run's step workspaces: the workspace a step runs in, cut by the run's place (`make`, asked off the event loop) and read
 * back only where it was asked for, and the `node_modules` it is given (`workspace.ts` decides, this applies) — after the install of a
 * checkout Nemia cloned is brought current, which nobody else would do (`keepCheckoutInstalled`).
 *
 * Beneath the verbs, beside `record.store.ts`: it imports neither the engine nor a verb, and `runner.ts` re-exports what the
 * package exports of it. What reads a branch once the run has one — its standing, its diff — is `branches.store.ts`'s, and a step's
 * hand-off the place's `handoff`; `nemia delete runs`'s removal is `forget.verb.ts`'s.
 */
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Effect, Option, Schema } from 'effect';
import { INSTALL_ARGS, lastLines } from '../check/index.ts';
import { isCloneFolder } from '../factory/clones/index.ts';
import {
  checkoutInstall,
  cutName,
  depsPlan,
  isModuleKey,
  lockfilePackages,
  inputsGiven,
  inside,
  lockfileParting,
  workspaceModules,
  ranShape,
  workspacePlan,
  worktreeDeps,
  type DepsListing,
  type Installed,
  type Provisioned,
} from './workspace.ts';
import { folderPlace, inputsRoot } from '../record/places.store.ts';
import { isRepositoryRun, type RepositoryRun, type Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';
import { lstatOf, runsDir } from '../record/record.store.ts';
import { countSpawn } from '../meter/tally.store.ts';
import type { Place } from '../place/place.store.ts';
import type { Followed, PlaceRequests } from '../place/place.ts';

/**
 * The real path of a repository run's repository, its symlinks resolved; undefined for a folder run, and for a repository no longer there
 * to resolve, so a filing that reads it goes on without it rather than stopping the pass.
 * @param run The run whose repository is resolved.
 */
export const realRepoOf = (run: Run) => {
  if (!isRepositoryRun(run)) return undefined;
  try {
    return fs.realpathSync(run.repo);
  } catch {
    return undefined;
  }
};

/** How long `npm ci` may take in a worktree before the run stops waiting and tells the step. */
const NPM_CI_TIMEOUT_MS = 10 * 60_000;

const execFileAsync = promisify(execFile);

/**
 * Where the worktree's `package-lock.json` asks for a tree the main checkout does not have on disk, or
 * null when links will do: `lockfileParting`, over a look at each package path the lockfile names. A package path that climbs out of the
 * repository (a `file:../` dependency's packages) parts: the plan never makes one in the worktree.
 *
 * A main checkout with no `node_modules` has no tree to part from and none to link — a clone Nemia keeps is installed before this is
 * asked (`keepCheckoutInstalled`), so that is a person's checkout nobody installed, or a clone whose install failed — so its lockfile is
 * compared byte for byte instead: a different one is installed in the worktree, and the same one leaves nothing to provision. A worktree
 * without a lockfile parts only from a main checkout that has one — a repository without one is not npm's, and links are all there is.
 * @param mainRoot The main checkout's root folder.
 * @param worktree The worktree's root folder.
 */
export function lockfileParts(mainRoot: string, worktree: string) {
  const read = (file: string) => {
    try {
      return fs.readFileSync(file, 'utf8');
    } catch {
      return null;
    }
  };
  const wanted = read(path.join(worktree, 'package-lock.json'));
  const mains = read(path.join(mainRoot, 'package-lock.json'));
  if (wanted === null) return mains === null ? null : 'package-lock.json';
  if (!fs.statSync(path.join(mainRoot, 'node_modules'), { throwIfNoEntry: false })?.isDirectory()) {
    return wanted === mains ? null : 'package-lock.json';
  }

  const lock = parsedLock(wanted);
  return lockfileParting(lock, installedAt(mainRoot, lock), 'worktree');
}

/**
 * Where the `package-lock.json` in a repository's checkout asks for a package its own
 * `node_modules` does not have on disk: the first package path they disagree on, or null. `lockfileParting`, so a package nested in a
 * workspace's `node_modules` is compared as it is installed, and so is a package path that climbs out of the repository (a `file:../`
 * dependency's packages), where the install put it.
 *
 * Null for a checkout with no lockfile, and for one with no `node_modules`: nobody installed a tree there to bring up to date.
 * @param repo The repository's checkout folder.
 */
export function checkoutParts(repo: string) {
  if (!fs.statSync(path.join(repo, 'node_modules'), { throwIfNoEntry: false })?.isDirectory()) return null;
  let text: string;
  try {
    text = fs.readFileSync(path.join(repo, 'package-lock.json'), 'utf8');
  } catch {
    return null;
  }
  const lock = parsedLock(text);
  return lockfileParting(lock, installedAt(repo, lock), 'checkout');
}

/**
 * What became of a checkout's own install at a cut: left as it was, installed (`because`, what made it due: `node_modules` where it had
 * none, or the first package path its lockfile parted from its tree at), or not installed, with the end of what npm said.
 */
export type CheckoutKept =
  | { readonly kept: 'untouched' }
  | { readonly kept: 'installed'; readonly because: string }
  | { readonly kept: 'failed'; readonly because: string; readonly error: string };

/**
 * A checkout Nemia cloned for the store `home`, installed when `checkoutInstall` says it is due — read from the disk at each call, never
 * remembered — so the worktrees cut from it are hardlinked from a current tree rather than each paying an `npm ci`, and one cut from a
 * clone nobody installed is not left with none. `npm install --no-save` (`INSTALL_ARGS`), never `npm ci`, which would empty the tree
 * under a check or a session running in the clone; npm replaces packages by rename, so a worktree cut before keeps the files it was cut
 * with. A person's checkout is never written. It does not throw: a failed install is said, and tried again at the next cut.
 * @param home The store's root folder.
 * @param repo The repository's checkout folder.
 */
export async function keepCheckoutInstalled(home: string, repo: string) {
  const tree = fs.statSync(path.join(repo, 'node_modules'), { throwIfNoEntry: false })?.isDirectory() ?? false;
  const due = checkoutInstall({
    cloned: isCloneFolder(home, repo),
    lockfile: fs.statSync(path.join(repo, 'package-lock.json'), { throwIfNoEntry: false })?.isFile() ?? false,
    tree,
    parting: tree ? checkoutParts(repo) : null,
  });
  if (!due.due) return { kept: 'untouched' } satisfies CheckoutKept;
  try {
    countSpawn();
    await execFileAsync('npm', [...INSTALL_ARGS], { cwd: repo, timeout: NPM_CI_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
    return { kept: 'installed', because: due.because } satisfies CheckoutKept;
  } catch (err) {
    const { stderr, message } = err as { stderr?: string; message?: string };
    return {
      kept: 'failed',
      because: due.because,
      error: lastLines(stderr?.trim() ? stderr : (message ?? String(err)), 10),
    } satisfies CheckoutKept;
  }
}

/**
 * What the run's log says of a checkout's own install: nothing where it was left as it was. Pure.
 * @param repo The repository's checkout folder, said in the note.
 * @param kept What came of the checkout's install (`keepCheckoutInstalled`).
 */
function keptNotes(repo: string, kept: CheckoutKept) {
  const why = (because: string) =>
    because === 'node_modules' ? 'it had no node_modules' : `its package-lock.json asks for ${because}, which its node_modules lacks`;
  if (kept.kept === 'installed') return [`node_modules: ${repo} installed with npm install --no-save — ${why(kept.because)}`];
  if (kept.kept === 'failed')
    return [
      `node_modules: ${repo} not installed — ${why(kept.because)}, and npm said: ${kept.error.split('\n').at(-1)}; the next cut tries again`,
    ];
  return [];
}

/** A package's `package.json`, as `installedAt` reads it: its version, where it names one. */
const versionIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ version: Schema.optional(Schema.String) })));

/** A lockfile's text, parsed; null where it does not parse, which `lockfileParting` reads as parting at `package-lock.json`. */
function parsedLock(text: string) {
  return Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text));
}

/**
 * What `root` has on disk at each package path a lockfile names: a link and where it leads from `root`, a package and its version (none
 * for a package without a manifest that reads), or null.
 *
 * `through`, for a worktree's own tree read against its lockfile: a link that leads out of `root` where the lockfile names a package, not
 * a link, is read as the package it leads to — a tree provisioned `linked` (main's packages linked where they could not be hardlinked) is
 * judged by what its links give, not taken to part at its first one.
 */
function installedAt(root: string, lock: unknown, through = false) {
  const installed: Record<string, Installed | null> = {};
  const packages = lockfilePackages(lock) ?? {};
  const real = through ? realOr(root) : root;
  for (const key of Object.keys(packages).filter(isModuleKey)) {
    const at = path.join(root, key);
    const st = lstatOf(at);
    if (!st) installed[key] = null;
    else if (st.isSymbolicLink() && !(through && !packages[key]?.link && leadsOut(real, at))) {
      installed[key] = {
        link: true,
        resolved: path
          .relative(root, path.resolve(path.dirname(at), fs.readlinkSync(at)))
          .split(path.sep)
          .join('/'),
      };
    } else {
      let version: string | undefined;
      try {
        version = Option.getOrUndefined(versionIn(fs.readFileSync(path.join(at, 'package.json'), 'utf8')))?.version;
      } catch {}
      installed[key] = { link: false, version };
    }
  }
  return installed;
}

/** The real path of `p`, or `p` where it is not there to resolve. */
function realOr(p: string) {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

/** Whether the link at `at` leads, resolved, to a path outside `realRoot`; a link that leads nowhere does not. */
function leadsOut(realRoot: string, at: string) {
  try {
    return !fs.realpathSync(at).startsWith(realRoot + path.sep);
  } catch {
    return false;
  }
}

/** Main's `node_modules`, listed for `depsPlan`: names and link targets, nothing below a package. */
function listDeps(modules: string) {
  if (!fs.statSync(modules, { throwIfNoEntry: false })?.isDirectory()) return null;
  const entriesOf = (dir: string) => {
    try {
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .map((d) => (d.isSymbolicLink() ? { name: d.name, link: fs.readlinkSync(path.join(dir, d.name)) } : { name: d.name }));
    } catch {
      return [];
    }
  };
  const entries = entriesOf(modules);
  const scopes = Object.fromEntries(
    entries.filter((e) => e.name.startsWith('@') && e.link === undefined).map((e) => [e.name, entriesOf(path.join(modules, e.name))]),
  );
  return { entries, scopes, bins: entriesOf(path.join(modules, '.bin')) };
}

/**
 * Main's own `node_modules` of each workspace folder the worktree's lockfile installs into (`workspaceModules`), listed for `depsPlan`
 * and keyed by the folder. A folder is left out where the worktree's is not a directory of its own — absent, or reached through a link,
 * which would have the plan write where it leads — where the worktree's `node_modules` there is a link, and where main has none.
 */
function nestedListings(mainRoot: string, worktree: string) {
  let text: string;
  try {
    text = fs.readFileSync(path.join(worktree, 'package-lock.json'), 'utf8');
  } catch {
    return {};
  }
  const root = fs.realpathSync(worktree);
  const listings: Record<string, DepsListing> = {};
  for (const folder of workspaceModules(parsedLock(text))) {
    const here = path.join(worktree, folder);
    if (!isOwnDirectory(here, path.join(root, folder)) || lstatOf(path.join(here, 'node_modules'))?.isSymbolicLink()) continue;
    const listing = listDeps(path.join(mainRoot, folder, 'node_modules'));
    if (listing) listings[folder] = listing;
  }
  return listings;
}

/** Whether `p` is a directory whose real path is `real`: there, and reached through no link. */
function isOwnDirectory(p: string, real: string) {
  try {
    return fs.realpathSync(p) === real && fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/**
 * What a hardlink to main's files meets where it cannot be made: another filesystem (`EXDEV`), or one that refuses them. On any of these,
 * provisioning links main's packages instead; any other failure is a failure.
 */
const HARDLINK_REFUSED = new Set(['EXDEV', 'EPERM', 'ENOTSUP']);

/**
 * Main's entry at `from`, made again at `to`: each directory made, each file hardlinked, each link copied as written and never followed —
 * so no loop, and nothing outside `from` is read. What it made, counted; a socket or a pipe is nobody's dependency, and left out.
 */
function hardlinkTree(from: string, to: string) {
  const st = fs.lstatSync(from);
  if (st.isSymbolicLink()) {
    fs.symlinkSync(fs.readlinkSync(from), to);
    return 1;
  }
  if (st.isDirectory()) {
    fs.mkdirSync(to);
    let made = 1;
    for (const name of fs.readdirSync(from)) made += hardlinkTree(path.join(from, name), path.join(to, name));
    return made;
  }
  if (st.isFile()) {
    fs.linkSync(from, to);
    return 1;
  }
  return 0;
}

/**
 * Give a worktree a `node_modules` of its own: `depsPlan`'s links and hardlinked packages, or `npm ci` when its lockfile differs.
 *
 * A worktree holds tracked files only, so without this a step that runs the tests fails on its first
 * command through no fault of its own. It is never one link to the main checkout's whole tree, which would
 * test a branch against main's workspace packages and hide a dependency the branch added. Hardlinks cost
 * no install, and keep every path inside the worktree, where a fenced step may read it; when the worktree's
 * `package-lock.json` asks for packages main has not installed they would be the wrong tree, so `npm ci`
 * installs one here, which the step is told (`depsLines`). Where a hardlink cannot be made — the store on
 * another filesystem — main's packages are linked, and the answer is `linked` with why: met by this call,
 * or read off a link an earlier pass left, after which every package left to make is linked too.
 *
 * Idempotent, so a pass that died halfway can run it again and a second call changes nothing: a tree npm
 * installed (it has `.package-lock.json`, which the plan never makes) is left alone here, and so is a
 * `node_modules` that is one link — a tree whose lockfile has moved past it is cleared first, before a filing, by
 * `keepWorktreeInstalled`, and then provisioned here as a new one; a tree the plan made gains only what it lacks, and
 * nothing already there is replaced or added to. A package is made under a dot name beside its place and
 * renamed into it whole, so one a pass died making is never taken for a package, and is made again. It
 * writes nothing under the main checkout. It does not throw: a tick that threw here would throw on every
 * pass after, and a step can run `npm ci` itself.
 * @param mainRoot The main checkout's root folder, whose packages are linked.
 * @param worktree The worktree's root folder, whose `node_modules` is made.
 */
export async function provisionDeps(mainRoot: string, worktree: string) {
  const modules = path.join(worktree, 'node_modules');
  if (lstatOf(modules)?.isSymbolicLink()) return { tree: 'shared' } satisfies Provisioned;
  if (lstatOf(path.join(modules, '.package-lock.json'))) return { tree: 'own', installed: false } satisfies Provisioned;

  if (lockfileParts(mainRoot, worktree)) {
    try {
      countSpawn();
      await execFileAsync('npm', ['ci', '--no-audit', '--no-fund'], {
        cwd: worktree,
        timeout: NPM_CI_TIMEOUT_MS,
        maxBuffer: 64 * 1024 * 1024,
      });
      return { tree: 'own', installed: true } satisfies Provisioned;
    } catch (err) {
      const { stderr, message } = err as { stderr?: string; message?: string };
      return { tree: 'failed', error: lastLines(stderr?.trim() ? stderr : (message ?? String(err)), 10) } satisfies Provisioned;
    }
  }

  const listing = listDeps(path.join(mainRoot, 'node_modules'));
  if (!listing) return { tree: 'absent' } satisfies Provisioned;
  let made = 0;
  let why: string | undefined;
  try {
    for (const action of depsPlan(mainRoot, worktree, listing, nestedListings(mainRoot, worktree))) {
      const there = lstatOf(action.path);
      if (there) {
        if (action.kind === 'tree' && there.isSymbolicLink() && fs.readlinkSync(action.path) === action.from)
          why ??= 'an earlier pass linked them';
        continue;
      }
      if (action.kind === 'dir') fs.mkdirSync(action.path);
      else if (action.kind === 'link') fs.symlinkSync(action.target, action.path);
      else if (why) fs.symlinkSync(action.from, action.path);
      else {
        const making = path.join(path.dirname(action.path), `.wf-making-${path.basename(action.path)}`);
        fs.rmSync(making, { recursive: true, force: true });
        try {
          hardlinkTree(action.from, making);
          fs.renameSync(making, action.path);
        } catch (err) {
          fs.rmSync(making, { recursive: true, force: true });
          const { code, syscall } = err as NodeJS.ErrnoException;
          if (syscall !== 'link' || !code || !HARDLINK_REFUSED.has(code)) throw err;
          why = (err as Error).message;
          fs.symlinkSync(action.from, action.path);
        }
      }
      made++;
    }
  } catch (err) {
    return { tree: 'failed', error: (err as Error).message } satisfies Provisioned;
  }
  return (why ? { tree: 'linked', made, why } : { tree: 'hardlinked', made }) satisfies Provisioned;
}

/** The notes a step's `node_modules` gives the run's log: installed with `npm ci`, not provisioned, or linked, not hardlinked. */
function depsNotes(deps: Provisioned) {
  if (deps.tree === 'own' && deps.installed)
    return ['node_modules: installed with npm ci — package-lock.json asks for packages the main checkout has not installed'];
  if (deps.tree === 'failed') return [`node_modules: not provisioned — ${deps.error.split('\n').at(-1)}`];
  if (deps.tree === 'linked')
    return [
      `node_modules: main's packages linked, not hardlinked — ${deps.why ?? 'unknown'}; a fenced step's reads under it leave its worktree and are denied`,
    ];
  return [];
}

/**
 * Where a worktree's `package-lock.json` asks for a package its own `node_modules` does not have on disk, as named: the first package path
 * they part at (`lockfileParting`), or null; a package path that climbs out of the repository parts, since it resolves into the store's
 * folder and not to the sibling. Read through each link that leaves the worktree (`installedAt`'s `through`), so a tree whose
 * packages are main's, linked, parts only where main's do. Null for a worktree with no lockfile, and for one with no `node_modules` of its
 * own: there is no tree of its own to part.
 * @param worktree The worktree's root folder.
 */
export function worktreeParts(worktree: string) {
  if (!fs.lstatSync(path.join(worktree, 'node_modules'), { throwIfNoEntry: false })?.isDirectory()) return null;
  let text: string;
  try {
    text = fs.readFileSync(path.join(worktree, 'package-lock.json'), 'utf8');
  } catch {
    return null;
  }
  const lock = parsedLock(text);
  return lockfileParting(lock, installedAt(worktree, lock, true), 'worktree');
}

/** Where a worktree's cleared `node_modules` wait to be removed, under the store's `worktrees/`: a rename into it is atomic. */
const CLEARING = '.clearing';

/**
 * The `node_modules` a worktree holds of its own: its root's, and that of each workspace folder its lockfile installs into
 * (`workspaceModules`) — where the folder is the worktree's own directory and its `node_modules` a directory, never a link. Read from the
 * disk now.
 * @param worktree The worktree's root folder.
 */
export function depsFolders(worktree: string) {
  const root = fs.realpathSync(worktree);
  let lock: unknown = null;
  try {
    lock = parsedLock(fs.readFileSync(path.join(worktree, 'package-lock.json'), 'utf8'));
  } catch {}
  const found: string[] = [];
  for (const folder of workspaceModules(lock)) {
    const modules = path.join(worktree, folder, 'node_modules');
    if (isOwnDirectory(path.join(worktree, folder), path.join(root, folder)) && lstatOf(modules)?.isDirectory()) found.push(modules);
  }
  const top = path.join(worktree, 'node_modules');
  if (lstatOf(top)?.isDirectory()) found.push(top);
  return found;
}

/**
 * A worktree's `node_modules` cleared, to be provisioned again (`depsFolders`): each is renamed whole into `<home>/worktrees/.clearing/`,
 * which is atomic, so a filing that comes in at that moment finds none and provisions a new tree, and then removed, off the event loop.
 * Removing unlinks: a file hardlinked from the checkout keeps its content there, and a link is never followed. A removal that was cut
 * short is finished by `emptyClearing`. Answers how many it cleared.
 * @param home The store's root folder, whose `worktrees/.clearing` takes what is cleared.
 * @param worktree The worktree's root folder.
 */
export async function clearDeps(home: string, worktree: string) {
  const waiting = path.join(home, 'worktrees', CLEARING);
  const moved: string[] = [];
  for (const modules of depsFolders(worktree)) {
    fs.mkdirSync(waiting, { recursive: true });
    const to = path.join(waiting, `${Date.now().toString(36)}-${randomUUID()}`);
    fs.renameSync(modules, to);
    moved.push(to);
  }
  await Promise.all(moved.map((to) => fs.promises.rm(to, { recursive: true, force: true })));
  return moved.length;
}

/**
 * What a cleared `node_modules` left in `<home>/worktrees/.clearing/` removed, where a removal was cut short by the daemon's end.
 * @param home The store's root folder.
 */
export async function emptyClearing(home: string) {
  const waiting = path.join(home, 'worktrees', CLEARING);
  const left = await fs.promises.readdir(waiting).catch(() => []);
  await Promise.all(left.map((name) => fs.promises.rm(path.join(waiting, name), { recursive: true, force: true })));
}

/**
 * What a filing in a worktree did to its `node_modules` (`keepWorktreeInstalled`): provisioned where it had none, or cleared and
 * provisioned again where its lockfile parted from it (`because`, where), with the checkout's own install beside it and what the tree
 * turned out to be.
 */
export type Reinstalled = {
  readonly act: 'provision' | 'reprovision';
  readonly because: string;
  readonly kept: CheckoutKept;
  readonly deps: Provisioned;
  readonly ms: number;
};

/**
 * One of run `runId`'s worktrees, its `node_modules` brought to what its `package-lock.json` names before a step, a try, a round or a
 * check is filed in it: read from the disk at each call, never from what the cut left (`worktreeParts`), and decided by `worktreeDeps`.
 * Where it is due, a tree it has is cleared, and the worktree is provisioned as a cut provisions one: the checkout of a clone Nemia keeps
 * brought current first (`keepCheckoutInstalled`), then hardlinked from it, or `npm ci` where it does not have what the lockfile asks for
 * (`provisionDeps`). Undefined where nothing was due.
 *
 * Only a worktree under the store's `worktrees/<run>/`, and neither the repository's checkout nor a folder inside it, is ever written; a
 * `node_modules` that is one link (`shared`) is left as it is. It does not throw: a failed install is said in `deps`, and tried again
 * at the next filing.
 * @param home The store's root folder.
 * @param runId The run's id, whose `worktrees/<run>/` alone is written.
 * @param repo The repository's checkout folder.
 * @param worktree The worktree's root folder.
 * @param absentOnly Whether to act only where the worktree has no `node_modules`, as for a session held open that is answered: a tree it
 *   has is never cleared under it, and one a daemon's sweep cleared is provisioned again.
 */
export async function keepWorktreeInstalled(home: string, runId: string, repo: string, worktree: string, absentOnly = false) {
  const modules = lstatOf(path.join(worktree, 'node_modules'));
  const tree = !modules ? 'none' : modules.isSymbolicLink() ? 'shared' : 'own';
  if (absentOnly && tree !== 'none') return undefined satisfies Reinstalled | undefined;
  const due = worktreeDeps({
    ours: isRunWorktree(home, runId, repo, worktree),
    lockfile: fs.statSync(path.join(worktree, 'package-lock.json'), { throwIfNoEntry: false })?.isFile() ?? false,
    tree,
    parting: tree === 'own' ? worktreeParts(worktree) : null,
  });
  if (due.act === 'keep') return undefined satisfies Reinstalled | undefined;
  const began = Date.now();
  if (due.act === 'reprovision') {
    try {
      await clearDeps(home, worktree);
    } catch (err) {
      return {
        ...due,
        kept: { kept: 'untouched' },
        deps: { tree: 'failed', error: (err as Error).message },
        ms: Date.now() - began,
      } satisfies Reinstalled | undefined;
    }
  }
  const kept = await keepCheckoutInstalled(home, repo);
  const provisioned = await provisionDeps(repo, worktree);
  const deps: Provisioned = kept.kept === 'failed' && provisioned.tree === 'absent' ? { tree: 'failed', error: kept.error } : provisioned;
  return { ...due, kept, deps, ms: Date.now() - began } satisfies Reinstalled | undefined;
}

/** Whether `worktree` lies, by real path, under the store's `worktrees/<runId>/`, and is neither `repo` nor inside it. */
function isRunWorktree(home: string, runId: string, repo: string, worktree: string) {
  try {
    const real = fs.realpathSync(worktree);
    const repoReal = realOr(repo);
    return inside(realOr(path.join(home, 'worktrees', runId)), real) !== null && real !== repoReal && inside(repoReal, real) === null;
  } catch {
    return false;
  }
}

/**
 * What the run's log says of a worktree's `node_modules` brought to its lockfile before a filing (`keepWorktreeInstalled`): that it was
 * provisioned again and where its lockfile parted from it, or that it had none; in each, the seconds it took, then the checkout's own
 * install and the tree's notes as a cut says them. Pure.
 * @param repo The repository's checkout folder, said in the notes.
 * @param r What came of the worktree's `node_modules` (`keepWorktreeInstalled`).
 */
export function reinstalledNotes(repo: string, r: Reinstalled) {
  const seconds = (r.ms / 1000).toFixed(1);
  return [
    ...(r.act === 'reprovision'
      ? [`node_modules: provisioned again in ${seconds} s — its package-lock.json asks for ${r.because}, which its node_modules lacked`]
      : [`node_modules: provisioned in ${seconds} s — it had none`]),
    ...keptNotes(repo, r.kept),
    ...depsNotes(r.deps),
  ];
}

/**
 * A step's workspace as it was made: where, on what line of work, the paths its merge left conflicted with the place's words for seeing
 * them (`say.conflicts`), only where there are some, its dependencies, and notes.
 */
export type Cut = {
  readonly workspace: string;
  readonly branch?: string;
  readonly merge?: { readonly conflicts: readonly string[]; readonly say: string };
  readonly deps?: Provisioned;
  readonly notes: readonly string[];
};

/**
 * Why a step's workspace was not made: in words for the run's log, the place's own words alone (`why`), and whether what it was to be made
 * from is gone.
 */
export type Uncut = { readonly uncut: string; readonly why: string; readonly gone: boolean };

/** A step's workspace made, or why it was not. */
export type CutOutcome = { readonly cut: Cut } | Uncut;

/**
 * What the run's log says of step `name`'s workspace: the notes of its cut, or why it was not cut.
 * @param name The step's name, each note said under it.
 * @param made What came of the cut: its notes, or why it was not cut.
 */
export const cutNotes = (name: string, made: CutOutcome) =>
  ('cut' in made ? made.cut.notes : [made.uncut]).map((note) => `${name}: ${note}`);

/** Why a step's workspace was not made. */
const uncut = (why: string, gone = false) => ({ uncut: `not cut — ${why}`, why, gone }) satisfies Uncut;

/** Whether `made` is `at` itself, by real path; false where either is not there to resolve. */
function madeAt(made: string, at: string) {
  try {
    return fs.realpathSync(made) === fs.realpathSync(at);
  } catch {
    return false;
  }
}

/**
 * What `place` answers when asked to cut `request` (`make`, off the event loop): the workspace it made, or why there is none, in words
 * for the run's log — its refusal, why it was not heard, or an answer that names a workspace other than `at`, or that does not say it made
 * the copy `given` asked, either read as unread: a step is never filed where nobody cut it, nor told of a copy nobody made.
 */
const madeBy = Effect.fn('madeBy')(function* (place: Place, request: PlaceRequests['make']) {
  const outcome = yield* place.ask('make', request);
  if ('refused' in outcome) return uncut(`the place refused: ${outcome.refused}`, outcome.sourceGone === true);
  if ('unread' in outcome) return uncut(`the place's make was not heard: ${outcome.unread.said}; asked again on the next pass`);
  if (!madeAt(outcome.answer.workspace, request.at))
    return uncut(
      `the place's make answered ${outcome.answer.workspace}, where it was asked for ${request.at}: read as not heard, and asked again on the next pass`,
    );
  if (request.given && outcome.answer.given !== request.given.to)
    return uncut(
      `the place's make did not say it copied ${request.given.from} to ${request.given.to}, which it was asked: read as not heard, and asked again on the next pass`,
    );
  return { made: outcome.answer } as const;
});

/**
 * What the run's log says of a checkout `follow` answered of, in the place's words: nothing where nothing was to be said. Pure.
 * @param repo The repository's checkout folder, said in the note.
 * @param followed What `follow` answered of the checkout.
 */
function followedNotes(repo: string, followed: Followed) {
  if (followed.state === 'fast-forwarded')
    return [
      `base: ${repo} fast-forwarded from ${followed.from.slice(0, 12)} to ${followed.to.slice(0, 12)}, where ${followed.upstream} is`,
    ];
  if (followed.state === 'left' || followed.state === 'unfetched') return [`base: ${followed.message}`];
  return [];
}

/**
 * The checkout of `repo` brought up to its remote by `place` (`follow`, off the event loop), before a step works from it: what the run's
 * log says of it. A refusal, or a follow not heard, is said and keeps no step from being cut: it is asked again before the next one.
 */
const followedBy = Effect.fn('followedBy')(function* (place: Place, repo: string) {
  const outcome = yield* place.ask('follow', { repo });
  if ('refused' in outcome) return [`base: ${repo} was not brought up to its remote — the place refused: ${outcome.refused}`];
  if ('unread' in outcome)
    return [
      `base: ${repo} was not brought up to its remote — the place's follow was not heard: ${outcome.unread.said}; asked again before the next step`,
    ];
  return followedNotes(repo, outcome.answer);
});

/**
 * The workspace a step runs in, made real: `{ cut }`, or `{ uncut }` with why, for the run's log, when the place made none.
 *
 * A folder run's steps work in folders the run makes, and nothing here is git's (`places.store.ts`). Without
 * isolation every step works in the repository itself, which is safe only as `validate` refuses a
 * workflow that could run two steps at once in that mode.
 *
 * `inherit` costs nothing — the step continues where the last one left off. `fork` and `merge` are cut by the run's place, its `make` asked
 * off the event loop of `place`, for a workspace of their own at `<home>/worktrees/<run>/<leaf>` on the branch its place names for the run
 * and the leaf, the leaf `cutName` gives it — `run` for the run's own line of work, one workspace and one branch per card, and the step's
 * own name for a fork beside it or a fan-in's merge — merged with the line of work of each other step a merge waits on: what stops two
 * concurrent steps from editing the same directory. A workspace already cut is taken up where it stands, by the place. Where the run was
 * handed files or cards (`inputsGiven`), the place is asked to copy the run's `inputs/` into the workspace too, at `given/inputs`, anew on
 * every cut, a take-up included, out of what a hand-off commits; a step that continues a worktree finds the copy its cut made. A merge that
 * conflicts is left conflicted, its paths answered (`conflicts`) for the step's brief: resolving it is the job. The dependencies are
 * provisioned after, in the workspace the place made, on the merged tree and its lockfile — once a checkout Nemia cloned has its own
 * install brought current (`keepCheckoutInstalled`), so they are hardlinked from it; a clone whose install failed and has no tree to
 * link gives the step `failed`, which its brief says, rather than nothing. A workspace already cut, and one a step inherits, is read
 * against its lockfile first, and provisioned again where they part (`keepWorktreeInstalled`).
 *
 * Before any of it, a run that cuts worktrees has its place bring the repository's checkout up to its remote (`follow`): the base a step
 * merges (`main-worktree/HEAD` in git's words) is then the remote's, whoever merged into it, and a checkout that cannot be moved is left
 * as it is and said in the notes, what to do with it. A run without isolation works in the checkout itself, and is never moved under it.
 *
 * A step is cut from the parents that ran (`ranShape`): a condition cuts no worktree, so a step after one is cut as if it followed the
 * condition's first parent, and a parent never filed — skipped, off the route taken — is left out, so a fan-in merges only what ran and
 * forks from the one parent that did.
 */
export const workspaceFor = Effect.fn('workspaceFor')(function* (
  home: string,
  run: Run,
  frozen: readonly StepSpec[],
  routed: StepSpec,
  place: Place,
) {
  const { steps, step } = ranShape(run, frozen, routed);
  const plan = workspacePlan(steps, step);
  const cut = (made: Cut) => ({ cut: made });
  if (!isRepositoryRun(run)) return cut(folderPlace(runsDir(home)).make(run, plan, step.name));
  const of = (name: string) => {
    const s = run.steps[name];
    if (!s?.workspace || !s.branch) throw new Error(`${step.name}: ${name} has no workspace yet`);
    return s as { workspace: string; branch: string };
  };
  if (!run.isolate) return cut({ workspace: run.repo, branch: run.branch, notes: [] });
  const followed = yield* followedBy(place, run.repo);
  if (plan.kind === 'inherit') {
    const parent = of(plan.from);
    const again = yield* Effect.promise(() => keepWorktreeInstalled(home, run.id, run.repo, parent.workspace));
    return cut({
      workspace: parent.workspace,
      branch: parent.branch,
      ...(again ? { deps: again.deps } : {}),
      notes: [...followed, ...(again ? reinstalledNotes(run.repo, again) : [])],
    });
  }
  const to = inputsGiven(run);
  const cutAt = path.join(home, 'worktrees', run.id, cutName(frozen, routed));
  const tookUp = fs.existsSync(cutAt);
  const asked = yield* madeBy(place, {
    repo: run.repo,
    at: cutAt,
    run: run.id,
    leaf: cutName(frozen, routed),
    from: plan.kind === 'merge' ? of(plan.from).branch : plan.from ? of(plan.from).branch : run.baseRef,
    also: plan.kind === 'merge' ? plan.also.map((other) => of(other).branch) : [],
    ...(to ? { given: { from: inputsRoot(runsDir(home), run.id), to } } : {}),
  });
  if (!('made' in asked)) return asked;
  const { made } = asked;
  const again = yield* Effect.promise(() => keepWorktreeInstalled(home, run.id, run.repo, made.workspace));
  const kept = again?.kept ?? (yield* Effect.promise(() => keepCheckoutInstalled(home, run.repo)));
  const provisioned = again?.deps ?? (yield* Effect.promise(() => provisionDeps(run.repo, made.workspace)));
  const deps: Provisioned = kept.kept === 'failed' && provisioned.tree === 'absent' ? { tree: 'failed', error: kept.error } : provisioned;
  return cut({
    workspace: made.workspace,
    branch: made.branch,
    ...(made.conflicts.length ? { merge: { conflicts: made.conflicts, say: place.declared.say.conflicts } } : {}),
    deps,
    notes: [
      ...followed,
      ...made.notes,
      ...(again && (again.act === 'reprovision' || tookUp)
        ? reinstalledNotes(run.repo, again)
        : [...keptNotes(run.repo, kept), ...depsNotes(deps)]),
    ],
  });
});

/**
 * A worktree of `run` that was made before and is gone, made again at the same path on its branch as the branch stands, with what
 * `.worktreeinclude` lists and the run's inputs copied in as a cut copies them: the place's notes, or why it was not. Its dependencies are
 * the caller's to give, as before any filing.
 * @param home The store's root folder.
 * @param run The run whose worktree it is.
 * @param workspace The worktree's path, as the run's record names it.
 * @param place The run's place.
 */
export const workspaceAgain = Effect.fn('workspaceAgain')(function* (home: string, run: RepositoryRun, workspace: string, place: Place) {
  const to = inputsGiven(run);
  const asked = yield* madeBy(place, {
    repo: run.repo,
    at: workspace,
    run: run.id,
    leaf: path.basename(workspace),
    from: run.baseRef,
    also: [],
    again: true,
    ...(to ? { given: { from: inputsRoot(runsDir(home), run.id), to } } : {}),
  });
  return 'made' in asked ? { notes: asked.made.notes } : asked;
});
