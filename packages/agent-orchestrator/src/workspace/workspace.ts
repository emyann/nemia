/**
 * What a fresh worktree needs that git did not give it — the pure half.
 *
 * A worktree holds tracked files only. Two things fill the rest in: what `.worktreeinclude` lists, which the run's place copies when it
 * cuts the worktree (`make`), and its `node_modules`, decided here from names and applied by `worktree.store.ts`, which reads the disk
 * this file never touches:
 *
 * - **`node_modules`, per worktree.** npm workspaces are links whose real path is the main checkout, so
 *   one link to main's whole tree would have a worktree's apps import main's packages, and a branch's
 *   change be tested against main's. `depsPlan` gives the worktree a `node_modules` of its own: a
 *   workspace package is a link to the worktree's own copy, and every other package is main's,
 *   copied file by file into a directory of the worktree's — and so is each workspace's own
 *   `node_modules`, where npm nests a package one workspace needs a copy of (`workspaceModules`). When
 *   the branch's lockfile asks for a tree main has not installed, main's would lie, and the runner runs
 *   `npm ci` instead (`lockfileParting`).
 * - **The checkout's own install, first.** A checkout Nemia cloned (under the store's `clones/`) is Nemia's, and nobody else installs
 *   it: before its worktrees are given theirs, its own `node_modules` is installed where it has none, or where its lockfile has moved past
 *   it (`checkoutInstall`, proved by `contracts/checkout-install.contract.ts`). A person's checkout is never written.
 * - **Kept current, at each filing.** A step merges its base and the branch's lockfile moves while the worktree's tree stays the one the
 *   cut gave it, so before the run files a step, a try, a round or a check in one of its worktrees, it reads the tree against the
 *   lockfile again and provisions it anew where they part (`worktreeDeps`, proved by `contracts/worktree-deps.contract.ts`).
 *
 *   Copied, not hardlinked, because a hardlinked file is one inode with main's: a session that may write its worktree would change
 *   the file every other worktree and the checkout run. Not linked, because a link out of the worktree is a path out of the step's
 *   working directory: Claude Code allows a read through a symlink only when the link and its target both match, so a `dontAsk` job is
 *   denied `Read`, `Grep` and `ls` under a linked `node_modules` with no prompt.
 *
 * The same file says where a step works (`workspacePlan`, `givenPlan`) and where a command, a script condition and a wait node
 * stand (`homeOf`), what the cut it works in is called (`cutName`, `LINE_NAME`) and which finished steps hand their work off on a pass
 * (`handOffDue`).
 */
import path from 'node:path';
import { isJoin } from '../joined/index.ts';
import { conditionOf, routesTo, type StepSpec } from '../step/step.ts';
import { placeOf, type Run, type TaskPhase } from '../record/record.ts';
import type { CheckoutInstallOf } from '../../contracts/checkout-install.contract.ts';
import type { WorktreeDepsOf } from '../../contracts/worktree-deps.contract.ts';
import type { CommandHome } from '../../contracts/command-home.contract.ts';
import type { LineShared } from '../../contracts/line-shared.contract.ts';
import type { InputsGiven } from '../../contracts/inputs-given.contract.ts';
import type { RoutedApart } from '../../contracts/routed-apart.contract.ts';

export type { GivenInputs } from '../../contracts/inputs-given.contract.ts';

/** One entry of a `node_modules` directory as the runner read it: its name, and a link's target as written. */
type DepEntry = { name: string; link?: string };

/**
 * The main checkout's `node_modules`, listed: its top-level entries, the entries of each `@scope`
 * directory, and those of `.bin`. A listing, not a tree: nothing below a package is read.
 */
export type DepsListing = {
  entries: readonly DepEntry[];
  scopes: Readonly<Record<string, readonly DepEntry[]>>;
  bins: readonly DepEntry[];
};

/**
 * One thing to make in the worktree: a directory of its own, a link — its target written as given — or a `tree`, main's entry at `from`
 * made again at `path` with every file copied and every link inside it copied as written, never followed.
 */
type DepsAction =
  | { kind: 'dir'; path: string }
  | { kind: 'link'; path: string; target: string }
  | { kind: 'tree'; path: string; from: string };

