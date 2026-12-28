/**
 * The verbs of the test place that read and change nothing: `root`, `open`, `beside`, `standing`, `read`, `report`, `changed`, `trial`
 * and `inventory`, each over what the place holds (`Held`) and answering as its twin of the git place does for a repository it holds,
 * refusing in its own words.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { checkoutAt, dirty, headOf, repositoryAt, treeOf, type Found } from './acts.ts';
import { inside, isDirectory, readTree, real } from './disk.ts';
import { ahead, baseOf, changesOf, commitAt, kindIn, merged, mergedFrom, within, type Held, type Repository, type Tree } from './world.ts';
import type { BranchStood, Held as Left, PathAt, PlaceAnswers, PlaceRequests, PlaceVerb, TrialMerge } from '../../src/place/place.ts';

/** A refusal in the place's words, and whether what the answer was to be made from is gone. */
type Refusal = { readonly refused: string; readonly sourceGone?: true };

/** What a verb answers: its answer, or its refusal. */
export type Reply<V extends PlaceVerb> = PlaceAnswers[V] | Refusal;

/** A refusal in the place's words. */
export const refused = (words: string) => ({ refused: words });

/**
 * The branch the test place names for the cut `leaf` of `run`: the git place's spelling (`runBranch` in `place/git/git.ts`) mirrored, so
 * a run's branches read the same on both places.
 */
export const runBranch = (run: string, leaf: string) => `${runBranches(run)}${leaf}`;

/** The prefix every branch of `run` opens with, on the test place as on git's. */
const runBranches = (run: string) => `wf/${run}/`;

/** How a directory the test place holds no repository in is said, with what makes one. */
export const noRepository = (dir: string) =>
  `${dir} is no repository this test place holds: make one there with world.repository, or ask the place that made it`;

/** `root`: the root of the repository that holds a checkout at `dir` or above it, or null where the place holds none there. */
export function root(held: Held, { dir }: PlaceRequests['root']) {
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so it is in no repository: name a folder that is there`);
  const at = real(dir);
  for (const repo of held.repositories.values())
    for (const checkout of repo.checkouts.values()) if (checkout.dir === at || inside(checkout.dir, at)) return { root: repo.root };
  return { root: null };
}

/**
 * `beside`: the root of the repository a workspace was cut from, written, as the git place names the folder it keeps a repository in; none
 * for the main checkout, or a folder in no repository. It holds no configuration, so it names no file to read.
 */
export function beside(held: Held, { workspace }: PlaceRequests['beside']) {
  if (!isDirectory(workspace))
    return refused(`${workspace} is not a directory, so nothing is beside it: name a workspace that is there`) satisfies Reply<'beside'>;
  const rooted = root(held, { dir: workspace });
  const at = 'root' in rooted ? rooted.root : null;
  if (at === null || at === real(workspace) || inside(at, real(workspace))) return { beside: [] } satisfies Reply<'beside'>;
  return { beside: [{ path: at, access: 'write' }] } satisfies Reply<'beside'>;
}

/** `open`: the repository at `root`, the commit and the branch it is on. */
export function open(held: Held, { root }: PlaceRequests['open']) {
  if (!isDirectory(root)) return refused(`${root} is not a directory: name a repository with --repo`);
  const at = checkoutAt(held, root);
  if (!at) return refused(noRepository(root));
  return {
    repo: root,
    baseRef: headOf(at.repo, at.checkout),
    branch: at.checkout.branch,
  };
}

/** Whether a commit is within another, or unknown where the repository lacks one of them. */
function withinOf(repo: Repository, commit: string, of: string) {
  const base = commitAt(repo, of);
  if (!base || !repo.commits.has(commit)) return 'unknown';
  return within(repo, commit, base.id) ? 'yes' : 'no';
}

/** Where one branch asked of stands against `base`, whose commit is `baseId`. */
function stood(repo: Repository, base: string, baseId: string, one: PlaceRequests['standing']['branches'][number]) {
  const head = repo.branches.get(one.branch) ?? null;
  const commit = head ?? one.tip;
  const onBase = commit ? withinOf(repo, commit, base) : 'unknown';
  const known = one.known?.tip === commit && one.known?.pastBase !== null ? one.known?.pastBase : undefined;
  const inRunBase = onBase === 'yes' && known === undefined && commit ? withinOf(repo, commit, one.baseRef) : 'unknown';
  const pastBase = onBase !== 'yes' ? null : (known ?? (inRunBase === 'unknown' ? null : inRunBase === 'no'));
  return { branch: one.branch, tip: head, onBase, pastBase, ahead: head === null ? null : ahead(repo, baseId, head) } satisfies BranchStood;
}

/** `standing`: every branch and its commit, and where each branch asked of stands against `base`. */
export function standing(held: Held, { repo: dir, base, branches }: PlaceRequests['standing']) {
  const repo = repositoryAt(held, dir);
  if (!repo) return refused(`the branches of ${dir} cannot be listed: ${noRepository(dir)}`) satisfies Reply<'standing'>;
  const baseAt = commitAt(repo, base);
  if (branches.length && !baseAt)
    return refused(
      `${base} names no commit in ${dir}, the base the branches are asked of: is it a branch of that repository?`,
    ) satisfies Reply<'standing'>;
  const tips = Object.fromEntries([...repo.branches].sort(([a], [b]) => (a < b ? -1 : 1)));
  return { tips, branches: baseAt ? branches.map((one) => stood(repo, base, baseAt.id, one)) : [] } satisfies Reply<'standing'>;
}

/** What `tree` holds at `path`: a file's id is made of its bytes alone, forty hexadecimal characters as git's are. */
function pathIn(tree: Tree, path: string, most: number | null) {
  const text = tree[path];
  if (text === undefined) return { kind: kindIn(tree, path) === 'directory' ? 'directory' : 'absent' } satisfies PathAt as PathAt;
  const bytes = Buffer.from(text);
  const id = createHash('sha1').update(bytes).digest('hex');
  return { kind: 'file', id, size: bytes.length, bytes: most !== null && bytes.length <= most ? bytes : null } satisfies PathAt as PathAt;
}

/** `read`: what each commit asked holds at each path asked, null for a commit the repository does not have. */
export function read(held: Held, { repo: dir, at, paths, most }: PlaceRequests['read']) {
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so no file of a commit in it can be read`) satisfies Reply<'read'>;
  const repo = repositoryAt(held, dir);
  const holds = (rev: string) => {
    const commit = repo && commitAt(repo, rev);
    return commit ? Object.fromEntries(paths.map((path) => [path, pathIn(commit.tree, path, most)])) : null;
  };
  return { at: Object.fromEntries(at.map((rev) => [rev, holds(rev)])) } satisfies Reply<'read'>;
}

