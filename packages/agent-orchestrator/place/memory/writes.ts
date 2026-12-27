/**
 * The verbs of the test place that change a repository or a directory: `follow`, `fetch`, `make`, `handoff`, `remove`, `export`,
 * `seal`, `clone` and `init`, each over what the place holds (`Held`) and answering as its twin of the git place does, refusing in its
 * own words.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutAt, commitMade, committed, dirty, headOf, mergedIn, repositoryAt, treeOf } from './acts.ts';
import { isDirectory, OWN, real, SELF_IGNORED, writeChanges } from './disk.ts';
import { noRepository, refused, runBranch, type Reply } from './reads.ts';
import { commitAt, commitOf, within, type Held, type Repository } from './world.ts';
import type { Made, PlaceRequests } from '../../src/place/place.ts';
import { worktreeMake, type BranchFound } from '../../src/place/worktree-make/worktree-make.ts';

/**
 * The branch `repo` follows read of its origin again: its commit, once `repo` holds it and every commit it needs; or why not, where the
 * place no longer holds the origin, or its folder is gone.
 */
function originRead(held: Held, repo: Repository, { branch, origin: at, seen }: NonNullable<Repository['follows']>) {
  const origin = isDirectory(at) ? held.repositories.get(at) : undefined;
  const tip = origin?.branches.get(branch);
  if (!origin || tip === undefined) return { message: `${at} is no repository this test place holds with ${branch}` };
  for (const [id, commit] of origin.commits) if (!repo.commits.has(id)) repo.commits.set(id, commit);
  seen.set(branch, tip);
  return { tip };
}

/** `fetch`: the branch a clone's checkout follows read of its origin again (`originRead`), no checkout moved; else `no-upstream`. */
export function fetch(held: Held, { repo: dir }: PlaceRequests['fetch']) {
  const at = isDirectory(dir) ? checkoutAt(held, dir) : undefined;
  if (!at) return refused(noRepository(dir)) satisfies Reply<'fetch'>;
  const { follows } = at.repo;
  if (follows?.branch !== at.checkout.branch) return { state: 'no-upstream' } satisfies Reply<'fetch'>;
  const read = originRead(held, at.repo, follows);
  return (read.message !== undefined ? { state: 'unfetched', message: read.message } : { state: 'fetched' }) satisfies Reply<'fetch'>;
}

/**
 * `follow`: a checkout of a repository the test place cloned brought up to the branch it follows in the repository it was cloned from,
 * named as git names it (`origin/<branch>`), when it is clean and only behind; one with commits of its own or anything uncommitted left,
 * with why. A repository not cloned, or a checkout on another branch, follows none (`no-upstream`); an origin the place no longer holds
 * cannot be read (`unfetched`).
 */
export function follow(held: Held, { repo: dir }: PlaceRequests['follow']) {
  if (!isDirectory(dir))
    return refused(`${dir} is not a directory, so there is no checkout to follow its remote`) satisfies Reply<'follow'>;
  const at = checkoutAt(held, dir);
  if (!at) return refused(noRepository(dir)) satisfies Reply<'follow'>;
  const { repo, checkout } = at;
  if (repo.follows?.branch !== checkout.branch) return { state: 'no-upstream' } satisfies Reply<'follow'>;
  const upstream = `origin/${checkout.branch}`;
  const read = originRead(held, repo, repo.follows);
  if (read.message !== undefined) return { state: 'unfetched', upstream, message: read.message } satisfies Reply<'follow'>;
  const { tip } = read;
  const head = headOf(repo, checkout);
  if (within(repo, tip, head)) return { state: tip === head ? 'up-to-date' : 'ahead', upstream } satisfies Reply<'follow'>;
  const left = (why: string) => ({ state: 'left' as const, upstream, message: `${dir} is behind ${upstream} ${why}` });
  if (!within(repo, head, tip))
    return left('and holds commits of its own: push them, or move them to a branch of their own') satisfies Reply<'follow'>;
  if (dirty(repo, checkout)) return left('with changes not committed: commit them or take them back') satisfies Reply<'follow'>;
  mergedIn(held, at, tip, true, '');
  return { state: 'fast-forwarded', upstream, from: head, to: tip } satisfies Reply<'follow'>;
}

