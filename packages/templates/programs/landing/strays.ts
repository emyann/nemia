/**
 * The refs no git here may write through. A session writes some refs of the repository: its worktree's `HEAD`, its run's branches, a
 * remote's. One may be made to lead to a branch the session cannot write, and git here, outside the wall, would then move that branch when
 * it fetches, pushes or commits. A link of the file system is `links.ts`'s, asked before every git that writes, but at the two refs a
 * landing can put back as they were, the branch that lands and its worktree's `HEAD`. Refs are read as the files git keeps them in:
 * git's own listing leaves out one that leads to a branch not made yet.
 */
import fs from 'node:fs';
import path from 'node:path';

/** A ref git may not write through: the file it is kept in, and what it leads to. */
export type Stray = { readonly file: string; readonly to: string };

/** What a ref that is a link of the file system leads to, in words. */
export const LINK = 'a link';

/** What `read` gives, or undefined where what it reads is gone by then, as git's own lock files come and go. */
const unlessGone = <A>(read: () => A) => {
  try {
    return read();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
};

/**
 * What the ref kept in `file` leads to: another's name, as git spells a branch's whatever the case of the disk; undefined for none.
 * @param file The file.
 */
export function targetOf(file: string) {
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return undefined;
  const named = /^ref:\s*(.*?)\s*$/m.exec(unlessGone(() => fs.readFileSync(file, 'utf8')) ?? '')?.[1];
  return named === undefined ? undefined : path.posix.normalize(named).replace(/^refs\/heads\//i, 'refs/heads/');
}

/** Every entry under `dir` that is no folder, a link included, those under the folder `but` left out. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function* filesUnder(dir: string, but: string): Generator<string> {
  for (const entry of unlessGone(() => fs.readdirSync(dir, { withFileTypes: true })) ?? []) {
    const at = path.join(dir, entry.name);
    if (at === but) continue;
    if (entry.isDirectory()) yield* filesUnder(at, but);
    else yield at;
  }
}

/** Whether `at` is a link of the file system. */
const isLink = (at: string) => fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

/**
 * The link `file` is reached through under `root`, itself or the nearest folder above it; undefined where there is none.
 * @param root The folder whose own links do not count.
 * @param file The file, under it, there or not.
 */
export function linkOn(root: string, file: string) {
  for (let at = file; at !== root && path.dirname(at) !== at; at = path.dirname(at)) if (isLink(at)) return at;
  return undefined;
}

/**
 * The first ref outside the branches that leads by name to a branch, which a fetch or a push would write through; undefined where none
 * does. One that leads to another ref outside them is no such ref: the other is looked at too.
 * @param shared The folder git keeps the repository in.
 */
export function strayRemote(shared: string) {
  const refs = path.join(shared, 'refs');
  for (const file of filesUnder(refs, path.join(refs, 'heads'))) {
    const to = targetOf(file);
    if (to !== undefined && (to.startsWith('refs/heads/') || !to.startsWith('refs/'))) return { file, to } satisfies Stray as Stray;
  }
  return undefined;
}

/**
 * A run's branch where it is no branch of its own: another name of one, or a link, itself or a folder it is in; undefined where it is one.
 * @param shared The folder git keeps the repository in.
 * @param branch The branch, by its short name.
 */
export function strayBranch(shared: string, branch: string) {
  const file = path.join(shared, 'refs', 'heads', branch);
  const link = linkOn(shared, file);
  if (link) return { file: link, to: LINK } satisfies Stray as Stray;
  const to = targetOf(file);
  return to === undefined ? undefined : ({ file, to } satisfies Stray as Stray);
}

/**
 * A worktree's `HEAD` where it is not on the run's branch; undefined where it is.
 * @param own The worktree's own folder in the one git keeps the repository in.
 * @param branch The branch, by its short name.
 */
export function strayHead(own: string, branch: string) {
  const file = path.join(own, 'HEAD');
  const to = isLink(file) ? LINK : (targetOf(file) ?? 'a commit and no branch');
  return to === `refs/heads/${branch}` ? undefined : ({ file, to } satisfies Stray as Stray);
}
