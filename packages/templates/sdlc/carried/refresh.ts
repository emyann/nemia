/**
 * The refresh of a branch onto its base, which two programs run: `land.ts`, sdlc's landing program, for the condition `turn`, and
 * `ci-watch.ts` for the condition `ci` of a round whose pull request conflicts with its base, so a conflict only in derived files costs
 * the try nothing. It runs where the factory names a command that
 * derives files of its own (`--refresh <cmd>`, the paths it owns `--derives <paths>`) and the run's pull request lacks the base: two
 * runs that change one derived file side by side (a version, a digest) would otherwise meet at the landing as a conflict no review can
 * answer, since what the second must write depends on what the first landed. So the base is merged into the run's branch here, in the
 * worktree that has the branch checked out (a scratch one, removed after, where none has), the factory's install is run in it by `sh -c`
 * where it names one (`--install <cmd>`), so the dependencies are the merged tree's and not the branch's (or none, in a scratch worktree),
 * then the factory's command by `sh -c` to derive its files again from the merged tree, the two sharing one bound, and the result is
 * pushed for CI to judge; the condition `ci` waits on it, and the program merges it once the condition `landed` is due. It imports
 * `exec.ts` alone, as a carried script may import a sibling the run froze with it.
 *
 * The bound is mechanical, since the review read a head that no longer lands as is: the head pushed is git's plain merge of the reviewed
 * head and the base (`git merge-tree --write-tree`), differing from it only in the paths `--derives` names. An install or a command that
 * exits non-zero (its stderr quoted), a path left unmerged, a change it left out of the index, and a difference from the plain merge
 * outside those paths each take the merge back (`git merge --abort`, then `git reset --hard` of what an install or a command wrote out of
 * the index, the worktree having been clean before the merge) and refuse, nothing pushed. A merge that went clean and that the command
 * changed nothing of is taken back too and the head stands as it was. Otherwise the merge is committed and pushed to the branch with no
 * force (`git push origin <sha>:refs/heads/<branch>`).
 *
 * `land.ts` asks the same trial again for the condition `landed` (`refreshes`), where the base moved past the head `ci` judged: a trial
 * that goes clean and changes nothing says GitHub's merge of that head lands the tree the refresh would have made, so it is merged as it
 * is; any other is taken back, nothing pushed, and the head refused.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Refusal, git, run } from './exec.ts';

/** What the program hands the refresh: the pull request at the reviewed tip of `branch`, the base, the factory's command and paths. */
type Asked = {
  pr: number;
  branch: string;
  tip: string;
  onto: string;
  command: string;
  derives: string;
  /** The factory's command that installs the merged tree's dependencies before `command`, or empty where it names none. */
  install: string;
  /** The line a person types to run the land step again, which a refusal ends with. */
  retry: string;
};

/** How long the factory's install and command may run together, in milliseconds. */
const COMMAND_BOUND = 300_000;

/** The most bytes the command may print before it is cut off. */
const OUTPUT_BYTES = 16 * 1024 * 1024;

/** `git -C at args`, trimmed; refuses, saying what could not be told, when it fails. */
const gitAt = (at: string, what: string, ...args: string[]) => git(what, '-C', at, ...args);

/** Whether a merge is in progress in the worktree `at`. */
const merging = (at: string) => run('git', ['-C', at, 'rev-parse', '-q', '--verify', 'MERGE_HEAD']).status === 0;

/**
 * Whether the reviewed tip lacks the base as the remote has it now, after a `git fetch origin`; refuses a fetch that fails, since a
 * landing that read a stale base would refresh against the wrong one.
 */
export function lacksBase(onto: string, tip: string, retry: string) {
  const fetched = run('git', ['fetch', 'origin']);
  if (fetched.status !== 0)
    throw new Refusal(`\`git fetch origin\` failed, so the base this landing merges onto is unknown: ${fetched.err}\n${retry}`);
  return run('git', ['merge-base', '--is-ancestor', `origin/${onto}`, tip]).status !== 0;
}

/** The worktree of this repository with `branch` checked out, or none: read from `git worktree list --porcelain`. */
function checkedOut(branch: string) {
  const blocks = git('the worktrees of this repository', 'worktree', 'list', '--porcelain').split('\n\n');
  const block = blocks.find((it) => it.split('\n').includes(`branch refs/heads/${branch}`));
  return block
    ?.split('\n')
    .find((line) => line.startsWith('worktree '))
    ?.slice('worktree '.length);
}