/**
 * `report`: what each branch the repository has changed since the commit it is measured from: the one it shared with `onto` as a merge
 * brought it in, else the one it shares with the base.
 */
export function report(held: Held, request: PlaceRequests['report']) {
  const { repo: dir, baseRef, onto, branches, diffOf, atBase } = request;
  if (!isDirectory(dir))
    return refused(`${dir} is not a directory, so nothing a branch in it changed can be read`) satisfies Reply<'report'>;
  const repo = repositoryAt(held, dir);
  const base = repo && commitAt(repo, baseRef);
  if (!repo || !base) return refused(`the base ${baseRef} cannot be read in ${dir}`) satisfies Reply<'report'>;
  const ontoNow = commitAt(repo, onto);
  const measured = branches.flatMap((branch) => {
    const tip = commitAt(repo, branch);
    if (!tip) return [];
    const from = (ontoNow && tip.id !== base.id ? mergedFrom(repo, tip.id, ontoNow.id) : undefined) ?? baseOf(repo, base.id, tip.id);
    return [{ branch, tip, from }];
  });
  const alone = measured.find(({ from }) => from === undefined);
  if (alone) return refused(`${alone.branch} and ${baseRef} share no commit`) satisfies Reply<'report'>;
  const read = measured.flatMap((one) => (one.from ? [{ ...one, from: one.from, changes: changesOf(one.from.tree, one.tip.tree) }] : []));
  const by = <A>(of: (one: (typeof read)[number]) => A) => Object.fromEntries(read.map((one) => [one.branch, of(one)]));
  return {
    at: { baseRef, onto: ontoNow?.id ?? null, tips: by(({ tip }) => tip.id), from: by(({ from }) => from.id) },
    files: by(({ changes }) => changes.map(({ path, status, added, removed }) => ({ added, removed, path, status }))),
    diffs: by(({ changes }) => Object.fromEntries(changes.filter((c) => diffOf.includes(c.path)).map((c) => [c.path, c.diff]))),
    atBase: Object.fromEntries(atBase.map((p) => [p, base.tree[p] ?? null])),
  } satisfies Reply<'report'>;
}