/**
 * What a worktree's `node_modules` turned out to be. `worktree.store.ts`'s `provisionDeps` returns it.
 *
 * - `copied`: made from `depsPlan`, main's packages copied; `made` is how many entries this call added, so 0 on a second call.
 * - `own`: a tree npm installed here, because the lockfile asks for one main has not installed; `installed`: a task just ran `npm ci`.
 * - `failed`: it could not be made: `npm ci` ended badly, or a package could not be copied.
 * - `absent`: the main checkout has no `node_modules`, and the lockfiles agree: nothing to provision.
 * - `shared`: `node_modules` is one link to a whole tree: left as it is.
 */
export type Provisioned =
  | { tree: 'copied'; made: number }
  | { tree: 'own'; installed: boolean }
  | { tree: 'failed'; error: string }
  | { tree: 'absent' }
  | { tree: 'shared' };

/**
 * Whether a repository's own checkout is installed before its worktrees are given their `node_modules`, and why: a clone Nemia keeps,
 * with a lockfile, and no `node_modules` or one its lockfile parts from. A person's checkout, and one that is not npm's, never.
 * @param seen What the runner saw of the checkout: whether Nemia cloned it, its lockfile, its `node_modules` and where the lockfile parts
 * from it.
 */
export const checkoutInstall: CheckoutInstallOf = (seen) => {
  if (!seen.cloned || !seen.lockfile) return { due: false };
  if (!seen.tree) return { due: true, because: 'node_modules' };
  return seen.parting === null ? { due: false } : { due: true, because: seen.parting };
};

/**
 * What the run does with one of its worktrees' `node_modules` before it files a step, a try, a round or a check there: provisioned as a
 * cut provisions it where it has none, cleared and provisioned again where its lockfile parts from it, and left as it is otherwise — and
 * always where it is not the run's own worktree, not npm's, or one link to a whole tree.
 * @param seen What the runner saw of the worktree: whether it is the run's own, its lockfile, its `node_modules` and where the lockfile
 * parts from it.
 */
export const worktreeDeps: WorktreeDepsOf = (seen) => {
  if (!seen.ours || !seen.lockfile || seen.tree === 'shared') return { act: 'keep' };
  if (seen.tree === 'none') return { act: 'provision', because: 'node_modules' };
  return seen.parting === null ? { act: 'keep' } : { act: 'reprovision', because: seen.parting };
};

/**
 * `p` relative to `root` when it lies strictly inside it, else null.
 * @param root The folder.
 * @param p The path asked about.
 */
export const inside = (root: string, p: string) => {
  const rel = path.relative(root, p);
  return rel && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel) ? rel : null;
};

/**
 * The worktree's `node_modules`, as actions, from a listing of main's — and of each workspace's own, `nested`, keyed by the workspace's
 * folder (`workspaceModules`), planned after the root's under the same rules at `<worktree>/<folder>/node_modules`.
 *
 * - **A workspace package** — an entry of main's that is a link into the main checkout itself, outside
 *   its `node_modules` (`packages/*`, `apps/*` here) — is linked to the same path in the worktree, the
 *   relative link npm writes. That is the whole point: the worktree resolves its own copy. A package the
 *   branch does not have becomes a link to nothing, which is true of the branch.
 * - **Every other package** is main's, as a `tree`: a directory of the worktree's whose files are main's,
 *   copied — no install, no inode shared, and every path inside the worktree. A package main has as a
 *   link that leads elsewhere (`npm link`) is linked where main's leads.
 * - **An `@scope` directory is the worktree's own**, holding a package each, and so is **`.bin`**, whose
 *   links are written as npm wrote them (`../vite/bin/vite.js`), so each resolves in the worktree: a bin
 *   of a workspace package through its link to the branch's file, every other bin to the worktree's
 *   copies of main's. Linked whole, either would let `npm install` in the worktree write main's tree.
 * - **Every other dot entry is left out** — `.package-lock.json`, `.vite-temp`, `.cache` — because it
 *   belongs to the tree it is in, and a tool writing it through a link would write main's. That is also
 *   how the runner tells a tree npm installed (it has `.package-lock.json`) from one this plan made.
 * @param mainRoot The main checkout's root folder.
 * @param worktree The worktree's root folder.
 * @param main The listing of the main checkout's root `node_modules`.
 * @param nested The listing of each workspace's own `node_modules`, by the workspace's folder; none by default.
 */
export function depsPlan(mainRoot: string, worktree: string, main: DepsListing, nested: Readonly<Record<string, DepsListing>> = {}) {
  return [
    ...modulesPlan(mainRoot, worktree, '', main),
    ...Object.keys(nested)
      .sort()
      .flatMap((folder) => {
        const listing = nested[folder];
        return listing ? modulesPlan(mainRoot, worktree, folder, listing) : [];
      }),
  ];
}