/** The worktree `at` read as a refresh needs it: clean, with no merge in progress. Refuses one a person is working in, naming it. */
function quiet(at: string, branch: string, retry: string) {
  const dirty = gitAt(at, `whether ${at} is clean`, 'status', '--porcelain', '--untracked-files=no');
  if (dirty || merging(at))
    throw new Refusal(
      `\`${at}\` has \`${branch}\` checked out with ${dirty ? `uncommitted changes:\n${dirty}\n ` : 'a merge in progress, and'} the ` +
        'landing merges the base into it there: a person commits or puts the changes aside (or `git merge --abort`s), then the step ' +
        `is retried. Nothing is merged or pushed.\n${retry}`,
    );
}

/** The paths `derives` names, each as a git pathspec left out of a diff: `:(exclude,glob)<path>`. */
const excluded = (derives: string) =>
  derives
    .split(/\s+/)
    .filter(Boolean)
    .map((it) => `:(exclude,glob)${it}`);

/** `command` run by `sh -c` at the root of the worktree `at`, for at most `bound` milliseconds. */
const shell = (at: string, command: string, bound: number) =>
  spawnSync('sh', ['-c', command], {
    cwd: at,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: bound,
    maxBuffer: OUTPUT_BYTES,
  });

/** What a command that ran said of its end: that it did not finish, or its exit. */
const ended = (status: number | null) => (status === null ? 'did not finish' : `exited ${status}`);

/**
 * The factory's install of `a` run in the worktree `at`, a merge of the base in progress there, so the refresh reads the dependencies
 * the merged tree names: the milliseconds it took, none where `a` names no install. Refuses, its stderr quoted, where it failed.
 */
function install(at: string, a: Asked) {
  if (!a.install) return 0;
  const started = performance.now();
  const ran = shell(at, a.install, COMMAND_BOUND);
  if (ran.status !== 0)
    throw new Refusal(
      `the factory's install (\`${a.install}\`) ${ended(ran.status)} on the base merged into \`${a.branch}\`, so the refresh was not ` +
        `run, the landing took the merge back and pushed nothing. It said:\n${(ran.stderr || ran.error?.message || '').trim()}\n` +
        `  Fix what it names (the factory's \`landingInstall\`, or the dependencies on the base), or run it by hand in \`${at}\` after ` +
        `\`git merge --no-ff --no-commit origin/${a.onto}\`.\n${a.retry}`,
    );
  return performance.now() - started;
}

/**
 * The trial in the worktree `at`, a merge of the base in progress there and the factory's install run, which took `spent`
 * milliseconds of the bound: the factory's command run, and the index it left read against git's plain merge. Refuses where the
 * command failed, left a path unmerged or a change out of the index, or changed anything outside the derived paths. True where the
 * result is the plain merge and that went clean: there is nothing to refresh.
 */
function tried(at: string, a: Asked, spent: number) {
  const ran = shell(at, a.command, Math.max(1, Math.round(COMMAND_BOUND - spent)));
  if (ran.status !== 0)
    throw new Refusal(
      `the factory's refresh (\`${a.command}\`) ${ended(ran.status)} on the base merged ` +
        `into \`${a.branch}\`, so the refresh took the merge back and pushed nothing. It said:\n${(ran.stderr || ran.error?.message || '').trim()}\n` +
        `  Fix what it names on the branch, or run it by hand in \`${at}\` after \`git merge --no-ff --no-commit origin/${a.onto}\`` +
        `${a.install ? '' : ": a refresh that needs what the base added to the dependencies names the factory's install in `landingInstall`"}.\n${a.retry}`,
    );
  const unmerged = gitAt(at, 'the paths left unmerged', 'diff', '--name-only', '--diff-filter=U');
  if (unmerged)
    throw new Refusal(
      `merging \`${a.onto}\` into \`${a.branch}\` leaves ${unmerged.split('\n').join(', ')} unmerged after the factory's refresh, which ` +
        `resolves only the paths it derives (${a.derives || 'none'}): the work merges its base and goes round again, the review ` +
        `sending it back. Nothing is pushed.\n${a.retry}`,
    );
  const unstaged = gitAt(at, 'what the refresh left out of the index', 'diff', '--name-only');
  if (unstaged)
    throw new Refusal(
      `the factory's ${a.install ? 'install or refresh' : 'refresh'} changed ${unstaged.split('\n').join(', ')} and left ${unstaged.includes('\n') ? 'them' : 'it'} out of the ` +
        `index: an install changes no tracked file, and a refresh \`git add\`s each file it derives. Fix the command, then the step is retried. Nothing is pushed.\n${a.retry}`,
    );
  const index = gitAt(at, 'the tree the refresh made', 'write-tree');
  const plain = run('git', ['-C', at, 'merge-tree', '--write-tree', a.tip, `origin/${a.onto}`]);
  if (plain.status !== 0 && plain.status !== 1)
    throw new Refusal(`\`git merge-tree --write-tree\` failed, so the refresh cannot be bounded: ${plain.err}\n${a.retry}`);
  const tree = plain.out.split('\n')[0].trim();
  const outside = gitAt(at, 'what the refresh changed', 'diff', '--name-only', tree, index, '--', '.', ...excluded(a.derives));
  if (outside)
    throw new Refusal(
      `the base merged into \`${a.branch}\` and refreshed differs from git's plain merge in ${outside.split('\n').join(', ')}, outside the ` +
        `paths the factory derives (${a.derives || 'none'}), and a landing lands nothing the review did not read but those: fix the ` +
        `factory's refresh or its \`landingDerives\`, or merge the base into the branch and send it round. Nothing is pushed.\n${a.retry}`,
    );
  return plain.status === 0 && tree === index;
}

