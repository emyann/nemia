/**
 * `make`: the workspace a step works in, cut for it — a worktree at `at` on a new branch `name`, the run's branch for the leaf
 * (`runBranch`), from `from`, or the one already there on `name`, taken up where it stands, as a pass that died before filing the step left
 * it. Asked `again`, for a workspace made before and gone since, it is made on its branch as the branch stands, and refused, saying
 * `sourceGone`, where the branch is gone too; what it does of what it finds is `worktreeMake`'s. Each branch of `also` is merged into it,
 * in order; a merge that conflicts is left conflicted, markers and all, since resolving it is the step's work. Then what `.worktreeinclude`
 * lists in `repo` and git ignores there is copied in, never over a file already there, never through a link the worktree holds, never from
 * outside the repository, and never a `node_modules`, which the orchestrator makes. Asked with `given`, the folder `given.from` is then
 * written whole at `given.to` of the worktree, kept out of git by a `.gitignore` of `*` (`givenCopy`). Takes `{ repo, at, run, leaf,
 * from, also, given?, again? }`; answers `{ workspace, branch, conflicts, notes, given? }`: `at`, `name`, the paths left unmerged, what a
 * person should hear of the copies and of a merge that failed, and `given.to` once copied. Refuses a `repo` that is no directory, an `at`
 * that holds a worktree on another branch, a cut git will not make, in git's words, a branch of the run that leads to one that is not
 * (`strayUnder`), and a copy `givenCopy` refuses.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ENTERS_NONE,
  failedWords,
  git,
  gitSays,
  isDirectory,
  nestedIn,
  readInclude,
  refusalLines,
  refused,
  runBranch,
  runRefs,
} from '../git.ts';
import { sharedOf } from '../host.ts';
import { agentStarted } from '../signing.ts';
import { strayUnder } from '../strays.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';
import { worktreeMake, type BranchFound, type WorktreeFound } from '../../../src/place/worktree-make/worktree-make.ts';

/** The identity a merge commit of the run's is made under. */
const AS_RUN = ['-c', 'user.email=wf@local', '-c', 'user.name=wf'];

/**
 * What stands at `at`, off git's own list of worktrees: nothing; the worktree on `name`; one on another branch, or on none; or what a
 * `worktree add` killed half way left, which git keeps locked as `initializing` and which holds no work.
 */