/** One `node_modules` of `depsPlan`'s, the one in `folder` (`''` for the root's), from main's listing of it. */
function modulesPlan(mainRoot: string, worktree: string, folder: string, main: DepsListing) {
  const rootModules = path.join(mainRoot, 'node_modules');
  const mainModules = path.join(mainRoot, folder, 'node_modules');
  const modules = path.join(worktree, folder, 'node_modules');
  const actions: DepsAction[] = [{ kind: 'dir', path: modules }];
  const inModules = (p: string) => [rootModules, mainModules].some((m) => p === m || inside(m, p));

  const place = (name: string, entry: DepEntry) => {
    const at = path.join(modules, name);
    const from = path.join(mainModules, name);
    if (entry.link === undefined) {
      actions.push({ kind: 'tree', path: at, from });
      return;
    }
    const resolved = path.resolve(path.dirname(from), entry.link);
    const inRepo = inside(mainRoot, resolved);
    actions.push(
      inRepo && !inModules(resolved)
        ? { kind: 'link', path: at, target: path.relative(path.dirname(at), path.join(worktree, inRepo)) }
        : { kind: 'link', path: at, target: from },
    );
  };

  for (const entry of main.entries) {
    if (entry.name.startsWith('.')) continue;
    if (entry.name.startsWith('@') && entry.link === undefined) {
      actions.push({ kind: 'dir', path: path.join(modules, entry.name) });
      for (const child of main.scopes[entry.name] ?? []) place(path.join(entry.name, child.name), child);
      continue;
    }
    place(entry.name, entry);
  }

  if (main.entries.some((e) => e.name === '.bin')) {
    const bins = path.join(modules, '.bin');
    actions.push({ kind: 'dir', path: bins });
    for (const bin of main.bins) {
      const at = path.join(bins, bin.name);
      actions.push(
        bin.link === undefined
          ? { kind: 'tree', path: at, from: path.join(mainModules, '.bin', bin.name) }
          : { kind: 'link', path: at, target: bin.link },
      );
    }
  }
  return actions;
}

/** A `packages` entry of a lockfile, as far as telling two trees apart needs. */
type LockEntry = { version?: string; resolved?: string; link?: boolean; optional?: boolean };

/** What the main checkout has on disk at a lockfile's package path: a link and where it leads, or a package and its version. */
export type Installed = { link: true; resolved: string } | { link: false; version?: string };

/**
 * Whether a lockfile key names an installed package — `node_modules/a`, `node_modules/a/node_modules/b`, `apps/web/node_modules/c`.
 * @param key The lockfile's package path.
 */
export const isModuleKey = (key: string) => key.startsWith('node_modules/') || key.includes('/node_modules/');

/**
 * The folder whose `node_modules` a lockfile's package path installs into: `''` for the root's, a workspace's folder (`apps/web` of
 * `apps/web/node_modules/a`), or null for a folder the plan never makes — absolute, climbing out with `..`, or inside a `node_modules`.
 */
const moduleFolder = (key: string) => {
  if (key.startsWith('node_modules/')) return '';
  const folder = key.slice(0, key.indexOf('/node_modules/'));
  return folder.split('/').every((s) => s && s !== '.' && s !== '..' && s !== 'node_modules') ? folder : null;
};

/**
 * The workspace folders whose own `node_modules` a lockfile installs into, sorted: `['apps/web']`. None for what is not a lockfile.
 * @param lock The lockfile, as parsed.
 */
export function workspaceModules(lock: unknown) {
  const folders = Object.keys(lockfilePackages(lock) ?? {})
    .filter(isModuleKey)
    .map(moduleFolder)
    .filter((folder): folder is string => !!folder);
  return [...new Set(folders)].sort();
}

/**
 * A lockfile's `packages`, or null when it has none — which is to say, it is not a lockfile.
 * @param lock The lockfile, as parsed.
 */
export const lockfilePackages = (lock: unknown) => {
  const packages = (lock as { packages?: unknown } | null)?.packages;
  return packages && typeof packages === 'object' ? (packages as Record<string, LockEntry>) : null;
};

/**
 * Whether a package the lockfile names parts from what is on disk at its path.
 * @param entry The lockfile's entry for the package.
 * @param there What is on disk at its path; null or undefined where nothing is.
 */