/** What the branch `name` of `repo` is to a cut from `from`: none, one `from` already holds, or one with commits of its own. */
function branchOf(repo: Repository, name: string, from: string) {
  const tip = repo.branches.get(name);
  if (tip === undefined) return 'none' satisfies BranchFound as BranchFound;
  const base = commitAt(repo, from);
  return (base && within(repo, tip, base.id) ? 'contained' : 'own') satisfies BranchFound as BranchFound;
}

/** A workspace made at `at` on the branch `name`, at the commit `rev` names, its files written there; why not, where it cannot be. */
function cut(repo: Repository, at: string, name: string, rev: string) {
  const base = commitAt(repo, rev);
  if (!base) return `${rev} names no commit of ${repo.root}`;
  const elsewhere = [...repo.checkouts.values()].find((c) => c.branch === name && c.dir !== real(at) && isDirectory(c.dir));
  if (elsewhere) return `${name} is the branch ${elsewhere.dir} is on`;
  if (fs.existsSync(at) && (!isDirectory(at) || fs.readdirSync(at).length)) return `${at} is there already, and is not empty`;
  writeChanges(at, {}, base.tree);
  repo.branches.set(name, base.id);
  repo.checkouts.set(real(at), { dir: real(at), branch: name });
  return undefined;
}

/** The workspace at `at` on `name`, taken up or made as `worktreeMake` answers: undefined once it is there, else why not. */
function stood(repo: Repository, { at, from, again }: PlaceRequests['make'], name: string) {
  const there = isDirectory(at) ? repo.checkouts.get(real(at)) : undefined;
  const found = there === undefined ? 'none' : there.branch === name ? 'ours' : 'other';
  const move = worktreeMake({ at: found, branch: branchOf(repo, name, from), again: again === true });
  if (move.kind === 'take-up') return undefined;
  if (move.kind === 'refused') {
    if (move.as === 'elsewhere')
      return refused(`${at} holds a workspace on ${there?.branch}, not on ${name}: remove it, then let the run cut it again`);
    if (move.as === 'branch-gone')
      return { ...refused(`${at} could not be made again: ${repo.root} has no branch ${name}`), sourceGone: true as const };
    return refused(`${at} could not be cut on ${name} from ${from}: ${name} is there already, with commits of its own`);
  }
  const failed = cut(repo, at, name, move.kind === 'on-branch' ? name : from);
  return failed === undefined ? undefined : refused(`${at} could not be made on ${name}: ${failed}`);
}

/**
 * The folder `from` written whole at `to` of the workspace `found` holds, with a `.gitignore` of `*` at its top that keeps it out of the
 * checkout's files (`readTree`), as the git place's `givenCopy` writes it: the path, or why not where it refuses — a `to` that leaves the
 * workspace or passes a link or a file, a file the checkout's commit holds under it, and a `from` with a `.gitignore` at its top.
 */
