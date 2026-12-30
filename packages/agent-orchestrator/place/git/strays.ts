/**
 * The refs a git of the host may not write through. A session writes some refs: its worktree's `HEAD`, its run's branches, a remote's.
 * One may be made to lead to a branch the session cannot write, as a symbolic ref or as a link of the file system, and git outside the
 * wall would then move that branch when it commits, resets or fetches. A verb that writes refs asks here first, and refuses in these words.
 *
 * Refs are read as the files git keeps them in: git's own listing leaves out one that leads to a branch not made yet, which git would make.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { GitStraysOf } from '../../contracts/git-strays.contract.ts';

/**
 * Whether a ref that leads to `lead.target` is one git may not write through for `lead.ours`.
 * @param lead The branch or other ref it leads to, and the folder of the branches of the run whose work is written, null for none.
 */
export const gitStrays: GitStraysOf = (lead) =>
  lead.target.startsWith('refs/heads/') && !(lead.ours !== null && lead.target.startsWith(lead.ours + '/'));

/** The most refs followed one after another, past git's own limit, so a loop of them ends. */
const MOST_LEADS = 10;

/** Whether `file`, or a folder between `root` and it, is a link of the file system. */
const linked = (root: string, file: string) => {
  for (let at = file; at !== root && path.dirname(at) !== at; at = path.dirname(at))
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return true;
  return false;
};

/** What `read` gives, or undefined where what it reads is gone by then, as git's own lock files come and go. */
const unlessGone = <A>(read: () => A) => {
  try {
    return read();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
};

/** What the ref kept in `file` leads to, spelled as git keeps a branch's name whatever the case of the disk; undefined for none. */
const targetOf = (file: string) => {
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return undefined;
  const named = /^ref:\s*(.*?)\s*$/m.exec(unlessGone(() => fs.readFileSync(file, 'utf8')) ?? '')?.[1];
  return named === undefined ? undefined : path.posix.normalize(named).replace(/^refs\/heads\//i, 'refs/heads/');
};

/**
 * Where the ref kept in `file` strays to, followed to its end through the refs of the folder `shared`: `a link`, or the name git would
 * write; undefined where git may write through it.
 */
function strayTo(shared: string, file: string, ours: string | null) {
  let at = file;
  for (let i = 0; i < MOST_LEADS; i++) {
    if (linked(shared, at)) return 'a link';
    const target = targetOf(at);
    if (target === undefined) return undefined;
    if (!target.startsWith('refs/') || gitStrays({ target, ours })) return target;
    at = path.join(shared, target);
  }
  return 'a loop of refs';
}

/** The words of a refusal over the ref kept in `file`, which leads to `to`. */
const strayWords = (file: string, to: string) =>
  `${file} leads to ${to}, and git would write there in its place: a session may have left it. Remove it (rm '${file}'), then ask again`;

/** Every entry under `dir` that is no folder, a link included, those under the folder `but` left out. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function* filesUnder(dir: string, but?: string): Generator<string> {
  for (const entry of unlessGone(() => fs.readdirSync(dir, { withFileTypes: true })) ?? []) {
    const at = path.join(dir, entry.name);
    if (at === but) continue;
    if (entry.isDirectory()) yield* filesUnder(at, but);
    else yield at;
  }
}

/**
 * Why git may not write the refs under a folder: the first that strays, with the command that removes it, or undefined where none does.
 * @param shared The folder git keeps the repository in.
 * @param under The folder of refs, from there, such as `refs`.
 * @param ours The folder of the branches of the run whose work is written, or null for a write that is no run's.
 * @param but A folder of refs under it that is not looked at.
 */
export function strayUnder(shared: string, under: string, ours: string | null, but?: string) {
  const dir = path.join(shared, under);
  if (linked(shared, dir)) return strayWords(dir, 'a link');
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return undefined;
  for (const file of filesUnder(dir, but && path.join(shared, but))) {
    const to = strayTo(shared, file, ours);
    if (to !== undefined) return strayWords(file, to);
  }
  return undefined;
}

/**
 * Why git may not commit in a worktree for a run: its `HEAD` leads to a branch that is not the run's, with the command that switches back,
 * or to one of the run's that leads on elsewhere; undefined where it may.
 * @param shared The folder git keeps the repository in.
 * @param own The worktree's own folder in it.
 * @param ours The folder of the branches of the run.
 * @param workspace The worktree.
 */
export function strayHead(shared: string, own: string, ours: string, workspace: string) {
  const head = path.join(own, 'HEAD');
  if (linked(own, head)) return strayWords(head, 'a link');
  const target = targetOf(head);
  if (target === undefined) return undefined;
  if (target.startsWith('refs/') && !gitStrays({ target, ours })) {
    const file = path.join(shared, target);
    const to = strayTo(shared, file, ours);
    return to && strayWords(file, to);
  }
  const branch = (ref: string) => ref.replace(/^refs\/heads\//, '');
  const back = `${branch(ours)}/${path.basename(workspace)}`;
  return `${workspace} is on ${branch(target)}, which is no branch of this run, so what is not committed there stays uncommitted: switch it back to its own (git -C ${workspace} switch ${back}), and the next pass commits it there`;
}