function partsFrom(entry: LockEntry | undefined, there: Installed | null | undefined) {
  if (!there) return !entry?.optional;
  return entry?.link ? !there.link || there.resolved !== entry.resolved : there.link || there.version !== entry?.version;
}

/**
 * Where the tree a worktree's lockfile asks for parts from the tree the main checkout has installed: the
 * first package path they disagree on, or null when links to main's tree give the worktree what its
 * lockfile names.
 *
 * `installed` is what is on disk in the main checkout at each of the lockfile's package paths, read by
 * the runner — not main's `package-lock.json`, and not npm's record of the tree either. The links point at
 * what is on disk, a lockfile can be ahead of it (merged in, with no install since), and
 * `npm install --package-lock-only` rewrites `node_modules/.package-lock.json` to name packages it did
 * not install.
 *
 * A package parts when main does not have it, when one side is a link and the other is not, when a link
 * leads elsewhere, or when the versions differ, whether it is at the root or nested in a workspace's own
 * `node_modules`, which `depsPlan` gives the worktree as it gives the root's. So does one in a folder the plan never makes
 * (`workspaceModules`): outside the repository, though main has it; that is for a worktree (`at`), whose plan never
 * makes such a folder, and a checkout compares it where it is installed, like the rest. An optional package main does not have is not a
 * difference: it is a platform build this machine did not take. A package main has and the lockfile does not name is not looked for. A
 * lockfile that did not parse parts at `package-lock.json`.
 * @param wanted The worktree's lockfile, as parsed.
 * @param installed What is on disk in the main checkout at each of the lockfile's package paths; null or undefined where nothing is.
 * @param at Whose tree the lockfile is read against: `'worktree'` for a worktree given main's tree, where a package path that
 * climbs out of the repository parts; `'checkout'` for a checkout's own tree, where it is compared as installed.
 */
export function lockfileParting(
  wanted: unknown,
  installed: Readonly<Record<string, Installed | null | undefined>>,
  at: 'checkout' | 'worktree',
) {
  const want = lockfilePackages(wanted);
  if (!want) return 'package-lock.json';
  for (const [key, entry] of Object.entries(want)) {
    if (!isModuleKey(key)) continue;
    if (at === 'worktree' && moduleFolder(key) === null) return key;
    if (partsFrom(entry, installed[key])) return key;
  }
  return null;
}

/**
 * What a step is told of its `node_modules`, under `## Where to look` — only when the run did more than
 * copy it: a tree of its own that `npm ci` installed, or one it could not make.
 * @param deps What the run made of the step's `node_modules`; undefined where it made nothing.
 */
export function depsLines(deps: Provisioned | undefined) {
  if (deps?.tree === 'own') {
    return [
      "Its `node_modules` is its own: this branch's `package-lock.json` asks for packages the main checkout has not",
      'installed, so the run installed them with `npm ci` before you started. `npm install`',
      "here changes this tree and nobody else's.",
    ];
  }
  if (deps?.tree === 'failed') {
    return [
      "The run could not provision this worktree's `node_modules`:",
      '',
      '```',
      deps.error,
      '```',
      '',
      'Run `npm ci` here before anything that needs a dependency.',
    ];
  }
  return [];
}

/**
 * The steps whose leftovers the run commits on this pass. Pure.
 *
 * Every FINISHED step — succeeded, failed or stopped. A failed step still blocks what follows; handing
 * it off keeps its work on its branch, where `nemia decide` can show it, instead of only in a worktree
 * that gets removed (engine open issue 2).
 *
 * And only until its check is filed. The check judges the tree the step handed on; whatever the suite
 * leaves behind — coverage, a cache, a temp file — is the suite's, and committing it on a later pass
 * would put it on the branch under the step's name.
 *
 * Nor once a step that waits on it has been filed in the same workspace — a follower that inherits
 * it. The directory is that step's now: its work in progress,
 * and later its own check's litter, are in it. Handing the step off before its follower is filed is
 * enough, and `advance` does that in the same pass that files the follower.
 *
 * And once for each try (`handedOff`): what is in the workspace after the hand-off is a person's, or
 * the next step's, and not this step's to sign.
 * @param steps The run's workflow.
 * @param run The run whose steps are read.
 * @param phaseOf The phase of a task, by its id.
 */