function givenCopy(found: NonNullable<ReturnType<typeof checkoutAt>>, at: string, given: NonNullable<PlaceRequests['make']['given']>) {
  const { from, to } = given;
  if (!isDirectory(from)) return `${from} is not a directory, so nothing can be copied to ${to}: give the run its folder again`;
  const parts = to.split(/[\\/]/).filter(Boolean);
  if (path.isAbsolute(to) || parts.length === 0 || parts.some((p) => p === '.' || p === '..'))
    return `${JSON.stringify(to)} is no path inside the workspace: name the copy by a path from it, with no \`..\``;
  for (let i = 1; i <= parts.length; i++) {
    const seen = fs.lstatSync(path.join(at, ...parts.slice(0, i)), { throwIfNoEntry: false });
    if (!seen) break;
    if (seen.isSymbolicLink() || !seen.isDirectory())
      return `${parts.slice(0, i).join('/')} in ${at} is a link or a file: remove it, and the run writes the copy there on its next pass`;
  }
  const under = `${parts.join('/')}/`;
  const tracked = Object.keys(treeOf(found.repo, found.checkout)).filter((f) => f.startsWith(under));
  if (tracked.length) return `the repository holds ${tracked.join(', ')} under ${to}: move them out of ${to} on the base branch`;
  if (fs.lstatSync(path.join(from, SELF_IGNORED), { throwIfNoEntry: false }))
    return `${from} holds a ${SELF_IGNORED} at its top, which the one that keeps the copy out of the checkout would replace: rename it`;
  const into = path.join(at, ...parts);
  fs.rmSync(into, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(into), { recursive: true });
  fs.cpSync(from, into, { recursive: true, filter: (src) => !fs.lstatSync(src).isSymbolicLink() });
  fs.writeFileSync(path.join(into, SELF_IGNORED), '*\n');
  return { given: to };
}

/**
 * `make`: the workspace at `at` on `name`, the branch of the run's leaf (`runBranch`), cut from `from`, brought back on its branch
 * (`again`) or taken up as it stands while its directory is one (`worktreeMake`), with each branch of `also` merged into it: one the
 * repository lacks, or asked while a conflict stands, is a note, dropped where a conflict is left. Asked with `given`, the folder is then
 * copied in (`givenCopy`), and a copy it refuses refuses the verb.
 */
export function make(held: Held, request: PlaceRequests['make']) {
  const { repo: dir, at, run, leaf, from, also, given } = request;
  const name = runBranch(run, leaf);
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so no workspace can be cut from it`);
  const repo = repositoryAt(held, dir);
  if (!repo) return refused(`${at} could not be cut on ${name} from ${from}: ${noRepository(dir)}`);
  const unmade = stood(repo, request, name);
  if (unmade) return unmade;
  const found = checkoutAt(held, at);
  if (!found) return refused(`${at} could not be cut on ${name} from ${from}: the place holds no checkout there after cutting it`);
  const notes: string[] = [];
  for (const branch of also) {
    const tip = commitAt(repo, branch);
    if (!tip) notes.push(`merge: ${branch} was not merged — it names no commit of ${repo.root}`);
    else if (found.checkout.staged) notes.push(`merge: ${branch} was not merged — a merge before it is not concluded`);
    else mergedIn(held, found, tip.id, true, `Merge branch '${branch}' into ${name}`);
  }
  const conflicts = [...(found.checkout.staged?.conflicts ?? [])];
  return givenMade(found, { workspace: at, branch: name, conflicts, notes: conflicts.length ? [] : notes }, given);
}

/** `made`, with the copy `given` asks made in its workspace and said (`givenCopy`); a refusal where the copy is refused. */
function givenMade(found: NonNullable<ReturnType<typeof checkoutAt>>, made: Made, given: PlaceRequests['make']['given']) {
  if (!given) return made;
  const copy = givenCopy(found, made.workspace, given);
  if (typeof copy === 'string') return refused(`the copy of ${given.from} was not made: ${copy}`);
  return { ...made, notes: [...made.notes, `${copy.given}: ${given.from} copied in, which the checkout ignores`], given: copy.given };
}

/** `handoff`: what a step left uncommitted in its workspace, committed on its branch; null where it left nothing. */
export function handoff(held: Held, { workspace, step, why }: PlaceRequests['handoff']) {
  if (!isDirectory(workspace)) return refused(`${workspace} is not a directory, so nothing of ${step} is there to hand off`);
  const found = checkoutAt(held, workspace);
  if (!found) return refused(`nothing of ${step} can be handed off: ${noRepository(workspace)}`);
  if (!dirty(found.repo, found.checkout)) return { commit: null };
  return { commit: committed(held, found, `${step}: hand off what was left uncommitted${why}`) };
}

/** Why the workspace `dir` of `repo` is not removed, or undefined once it is, with its directory. */
function workspaceLeft(repo: Repository, dir: string) {
  const checkout = repo.checkouts.get(real(dir));
  if (!checkout || checkout.dir === repo.root) return `${dir} is no workspace cut from ${repo.root}`;
  if (fs.existsSync(checkout.dir) && dirty(repo, checkout)) return `${dir} holds work no commit has: commit it or take it away first`;
  fs.rmSync(checkout.dir, { recursive: true, force: true });
  repo.checkouts.delete(checkout.dir);
  return undefined;
}

/** Why the branch `name` of `repo` is not deleted, or undefined once it is. */
function branchKept(repo: Repository, name: string) {
  if (!repo.branches.has(name)) return `${repo.root} has no branch ${name}`;
  const held = [...repo.checkouts.values()].find((c) => c.branch === name);
  if (held) return `${name} is the branch ${held.dir} is on`;
  repo.branches.delete(name);
  return undefined;
}

/** `remove`: each workspace that holds nothing uncommitted taken away, those whose directory is gone forgotten, each branch deleted. */
export function remove(held: Held, { repo: dir, workspaces, branches }: PlaceRequests['remove']) {
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so there is no repository to remove anything from`);
  const repo = repositoryAt(held, dir);
  const answer: { removed: string[]; left: { path: string; said: string }[]; deleted: string[]; kept: { branch: string; said: string }[] } =
    { removed: [], left: [], deleted: [], kept: [] };
  for (const workspace of workspaces) {
    const said = repo ? workspaceLeft(repo, workspace) : noRepository(dir);
    if (said === undefined) answer.removed.push(workspace);
    else answer.left.push({ path: workspace, said });
  }
  for (const gone of [...(repo?.checkouts.values() ?? [])].filter((c) => !fs.existsSync(c.dir))) repo?.checkouts.delete(gone.dir);
  for (const branch of branches) {
    const said = repo ? branchKept(repo, branch) : noRepository(dir);
    if (said === undefined) answer.deleted.push(branch);
    else answer.kept.push({ branch, said });
  }
  return answer;
}