function* standingAt(repo: string, at: string, name: string) {
  const parent = path.dirname(at);
  const listed = path.join(fs.existsSync(parent) ? fs.realpathSync(parent) : parent, path.basename(at));
  const blocks = ((yield* gitSays(repo, ['worktree', 'list', '--porcelain'])) ?? '').split('\n\n').map((block) => block.split('\n'));
  if (blocks.some((lines) => lines[0] === `worktree ${listed}` && lines.includes('locked initializing')))
    return { found: 'cut-short', head: undefined } satisfies Standing as Standing;
  if (!fs.lstatSync(path.join(at, '.git'), { throwIfNoEntry: false }))
    return { found: 'none', head: undefined } satisfies Standing as Standing;
  const head = yield* gitSays(at, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return { found: head === name ? 'ours' : 'other', head } satisfies Standing as Standing;
}

/** What stands at a path, and the branch it is on where git can name one. */
type Standing = { readonly found: WorktreeFound; readonly head: string | undefined };

/** What the branch `name` of `repo` is to a cut from `from`: none, one whose tip `from` already holds, or one with commits of its own. */
function* branchOf(repo: string, name: string, from: string) {
  const ref = `refs/heads/${name}`;
  if ((yield* gitSays(repo, ['rev-parse', '--verify', '--quiet', ref])) === undefined) return 'none' satisfies BranchFound as BranchFound;
  const contained = (yield* gitSays(repo, ['merge-base', '--is-ancestor', ref, from])) !== undefined;
  return (contained ? 'contained' : 'own') satisfies BranchFound as BranchFound;
}

/**
 * The arguments of `git worktree add` for each way of making one, on `name` at `at` from `from`. A new branch follows none, whatever the
 * person's `branch.autoSetupMerge` says: git would write that in the repository's configuration, which it may not write here (`wall.ts`).
 */
const ADDS = {
  'new-branch': (name: string, at: string, from: string) => ['--no-track', '-b', name, at, from],
  'move-branch': (name: string, at: string, from: string) => ['--no-track', '-B', name, at, from],
  'on-branch': (name: string, at: string, _from: string) => [at, name],
} as const;

/**
 * The worktree at `at` on `name`, taken up or made as `worktreeMake` answers: undefined once it is there, else why not. What a cut that
 * died half way left there is cleared first, by force, since it holds no work, and git's entries of worktrees gone from the disk are
 * dropped, which would refuse the path and the branch.
 */
function* stood({ repo, at, from, again }: PlaceRequests['make'], name: string) {
  const { found, head } = yield* standingAt(repo, at, name);
  const branch = found === 'none' || found === 'cut-short' ? yield* branchOf(repo, name, from) : 'none';
  const move = worktreeMake({ at: found, branch, again: again === true });
  if (move.kind === 'take-up') return undefined;
  if (move.kind === 'refused') {
    if (move.as === 'elsewhere')
      return refused(
        `${at} holds a worktree on ${head ?? 'no branch git can name'}, not on ${name}: remove it with git worktree remove, then let the run cut it again`,
      );
    if (move.as === 'branch-gone')
      return { ...refused(`${at} could not be made again: ${repo} has no branch ${name}, which held its work`), sourceGone: true as const };
    return refused(
      `${at} could not be cut on ${name} from ${from}: the branch is there already with commits of its own, which a cut would lose: rename it (git branch -m ${name} <name>), then let the run cut it again`,
    );
  }
  try {
    if (found === 'cut-short') yield* git(repo, ['worktree', 'remove', '-f', '-f', at]);
    yield* git(repo, ['worktree', 'prune']);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    yield* git(repo, ['worktree', 'add', ...ADDS[move.kind](name, at, from)]);
    return undefined;
  } catch (err) {
    return refused(`${at} could not be ${again ? 'made again' : 'cut'} on ${name}${again ? '' : ` from ${from}`}: ${failedWords(err)}`);
  }
}

/**
 * Merge each branch of `also` into `at`: the paths left unmerged, and a note for each merge that failed with nothing unmerged to show for
 * it — a branch git does not have, say. Where `at` holds a repository its index records, which a merge may enter, a branch not merged yet
 * is left out and noted.
 */
function* mergeAll(at: string, also: readonly string[]) {
  const failed: string[] = [];
  const nested = also.length ? yield* nestedIn(at) : [];
  if (also.length) yield* agentStarted(at);
  for (const branch of also) {
    if (nested.length && (yield* gitSays(at, ['merge-base', '--is-ancestor', branch, 'HEAD'])) === undefined) {
      failed.push(
        `merge: ${branch} was not merged — ${at} holds a repository of its own at ${nested.join(', ')}: move it away, then merge the branch there`,
      );
      continue;
    }
    try {
      yield* git(at, [...AS_RUN, 'merge', '--no-edit', branch]);
    } catch (err) {
      failed.push(`merge: ${branch} was not merged — ${failedWords(err)}`);
    }
  }
  const conflicts = ((yield* gitSays(at, ['diff', '--name-only', '--diff-filter=U', ENTERS_NONE])) ?? '').split('\n').filter(Boolean);
  return { conflicts, notes: conflicts.length ? [] : failed };
}

/** Whether `real` is `root` or inside it, both real paths. */
const inside = (root: string, real: string) => {
  const rel = path.relative(root, real);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** Whether `file` is a link itself, wherever it leads, and one that leads nowhere included. */
const isLink = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() === true;

/** The first folder on the way to `rel` of `at` that is a link, by its path from `at`; undefined where none is. */
const linkOnWay = (at: string, rel: string) => {
  const folders = path.normalize(rel).split(path.sep).slice(0, -1);
  return folders.map((_, i) => path.join(...folders.slice(0, i + 1))).find((folder) => isLink(path.join(at, folder)));
};

/**
 * `rel` of `repo` copied to `at`, never over a file already there and never through a link there, which could lead out of the worktree: a
 * note for each path a link left out, and one when the copy failed. A link that stands there as the main checkout has it is what an earlier
 * ask copied, and is no note.
 */
function copied(repo: string, at: string, rel: string) {
  const leftOut = (left: string, link: string) =>
    `.worktreeinclude: left out ${left} — ${link} is a link in the worktree, which a copy never follows: remove it from the branch, and the next worktree cut from it gets the copy`;
  const to = path.join(at, rel);
  const notes: string[] = [];
  const written = (source: string, target: string) => {
    if (!isLink(target)) return true;
    const link = path.relative(at, target);
    if (!isLink(source) || fs.readlinkSync(source) !== fs.readlinkSync(target)) notes.push(leftOut(link, link));
    return false;
  };
  try {
    const onWay = linkOnWay(at, rel);
    if (onWay !== undefined) return [leftOut(rel, onWay)];
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(path.join(repo, rel), to, { recursive: true, force: false, errorOnExist: false, verbatimSymlinks: true, filter: written });
  } catch (err) {
    notes.push(`.worktreeinclude: could not copy ${rel} — ${(err as Error).message}`);
  }
  return notes;
}

/**
 * Copy what `.worktreeinclude` lists from `repo` into `at`, as Claude Code's `--worktree` does: what a person should hear, as notes. Read
 * from the main checkout, never from the worktree a step can edit; only a path git ignores there is copied, since anything else lands as
 * an untracked file the hand-off would commit onto the run's branch. A path the checkout does not have is skipped; one that leads outside
 * the repository, as written or through a link, or that git does not ignore, is refused.
 */
function* includeFiles(repo: string, at: string) {
  const include = readInclude(repo);
  if (include === null) return [];
  if (typeof include === 'string') return [`.worktreeinclude: not read — ${include}`];
  const notes = refusalLines(include.refused).map((line) => `.worktreeinclude: refused ${line}`);
  const root = fs.realpathSync(repo);
  const absent: string[] = [];
  for (const rel of include.copy) {
    let real: string;
    try {
      real = fs.realpathSync(path.join(repo, rel));
    } catch {
      absent.push(rel);
      continue;
    }
    if (!inside(root, real)) notes.push(`.worktreeinclude: refused "${rel}" leads outside the repository`);
    else if ((yield* gitSays(repo, ['check-ignore', '-q', '--', rel])) === undefined)
      notes.push(`.worktreeinclude: refused "${rel}" is not gitignored — the hand-off would commit it`);
    else notes.push(...copied(repo, at, rel));
  }
  if (absent.length) notes.unshift(`.worktreeinclude: skipped ${absent.join(', ')} — not in the main checkout`);
  return notes;
}

/** The file that keeps a copy out of git, written at the top of the copy: it ignores the folder it stands in, itself included. */
const SELF_IGNORED = '.gitignore';

/** Why `to` of `at` is no place to write a copy into, or undefined where it is: a path that leaves `at`, a link or a file on the way. */
function unsafeTarget(at: string, to: string) {
  const parts = to.split(/[\\/]/).filter(Boolean);
  if (path.isAbsolute(to) || parts.length === 0 || parts.some((p) => p === '.' || p === '..'))
    return `${JSON.stringify(to)} is no path inside the workspace: name the copy by a path from it, with no \`..\``;
  for (let i = 1; i <= parts.length; i++) {
    const rel = parts.slice(0, i).join('/');
    const seen = fs.lstatSync(path.join(at, rel), { throwIfNoEntry: false });
    if (!seen) return undefined;
    if (seen.isSymbolicLink()) return `${rel} is a link in ${at}: remove it, and the run writes the copy there on its next pass`;
    if (!seen.isDirectory()) return `${rel} is a file in ${at}, not a folder: move it, and the run writes the copy there on its next pass`;
  }
  return undefined;
}

/**
 * The folder `from` written whole at `to` of the worktree `at`, kept out of git by a `.gitignore` of `*` at its top: the path from the
 * worktree, or a refusal naming the fix. What was at `to` is removed first, so a copy is never merged over an older one; a link inside
 * `from` is not copied. Refused where `to` leaves `at` or passes a link or a file, where git tracks a file under it, which the copy would
 * overwrite and a hand-off commit, and where `from` holds a `.gitignore` at its top, which the one that keeps the copy out of git would
 * replace.
 */
function* givenCopy(at: string, given: NonNullable<PlaceRequests['make']['given']>) {
  const { from, to } = given;
  if (!isDirectory(from)) return refused(`${from} is not a directory, so nothing can be copied to ${to}: give the run its folder again`);
  const unsafe = unsafeTarget(at, to);
  if (unsafe) return refused(`the copy of ${from} was not made: ${unsafe}`);
  let tracked: string;
  try {
    tracked = yield* git(at, ['ls-files', '--', to]);
  } catch (err) {
    return refused(`the copy of ${from} was not made: git could not say what it tracks under ${to} — ${failedWords(err)}`);
  }
  if (tracked)
    return refused(
      `the copy of ${from} was not made: the repository tracks ${tracked.split('\n').join(', ')} under ${to}, which the run keeps for its copy: move them out of ${to} on the base branch`,
    );
  if (fs.lstatSync(path.join(from, SELF_IGNORED), { throwIfNoEntry: false }))
    return refused(
      `the copy of ${from} was not made: it holds a ${SELF_IGNORED} at its top, which the one that keeps the copy out of git would replace: give the file another name`,
    );
  const into = path.join(at, to);
  fs.rmSync(into, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(into), { recursive: true });
  fs.cpSync(from, into, { recursive: true, filter: (src) => !fs.lstatSync(src).isSymbolicLink() });
  fs.writeFileSync(path.join(into, SELF_IGNORED), '*\n');
  return { given: to };
}

/** The verb's body. */
export function* make(request: PlaceRequests['make']) {
  const { repo, at, run, leaf, also, given } = request;
  const name = runBranch(run, leaf);
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so no workspace can be cut from it`);
  const shared = sharedOf(repo);
  const strayed = shared && strayUnder(shared, runRefs(run), runRefs(run));
  if (strayed) return refused(`no workspace is cut for ${name}: ${strayed}`);
  const unmade = yield* stood(request, name);
  if (unmade) return unmade;
  const merged = yield* mergeAll(at, also);
  const notes = [...merged.notes, ...(yield* includeFiles(repo, at))];
  if (!given) return { workspace: at, branch: name, conflicts: merged.conflicts, notes };
  const copy = yield* givenCopy(at, given);
  if ('refused' in copy) return copy;
  return {
    workspace: at,
    branch: name,
    conflicts: merged.conflicts,
    notes: [...notes, `${copy.given}: ${given.from} copied in, which git ignores`],
    given: copy.given,
  };
}