export function handOffDue(steps: readonly StepSpec[], run: Run, phaseOf: (taskId: string) => TaskPhase) {
  const finished = ['succeeded', 'failed', 'stopped'];
  return Object.entries(run.steps)
    .filter(
      ([name, s]) =>
        s.taskId &&
        s.workspace &&
        !s.check &&
        s.handedOff !== s.taskId &&
        finished.includes(phaseOf(s.taskId)) &&
        ![...downstreamOf(steps, name)].some((later) => run.steps[later]?.taskId && run.steps[later]?.workspace === s.workspace),
    )
    .map(([name]) => name);
}

/**
 * Every step that waits on `name`, directly or through another.
 * @param steps The workflow's steps.
 * @param name The step whose downstream is read.
 */
export function downstreamOf(steps: readonly StepSpec[], name: string) {
  const found = new Set<string>();
  const queue = [name];
  for (let current = queue.pop(); current !== undefined; current = queue.pop()) {
    for (const s of steps) {
      if (s.after.includes(current) && !found.has(s.name)) {
        found.add(s.name);
        queue.push(s.name);
      }
    }
  }
  return found;
}

/**
 * Which workspace a step needs. Pure — it reads the shape of the workflow, nothing else.
 *
 * The rule is git's, not ours:
 *
 *   - **inherit** — a step that is the only thing following its only predecessor is the same line
 *     of work continuing. Same directory, same branch, no git operation. This is the sequential
 *     case, and it is why `resume:` still makes sense: the author comes back to their own desk.
 *   - **fork** — a step that runs beside a sibling gets its own worktree, branched from wherever
 *     it starts. Two agents editing one directory at once is the arrangement we are avoiding, and
 *     for an agent a worktree costs nothing, so there is no reason to share one.
 *   - **merge** — a step that waits on SEVERAL steps is a fan-in, so it gets a worktree with all
 *     of their work combined. `after: a, b` means "wait for both" and "give me both". Nobody has
 *     to learn a new key for the thing they already asked for.

 * Conflicts are not an error here. A merge that conflicts leaves the markers in place and the
 * step is told about it, because resolving them is exactly the work a fan-in step exists to do.
 */
export type WorkspacePlan =
  | { kind: 'inherit'; from: string }
  | { kind: 'fork'; from: string | null }
  | { kind: 'merge'; from: string; also: string[] };

/**
 * The directory inside a step's workspace that holds what the run copied in for it: `given/inputs` in a folder step's folder and in a
 * worktree its place cut (`inputsGiven`), and `given/from/<step>` in a folder step's folder alone.
 */
export const GIVEN = 'given';

/**
 * Where a step finds the run's inputs copied into its own workspace, by the path from it, or null where none is copied: `given/inputs`
 * when the run was handed files or cards. Read by the cut, which asks the copy (`folderPlace.make`, the place's `make` with `given`), and
 * by the brief, which names it, so the brief never names a copy nobody made. Proved by `contracts/inputs-given.contract.ts`.
 * @param run The run: the files and cards it was handed.
 */
export const inputsGiven: InputsGiven = (run) => (run.inputs?.length || run.cards?.length ? 'given/inputs' : null);

/**
 * One thing the run copied into a folder step's folder: the step whose folder it was, where it now sits (from the folder), and where it
 * came from.
 */
type GivenFrom = { step: string; dir: string; source: string };

/** What a folder step is given: the run's inputs, and a copy of each folder it waits on. Both by their path from the step's own folder. */
export type Given = { inputs: string | null; from: readonly GivenFrom[] };

/**
 * What the run copies into a folder step's folder as it makes it, and the names its brief calls those copies by — one function, read by
 * both, so the brief never names a path the fence denies. Its `inputs` is `inputsGiven`'s, which says the same of a worktree; `from` is a
 * folder step's alone.
 *
 * A folder team's steps run as jobs, which ask nobody in any mode: a call outside the step's own directory is denied
 * with no prompt, the session reads the refusal and carries on, and nothing says so to anyone. So the run's `inputs/`, and the folders of
 * the steps this one waits on but did not continue, are copied in: a read inside the session's own directory needs no permission of any
 * harness. `artifactsContract`'s folder branch goes the same way round.
 *
 * Keyed on the workspace plan, so what is copied is what the step DECLARED it waits on — a fork's parent, a fan-in's parents — and never
 * `composeBrief`'s "every step filed so far" fallback, which no `make` copies. Every folder of a folder run holds the run's inputs, so a
 * step that continues another's folder (`inherit`) is given nothing more: it is standing in the folder that was given it, and an
 * `inherit` chain ends at a step that made one. Pure.
 * @param run The run: its place, its inputs and cards, and its steps.
 * @param plan The step's workspace plan (`workspacePlan`).
 */