/** The merge in `at` committed and pushed to the branch, never forced: the head pushed. Takes the commit back where the push failed. */
function pushed(at: string, a: Asked) {
  gitAt(at, 'the refreshed merge', 'commit', '-q', '--no-verify', '-m', `Merge ${a.onto} into ${a.branch}, its derived files refreshed`);
  const head = gitAt(at, 'the refreshed head', 'rev-parse', 'HEAD');
  const push = run('git', ['push', 'origin', `${head}:refs/heads/${a.branch}`]);
  if (push.status !== 0) {
    gitAt(at, 'the branch put back on its reviewed tip', 'reset', '-q', '--hard', a.tip);
    throw new Refusal(
      `\`git push origin ${head.slice(0, 12)}:refs/heads/${a.branch}\` was declined, so the refreshed merge was taken back and ` +
        `\`${a.branch}\` is at the reviewed tip again: ${push.err}\n${a.retry}`,
    );
  }
  return head;
}

/**
 * The base merged into `a`'s branch in the worktree that has it checked out (a scratch one where none has), the factory's install and
 * command run, and the result bounded by `tried`: then `then` given the worktree, with the merge still in progress, and whether the
 * result is git's plain merge, gone clean. Takes the merge back where `tried` refused or `then` threw, and removes a scratch worktree.
 * @param a The pull request, its branch and tip, the base, and the factory's install, command and derived paths.
 * @param then What is done with the trial: committed and pushed, or read and taken back.
 */
function trial<T>(a: Asked, then: (at: string, same: boolean) => T) {
  const held = checkedOut(a.branch);
  if (held) quiet(held, a.branch, a.retry);
  const at = held ?? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-refresh-')), 'tree');
  if (!held) git('a scratch worktree of the branch', 'worktree', 'add', '-q', at, a.branch);
  try {
    const merged = run('git', ['-C', at, 'merge', '-q', '--no-ff', '--no-commit', `origin/${a.onto}`]);
    if (!merging(at)) throw new Refusal(`\`git merge origin/${a.onto}\` did not start in \`${at}\`: ${merged.err}\n${a.retry}`);
    try {
      return then(at, tried(at, a, install(at, a)));
    } catch (err) {
      if (merging(at)) run('git', ['-C', at, 'merge', '--abort']);
      run('git', ['-C', at, 'reset', '-q', '--hard']);
      throw err;
    }
  } finally {
    if (!held) {
      run('git', ['worktree', 'remove', '--force', at]);
      fs.rmSync(path.dirname(at), { recursive: true, force: true });
    }
  }
}

/** The trial in `at` taken back, the worktree on the reviewed tip as it was: what an install or a command wrote reset too. */
const takenBack = (at: string) => {
  run('git', ['-C', at, 'merge', '--abort']);
  run('git', ['-C', at, 'reset', '-q', '--hard']);
};

/**
 * The refresh of `a`'s branch, which lacks the base: the head it pushed, or none where the trial went clean and changed nothing, the head
 * then standing as it was. Refuses as `tried` does, and a worktree a person is working in.
 * @param a The pull request, its branch and tip, the base, and the factory's install, command and derived paths.
 */
export function refresh(a: Asked) {
  return trial(a, (at, same) => {
    if (!same) return pushed(at, a);
    takenBack(at);
    return undefined;
  });
}

/**
 * Whether the refresh of `a`'s branch, which lacks the base, would change anything: false where merging the base goes clean and the
 * factory's command derives nothing new, so git's plain merge of the head and the base, the tree GitHub's merge commit holds, is the tree
 * the refresh would make. The trial is always taken back and nothing is pushed. Refuses as `tried` does, and a worktree a person is
 * working in.
 * @param a The pull request, its branch and tip, the base, and the factory's install, command and derived paths.
 */
export function refreshes(a: Asked) {
  return trial(a, (at, same) => {
    takenBack(at);
    return !same;
  });
}