/** `export`: a tag's files written into an empty folder, which is given the place's own folder for `seal` to take away. */
export function exported(held: Held, { repo: dir, tag, into }: PlaceRequests['export']) {
  if (!isDirectory(dir)) return refused(`${dir} is not a directory, so no tag in it can be exported`);
  const repo = repositoryAt(held, dir);
  const id = repo?.tags.get(tag);
  const commit = id === undefined ? undefined : repo?.commits.get(id);
  if (!commit) return refused(`${dir} has no tag ${tag}: tag the commit to release (world.tag)`);
  if (fs.existsSync(into) && fs.readdirSync(into).length)
    return refused(`${into} is not empty, and a tag is exported into an empty folder`);
  writeChanges(into, {}, commit.tree);
  fs.mkdirSync(path.join(into, OWN));
  return { commit: commit.id };
}

/** `seal`: the place's own folder taken from a tree `export` wrote; refused for a checkout, which is no export's. */
export function seal(held: Held, { tree }: PlaceRequests['seal']) {
  if (!isDirectory(tree)) return refused(`${tree} is not a directory, so there is no exported tree to seal`);
  if (checkoutAt(held, tree)) return refused(`${tree} is a checkout that holds a commit, not a tree an export wrote: it is left as it is`);
  const own = path.join(tree, OWN);
  if (!fs.existsSync(own)) return { removed: false };
  fs.rmSync(own, { recursive: true, force: true });
  return { removed: true };
}