export function givenPlan(run: Pick<Run, 'place' | 'inputs' | 'cards' | 'steps'>, plan: WorkspacePlan) {
  if (placeOf(run) !== 'folder') return { inputs: null, from: [] };
  const inputs = inputsGiven(run);
  if (plan.kind === 'inherit') return { inputs, from: [] };
  const parents = plan.kind === 'merge' ? [plan.from, ...plan.also] : plan.from ? [plan.from] : [];
  return {
    inputs,
    from: parents.flatMap((name) => {
      const source = run.steps[name]?.workspace;
      return source ? [{ step: name, dir: `${GIVEN}/from/${name}`, source }] : [];
    }),
  };
}

/**
 * Which workspace a step needs (`WorkspacePlan`). Pure. A fan-in
 * merges onto the first of its parents by name. Followers that can never work beside each other (`routedApart`: a condition routes them
 * apart, or one of them has no workspace) are one line, which `ranShape` has already made of them: the one that works is its parent's only
 * follower, and inherits. The only follower of a command forks from it where another command runs in the same workspace (`shared`).
 * @param steps The workflow's steps.
 * @param step The step asked about.
 * @param shared Whether the workspace the step would continue in is one another command runs in (`ranShape`'s `shared`).
 */
export function workspacePlan(steps: readonly StepSpec[], step: StepSpec, shared = false) {
  const [first, ...also] = [...step.after].sort();
  if (first === undefined) return { kind: 'fork', from: null } satisfies WorkspacePlan;
  if (also.length) return { kind: 'merge', from: first, also } satisfies WorkspacePlan;

  const parent = first;
  const siblings = steps.filter((s) => s.after.includes(parent));
  return (siblings.length === 1 && !shared ? { kind: 'inherit', from: parent } : { kind: 'fork', from: parent }) satisfies WorkspacePlan;
}

/**
 * Whether two followers can never work beside each other in one run: one of them works in no workspace, so it is no line of work; or
 * routes of one and the same condition start both, and no route starts both, since a run takes one route of a condition. Of two that
 * both work, one no route starts is apart from none. Pure, proved by `contracts/routed-apart.contract.ts`.
 * @param a One follower: whether it works in a workspace, the condition whose routes start it and the routes that do.
 * @param b The other follower.
 * @public
 */
export const routedApart: RoutedApart = (a, b) =>
  !a.works ||
  !b.works ||
  (a.condition !== null &&
    a.condition === b.condition &&
    a.routes !== null &&
    b.routes !== null &&
    !a.routes.some((route) => b.routes?.includes(route)));

/**
 * Whether a node works in a workspace, as a session and a command do; a card, a workflow, a wait node and a join have none. A node frozen
 * before nodes had kinds is known as a workflow node by the workflow it names.
 */
const works = (s: StepSpec) => s.kind !== 'card' && s.kind !== 'workflow' && s.kind !== 'wait' && !isJoin(s) && s.workflow === undefined;

/** Whether a node is a command (`isCommandNode`, whose module this one, loaded by every reader of a workflow, does not load). */
const isCommand = (s: StepSpec | undefined): s is StepSpec & { run: string } => s?.run !== undefined;

/** Whether a node is a join, or the split a join of `steps` waits for: a step after the join is cut from all the work before the split. */
const ofAJoin = (steps: readonly StepSpec[], s: StepSpec) =>
  isJoin(s) || (s.workflow !== undefined && steps.some((j) => isJoin(j) && j.after.includes(s.name)));

/**
 * Whose workspace a node with no session of its own stands in: the nearest step before it that stood in a workspace of the run's, which in
 * a repository run is one with a branch; null where none did. Pure, proved by `contracts/command-home.contract.ts`.
 * @param before The steps before the node, nearest first, each with the workspace and the branch its record names.
 * @param repository Whether the run works in a repository.
 * @public
 */
export const commandHome: CommandHome = (before, repository) =>
  before.find((stood) => stood.workspace !== null && (!repository || stood.branch !== null))?.step ?? null;

/**
 * Whether a command outside a line of work runs in its workspace, so that the step after the line is cut one of its own. Pure, proved by
 * `contracts/line-shared.contract.ts`.
 * @param line The command the step follows and the steps whose workspace it stood in.
 * @param steps The steps that may run beside the step, as the line is read.
 * @public
 */