/** `changed`: the files a branch changed since the commit it shares with its base, each with what it holds now, in git's spelling. */
export function changed(held: Held, { repo: dir, onto, branch }: PlaceRequests['changed']) {
  const repo = isDirectory(dir) ? repositoryAt(held, dir) : undefined;
  if (!repo) return refused(`nothing a branch of ${dir} changed can be read: ${noRepository(dir)}`) satisfies Reply<'changed'>;
  const [tip, against] = [commitAt(repo, branch), commitAt(repo, onto)];
  if (!tip || !against) return refused(`${tip ? onto : branch} names no commit the test place holds`) satisfies Reply<'changed'>;
  const base = baseOf(repo, against.id, tip.id);
  if (!base) return refused(`${branch} and ${onto} share no commit`) satisfies Reply<'changed'>;
  const files = changesOf(base.tree, tip.tree).map(({ path, status }) => {
    const at = pathIn(tip.tree, path, null);
    return { path, change: status, content: at.kind === 'file' ? `100644:${at.id}` : null };
  });
  return { base: base.id, tip: tip.id, files } satisfies Reply<'changed'>;
}

/** Whether `branch` merges onto `onto` as both are now. */
function tried(repo: Repository | undefined, { onto, branch }: { readonly onto: string; readonly branch: string }) {
  const [ours, theirs] = [repo && commitAt(repo, onto), repo && commitAt(repo, branch)];
  if (!repo || !ours || !theirs) return { unknown: `${!ours ? onto : branch} names no commit the test place holds` } satisfies TrialMerge;
  const { conflicts } = merged(baseOf(repo, ours.id, theirs.id)?.tree ?? {}, ours.tree, theirs.tree);
  return (conflicts.length ? { clean: false, conflicts } : { clean: true }) satisfies TrialMerge;
}

/** `trial`: the commit each base names now, and whether each branch merges onto its base. */
export function trial(held: Held, { repo: dir, trials }: PlaceRequests['trial']) {
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so no branch in it can be tried`) satisfies Reply<'trial'>;
  const repo = repositoryAt(held, dir);
  const at = Object.fromEntries(trials.map(({ onto }) => [onto, (repo && commitAt(repo, onto)?.id) ?? null]));
  return { at, trials: trials.map((pair) => tried(repo, pair)) } satisfies Reply<'trial'>;
}

/** A path the commit does not know, as the highest folder of it holding no path the commit knows, closed by `/`; else the path. */
function unknownIn(known: readonly string[], file: string) {
  const folders = file.split('/').slice(0, -1);
  const prefixes = folders.map((_, i) => `${folders.slice(0, i + 1).join('/')}/`);
  return prefixes.find((prefix) => !known.some((k) => k.startsWith(prefix))) ?? file;
}

/**
 * The paths `found`'s checkout holds that its commit does not, those the commit knows first, each group in order: a folder the commit
 * does not know is named once, whatever it holds.
 */
function changesIn({ repo, checkout }: Found) {
  const [was, now] = [treeOf(repo, checkout), readTree(checkout.dir)];
  const paths = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((p) => was[p] !== now[p]).sort();
  const news = paths.filter((p) => was[p] === undefined).map((p) => unknownIn(Object.keys(was), p));
  return [...paths.filter((p) => was[p] !== undefined), ...new Set(news)];
}

/**
 * One workspace as `inventory` lists it: `gone` where its directory is no longer there, else removable; the test place holds no lock and
 * no workspace off its branch, so none is `held` and each is on its branch.
 */
function left(found: Found) {
  const { repo, checkout } = found;
  const there = fs.existsSync(checkout.dir);
  const changes = there ? changesIn(found) : [];
  return {
    path: checkout.dir,
    tip: headOf(repo, checkout),
    branch: checkout.branch,
    removable: there ? 'yes' : 'gone',
    clean: there ? !dirty(repo, checkout) : null,
    onBranch: true,
    ...(changes.length ? { changes } : {}),
  } satisfies Left;
}

/** `inventory`: the workspaces a repository has inside `under`, and the branches of `run` alone with whether `base` holds each. */
export function inventory(held: Held, { repo: dir, under, run, base }: PlaceRequests['inventory']) {
  if (!isDirectory(dir)) return { workspaces: [], branches: [] } satisfies Reply<'inventory'>;
  const repo = repositoryAt(held, dir);
  if (!repo) throw new Error(noRepository(dir));
  const onto = commitAt(repo, base);
  return {
    workspaces: [...repo.checkouts.values()].filter((c) => inside(real(under), c.dir)).map((checkout) => left({ repo, checkout })),
    branches: [...repo.branches]
      .filter(([branch]) => branch.startsWith(runBranches(run)))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([branch, id]) => ({ branch, merged: Boolean(onto && within(repo, id, onto.id)) })),
  } satisfies Reply<'inventory'>;
}