/** The folder a URL the test place can read names: a path, or a `file://` URL of one; undefined for any other, which it cannot reach. */
function folderOf(url: string) {
  if (path.isAbsolute(url)) return url;
  try {
    return url.startsWith('file://') ? fileURLToPath(url) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * `clone`: the repository the URL's folder holds copied into `into`, on the branch the folder is on, with every commit and tag and that
 * branch alone, as git clones one; `made: false`, nothing copied, where `into` holds a repository already. Refused where `into` holds
 * anything else, and where the URL names no repository the place holds, each leaving `into` as it was.
 */
/**
 * `init`: a folder made a repository of the test place, on `main`, with one empty first commit; `made: false` where the folder is a
 * checkout of a repository already. Refused for a relative `dir` and for a file. The folder's files are left as they are, as git leaves
 * them untracked.
 */
export function initialized(held: Held, { dir }: PlaceRequests['init']) {
  if (!path.isAbsolute(dir)) return refused(`${dir} is not an absolute path: name the folder to make a repository from the root`);
  if (fs.existsSync(dir) && !isDirectory(dir)) return refused(`${dir} is a file, not a folder: name a folder to make a repository`);
  fs.mkdirSync(dir, { recursive: true });
  if (repositoryAt(held, dir)) return { repo: dir, made: false };
  const root = real(dir);
  const repo: Repository = { root, commits: new Map(), branches: new Map(), tags: new Map(), checkouts: new Map() };
  held.repositories.set(root, repo);
  repo.checkouts.set(root, { dir: root, branch: 'main' });
  commitMade(held, repo, 'main', {}, [], 'Begin');
  return { repo: dir, made: true };
}

export function cloned(held: Held, { url, into }: PlaceRequests['clone']) {
  if (!path.isAbsolute(into)) return refused(`${into} is not an absolute path: name the folder to clone into from the root`);
  if (isDirectory(into) && repositoryAt(held, into)) return { repo: into, made: false };
  if (fs.existsSync(into) && !(isDirectory(into) && fs.readdirSync(into).length === 0))
    return refused(`${into} holds something that is no repository, so nothing is cloned over it: move it away, or clone somewhere else`);
  const folder = folderOf(url);
  const origin = folder === undefined ? undefined : checkoutAt(held, folder);
  if (!origin)
    return refused(
      `${url} could not be cloned into ${into}: the test place reaches a repository by its folder alone, and ${noRepository(folder ?? url)}`,
    );
  const { repo: from, checkout } = origin;
  const head = commitOf(from, headOf(from, checkout));
  writeChanges(into, {}, head.tree);
  const dir = real(into);
  held.repositories.set(dir, {
    root: dir,
    follows: { branch: checkout.branch, origin: from.root, seen: new Map(from.branches) },
    commits: new Map(from.commits),
    branches: new Map([[checkout.branch, head.id]]),
    tags: new Map(from.tags),
    checkouts: new Map([[dir, { dir, branch: checkout.branch }]]),
  });
  return { repo: into, made: true };
}

/**
 * `snapshot`: the tree of the repository the URL's folder holds at `ref` (a branch, a tag or a commit by its id, as a host serves one by
 * its name; the branch the folder is on where none is given) written into `into`, with no history; answers the commit and the ref. Refused
 * for a relative `into`, an `into` that holds anything, a ref the repository lacks, and a URL the place holds no repository at, each
 * leaving `into` as it was.
 */
export function snapshotted(held: Held, { url, ref, into }: PlaceRequests['snapshot']) {
  if (!path.isAbsolute(into)) return refused(`${into} is not an absolute path: name the folder to write the tree into from the root`);
  if (fs.existsSync(into) && !(isDirectory(into) && fs.readdirSync(into).length === 0))
    return refused(`${into} holds something, and a tree is written into an empty folder: move it away, or name another folder`);
  const folder = folderOf(url);
  const origin = folder === undefined ? undefined : checkoutAt(held, folder);
  if (!origin)
    return refused(
      `${url} could not be fetched: the test place reaches a repository by its folder alone, and ${noRepository(folder ?? url)}`,
    );
  const { repo, checkout } = origin;
  const named = ref ?? checkout.branch;
  const id = repo.branches.get(named) ?? repo.tags.get(named) ?? (repo.commits.has(named) ? named : undefined);
  if (id === undefined) return refused(`${url} at ${named} could not be fetched: it has no such branch, tag or commit`);
  writeChanges(into, {}, commitOf(repo, id).tree);
  return { commit: id, ref: named };
}