export const lineShared: LineShared = (line, steps) =>
  steps.some((s) => s.command && !line.includes(s.name) && s.after.some((name) => line.includes(name)));

/**
 * The steps before `step`, nearest first: those it waits on, then those each of them waits on, each once. A node's are in its file's order,
 * and a condition's, wherever it stands, by name, since a step after one follows the first by name (`ranShape`).
 */
const stepsBefore = (steps: readonly StepSpec[], step: StepSpec) => {
  const waitsOn = (s: StepSpec | undefined) => (s?.routes === undefined ? (s?.after ?? []) : [...s.after].sort());
  const names = new Set(waitsOn(step));
  for (const name of names) for (const before of waitsOn(steps.find((s) => s.name === name))) names.add(before);
  return [...names];
};

/**
 * Where a command, a script condition or a wait node stands (`commandHome`), off the run's record: the step whose workspace it is, the
 * workspace and its branch. Undefined where no step before the node stood in a workspace of the run's.
 * @param run The run's steps and its place.
 * @param steps The run's workflow.
 * @param step The node.
 */
export function homeOf(run: Pick<Run, 'steps' | 'place'>, steps: readonly StepSpec[], step: StepSpec) {
  const stood = stepsBefore(steps, step).map((name) => {
    const { workspace = null, branch = null } = run.steps[name] ?? {};
    return { step: name, workspace, branch };
  });
  const name = commandHome(stood, placeOf(run) === 'git');
  const { workspace, branch } = (name === null ? undefined : run.steps[name]) ?? {};
  return name === null || workspace === undefined ? undefined : { step: name, workspace, ...(branch === undefined ? {} : { branch }) };
}

/** The line of work a command or a wait node stands in: the node, then the home of each while that is one of the two, nearest first. */
const lineOf = (run: Pick<Run, 'steps' | 'place'>, steps: readonly StepSpec[], node: StepSpec) => {
  const line = [node.name];
  for (let at: StepSpec | undefined = node; at !== undefined;) {
    const home = homeOf(run, steps, at);
    if (home === undefined) break;
    line.push(home.step);
    at = steps.find((s) => s.name === home.step && (isCommand(s) || s.kind === 'wait'));
  }
  return line;
};

/** The leaf a run's own line of work is cut under: `worktrees/<run>/run`, on the branch its place names for that leaf. */
export const LINE_NAME = 'run';

/**
 * What a cut of `step` is called — the leaf under `worktrees/<run>/`, which the core names; the branch is the place's to name, handed the
 * run and the leaf (`make`), as the git place's `runBranch` does. Pure, a function of the frozen step set alone, so a pass that died
 * halfway and a restart name the same cut the same way.
 *
 * A run's line of work is one workspace and one branch per card, named for the run and not for whichever step happened to cut it:
 * `LINE_NAME`. The line is the first step in the workflow's order that forks off the run's base ref (`{ kind: 'fork', from: null }`), and
 * every step that inherits from it stands in the same cut. So a person in the store, and a reader of a pull request, see the leaf `run`:
 * the card, and no step.
 *
 * Every other cut keeps its step's name — a fork with a parent, a fan-in merge, and a second root of a run that starts wide — because
 * those are lines of work beside the run's own, and each needs a worktree and a branch of its own.
 * @param steps The run's frozen steps, in the workflow's order.
 * @param step The step whose cut is named.
 */
export function cutName(steps: readonly StepSpec[], step: StepSpec) {
  const line = steps.find((s) => {
    const plan = workspacePlan(steps, s);
    return plan.kind === 'fork' && plan.from === null;
  });
  return line && line.name === step.name ? LINE_NAME : step.name;
}

/** Whether a condition's script runs in a workspace cut for it, no step before it having stood in one: its record names one only then. */
const cutItsOwn = (run: Pick<Run, 'steps'>, s: StepSpec) => s.route?.kind === 'script' && run.steps[s.name]?.workspace !== undefined;

