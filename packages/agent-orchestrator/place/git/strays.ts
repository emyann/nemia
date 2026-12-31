/**
 * The refs a git of the host may not write through. A session writes some refs: its worktree's `HEAD`, its run's branches, a remote's.
 * One may be made to lead by name to a branch the session cannot write, a symbolic ref, and git outside the wall would then move that
 * branch when it commits, resets or fetches. A verb that writes refs asks here first, and refuses in these words. A link of the file
 * system in place of a ref is `links.ts`'s, asked before any git that writes.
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

/**
 * The link of the file system `file` is reached through under `root`, itself or the nearest folder above it; undefined where there is none.
 * @param root The folder whose own links do not count, nor any above it.
 * @param file The file, under it, there or not.
 */
export const linkIn = (root: string, file: string) => {
  for (let at = file; at !== root && path.dirname(at) !== at; at = path.dirname(at))
    if (fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return at;
  return undefined;
};

/**
 * `text` as one word of a shell, whatever a session put in it: these words are typed by a person.
 * @param text The word.
 */
export const quoted = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;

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

/** The refs git keeps for each worktree in its own folder, all others in the shared one. */
const OWN_REFS = /^refs\/(?:bisect|rewritten|worktree)\//;

/**
 * The folder of the two `kept` that holds the ref `ref` and its log.
 * @param ref The ref, by its whole name.
 */
export const folderOf = (ref: string) => (ref.startsWith('refs/') && !OWN_REFS.test(ref) ? 'shared' : 'own');

/**
 * The refs a worktree's `HEAD` leads through, one after another, by name: none where it names a commit. A commit writes the log of each.
 * @param kept The folder git keeps the repository in, and the worktree's own.
 */
export function leadsOf(kept: { readonly shared: string; readonly own: string }) {
  const leads: string[] = [];
  for (let at = path.join(kept.own, 'HEAD'); leads.length < MOST_LEADS;) {
    const target = targetOf(at);
    if (target === undefined) break;
    leads.push(target);
    at = path.join(kept[folderOf(target)], target);
  }
  return leads;
}

/**
 * Where the ref kept in `file` strays to, followed to its end through the refs of the folder `shared`: the name git would write;
 * undefined where git may write through it.
 */
function strayTo(shared: string, file: string, ours: string | null) {
  let at = file;
  for (let i = 0; i < MOST_LEADS; i++) {
    const target = targetOf(at);
    if (target === undefined) return undefined;
    if (!target.startsWith('refs/') || gitStrays({ target, ours })) return target;
    at = path.join(shared, target);
  }
  return 'a loop of refs';
}

/** The words of a refusal over the ref kept in `file`, which leads to `to`, and what puts it right, `fix`. */
const strayWords = (file: string, to: string, fix: string) =>
  `${file} leads to ${to}, and git would write there in its place: a session may have left it. ${fix}, then ask again`;

/**
 * The commit the ref kept in `file` was last moved to under its own name, by its log; undefined where it has none.
 * @param shared The folder git keeps the repository in.
 * @param file The file of the ref, under it, there or not.
 */
export function loggedAt(shared: string, file: string) {
  const log = path.join(shared, 'logs', path.relative(shared, file));
  if (!fs.statSync(log, { throwIfNoEntry: false })?.isFile()) return undefined;
  const last = unlessGone(() => fs.readFileSync(log, 'utf8'))
    ?.trimEnd()
    .split('\n')
    .at(-1);
  return /^[0-9a-f]+ ([0-9a-f]{40,64}) /.exec(last ?? '')?.[1];
}

/**
 * The command that puts a ref back at a commit, its log kept.
 * @param shared The folder git keeps the repository in.
 * @param ref The ref, by its whole name.
 * @param commit The commit, or the words that stand for one no log says.
 */
export const putBack = (shared: string, ref: string, commit: string) =>
  `git --git-dir=${quoted(shared)} update-ref --no-deref ${quoted(ref)} ${commit}`;

/**
 * What puts the ref kept in `file` right: it is taken away, and one that has a commit of its own by its log is put back there, since a
 * branch only removed leaves the commits on it under no name. `held` says a worktree is on it, so it is put back whether a log says where
 * or not.
 */
function restored(shared: string, file: string, held = false) {
  const removed = `rm ${quoted(file)}`;
  const commit = loggedAt(shared, file);
  if (commit === undefined && !held) return `Remove it (${removed})`;
  return `Put it back at its own last commit (${removed} && ${putBack(shared, path.relative(shared, file), commit ?? '<commit>')})`;
}

/**
 * Every entry under `dir` that is no folder, a link included; `dir` itself where it is a file.
 * @param dir The folder.
 * @param but A folder under it whose entries are left out.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function* filesUnder(dir: string, but?: string): Generator<string> {
  if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isFile()) return void (yield dir);
  for (const entry of unlessGone(() => fs.readdirSync(dir, { withFileTypes: true })) ?? []) {
    const at = path.join(dir, entry.name);
    if (at === but) continue;
    if (entry.isDirectory()) yield* filesUnder(at, but);
    else yield at;
  }
}

/**
 * Why git may not write the refs under a folder: the first that strays, with the command that puts it right, or undefined where none does.
 * @param shared The folder git keeps the repository in.
 * @param under The folder of refs, from there, such as `refs`.
 * @param ours The folder of the branches of the run whose work is written, or null for a write that is no run's.
 * @param but A folder of refs under it that is not looked at.
 */
export function strayUnder(shared: string, under: string, ours: string | null, but?: string) {
  const dir = path.join(shared, under);
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return undefined;
  for (const file of filesUnder(dir, but && path.join(shared, but))) {
    const to = strayTo(shared, file, ours);
    if (to !== undefined) return strayWords(file, to, restored(shared, file));
  }
  return undefined;
}

/**
 * Why git may not commit in a worktree for a run: its `HEAD` leads to a branch that is not the run's, with the command that switches back,
 * or to one of the run's that leads on elsewhere, with what puts that one back; undefined where it may.
 * @param shared The folder git keeps the repository in.
 * @param own The worktree's own folder in it.
 * @param ours The folder of the branches of the run.
 * @param workspace The worktree.
 */
export function strayHead(shared: string, own: string, ours: string, workspace: string) {
  const head = path.join(own, 'HEAD');
  const back = `${ours}/${path.basename(workspace)}`;
  if (linkIn(own, head)) {
    const file = quoted(head);
    return strayWords(head, 'a link', `Put the worktree back on its branch (rm ${file} && echo ${quoted(`ref: ${back}`)} > ${file})`);
  }
  const target = targetOf(head);
  if (target === undefined) return undefined;
  if (target.startsWith(`${ours}/`)) {
    const file = path.join(shared, target);
    const to = strayTo(shared, file, ours);
    return to && strayWords(file, to, restored(shared, file, true));
  }
  const branch = (ref: string) => ref.replace(/^refs\/heads\//, '');
  return `${workspace} is on ${branch(target)}, which is no branch of this run, so what is not committed there stays uncommitted: switch it back to its own (git -C ${quoted(workspace)} switch ${quoted(branch(back))}), and the next pass commits it there`;
}