/**
 * The workflow as its workspaces are cut: each condition (`routes:`) left out and a step after one waiting on the condition's first parent
 * instead, its own workspace being that parent's. After a script condition that was filed it waits on the step whose workspace the script
 * ran in (`homeOf`), which is another where the first parent stood in none, and on the condition itself where its script was cut a
 * workspace of its own (`cutItsOwn`), which is a line of work like any step; until it is filed nobody knows where it will run, and the
 * first parent holds its place. A step after a join waits on all the work before its split; and `step` waits only on the parents that
 * ran — filed, or the step a condition stands for that was — so a skipped one, never filed, is no line of work to merge, nor one the
 * step was filed without (`StepRecord.without`), whose work it does not take. A
 * follower that can never work beside `step` (`routedApart`: both run on routes of one condition, sharing none, or one of them has no
 * workspace) is left out too: `step` is then its parent's only follower and continues its worktree and branch. A workflow of steps with no
 * condition is the workflow. Where `step` follows a command alone, or a wait node behind one, `shared` says whether a step that may run
 * beside `step` works in the workspace it would continue in: another command that stands there (`lineShared`), or a session that follows a
 * step of the line alone and continues there. One before `step` or after it never does, nor one a condition routes apart. Pure.
 * @param run The run's steps, which say which were filed and where each stood, and its place.
 * @param steps The run's workflow.
 * @param step The step whose workspace is cut.
 */
export function ranShape(run: Pick<Run, 'steps' | 'place'>, steps: readonly StepSpec[], step: StepSpec) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  const ofTheWork = (s: StepSpec) => s.routes === undefined || cutItsOwn(run, s);
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const through = (name: string, seen: ReadonlySet<string> = new Set()): string[] => {
    const s = byName.get(name);
    const joined = s !== undefined && ofAJoin(steps, s);
    if (s === undefined || seen.has(name) || (ofTheWork(s) && !joined)) return [name];
    const before = [...s.after].sort();
    const followed = (joined ? before : before.slice(0, 1)).flatMap((a) => through(a, new Set([...seen, name])));
    const ranIn = s.route?.kind === 'script' && run.steps[s.name]?.taskId ? homeOf(run, steps, s)?.step : undefined;
    return ranIn === undefined || followed.includes(ranIn) ? followed : [ranIn];
  };
  const parents = (s: StepSpec) => [...new Set(s.after.flatMap((a) => through(a)))];
  const routedOf = (s: StepSpec) => {
    const condition = conditionOf(s, steps);
    return { works: works(s), condition: condition?.name ?? null, routes: condition === undefined ? null : routesTo(condition, s.name) };
  };
  const shaped = steps
    .filter((s) => ofTheWork(s) && (s.name === step.name || !routedApart(routedOf(s), routedOf(step))))
    .map((s) => ({ ...s, after: parents(s) }));
  const filed = (name: string) => Boolean(run.steps[name]?.taskId || run.steps[name]?.workspace);
  const without = run.steps[step.name]?.without ?? [];
  const onIt = { ...step, after: step.after.filter((name) => !without.includes(name)) };
  const ran = { ...onIt, after: parents(onIt).filter(filed) };
  const [only, ...others] = ran.after;
  const parent = only === undefined || others.length ? undefined : byName.get(only);
  const line = isCommand(parent) || parent?.kind === 'wait' ? lineOf(run, steps, parent) : [];
  const command = line.map((name) => byName.get(name)).find(isCommand);
  const standsAfter = (s: StepSpec) => {
    const names = new Set(s.after);
    for (const name of names) {
      const before = byName.get(name);
      if (before !== undefined && !works(before)) for (const further of parents(before)) names.add(further);
    }
    return [...names];
  };
  const mayRunBeside = (s: StepSpec, of: StepSpec) =>
    !downstreamOf(steps, s.name).has(step.name) && !downstreamOf(steps, step.name).has(s.name) && !routedApart(routedOf(s), routedOf(of));
  const continuesThere = (s: StepSpec) => {
    const [before, ...more] = parents(s);
    const followers = steps.filter(
      (f) => works(f) && ofTheWork(f) && parents(f).some((name) => name === before) && !routedApart(routedOf(f), routedOf(s)),
    );
    return more.length === 0 && followers.length === 1 && standsAfter(s).some((name) => line.includes(name));
  };
  const beside = command === undefined ? [] : shaped.filter((s) => s.name !== step.name && works(s) && mayRunBeside(s, command));
  const shared =
    lineShared(
      line,
      beside.filter(isCommand).map((s) => ({ name: s.name, after: standsAfter(s), command: true })),
    ) || beside.some((s) => !isCommand(s) && !line.includes(s.name) && continuesThere(s));
  return { steps: shaped.map((s) => (s.name === step.name ? ran : s)), step: ran, shared };
}
