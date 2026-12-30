/**
 * The refresh of a branch onto its base, which two programs run: `land.ts`, sdlc's landing program, for the conditions `turn` and `landed`
 * (a base that moved after the turn), and `ci-watch.ts` for the condition `ci` of a round whose pull request conflicts with its base, so a
 * conflict only in derived files costs the try nothing. It runs wherever the run's pull request lacks the base, whether or not the factory
 * names a command that derives files of its own (`--refresh <cmd>`, the paths it owns `--derives <paths>`): CI must judge the tree that
 * lands, and two runs that change one derived file side by side (a version, a digest) would otherwise meet at the landing as a conflict no
 * review can answer. So the base is merged into the run's branch here, in the worktree that has the branch checked out (a scratch one,
 * removed after, where none has), the factory's install is run in it where it names one (`--install <cmd>`), so the dependencies are the
 * merged tree's and not the branch's (or none, in a scratch worktree), then the factory's command where it names one, to derive its files
 * again from the merged tree, and the result is pushed for CI to judge. Both run what the branch holds, so each runs behind the wall
 * (`walled`, `exec.ts`), with no sign-in; the commit and the push are this program's. Where one could not be run (`NotRun`, which the
 * program writes on the condition), or the machine had no room for it in ten minutes (`Unread`), the merge is taken back and the next
 * pass asks again; the condition `ci` waits on it, and the program merges it once the condition `landed` is due. It imports `exec.ts` and
 * `remedies.ts`, as a carried script may import a sibling the run froze with it.
 *
 * A refusal says only why, and carries what mends it (`Refusal.mend`), which its program writes as the condition's fixes.
 *
 * The bound is mechanical, since the review read a head that no longer lands as is: the head pushed is git's plain merge of the reviewed
 * head and the base (`git merge-tree --write-tree`), differing from it only in the paths `--derives` names. An install or a command that
 * exits non-zero (its stderr quoted), a path left unmerged, a change it left out of the index, and a difference from the plain merge
 * outside those paths each take the merge back (`git merge --abort`, then `git reset --hard` of what an install or a command wrote out of
 * the index, the worktree having been clean before the merge) and refuse, nothing pushed. A path the merge leaves unmerged outside those
 * the factory derives is refused as `Unmerged` before either command runs: no command may resolve it, and one run on such a tree fails for
 * the conflict and not for itself, which would leave to a person what the work's own session resolves. Otherwise the merge is committed
 * and pushed to the branch with no force and no git hook run (`pushTo`, `exec.ts`), even where the command changed nothing: CI must
 * judge the tree
 * that lands, and a head that lacks the base is not that tree.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ENTERS_NONE, Refusal, git, pushTo, run, walled } from './exec.ts';
import { MENDS } from './remedies.ts';

/** What the program hands the refresh: the pull request at the reviewed tip of `branch`, the base, the factory's command and paths. */
type Asked = {
  /** The run's id, which the factory's commands are run for. */
  run: string;
  pr: number;
  branch: string;
  tip: string;
  onto: string;
  command: string;
  derives: string;
  /** The factory's command that installs the merged tree's dependencies before `command`, or empty where it names none. */
  install: string;
  /** The memory `install` asks of the machine, a Kubernetes quantity, or empty for what a check asks by default. */
  installMemory: string;
  /** Told which of the two commands waits for the machine's room, and for what, where the program says so of its condition. */
  held?: (said: string) => void;
};

/**
 * The refusal of a refresh that leaves a path unmerged outside the paths the factory derives: a conflict the work's own session resolves by
 * merging the base, where the step has one, unlike every other refusal here, which a person answers. `files` are the paths left unmerged.
 */
export class Unmerged extends Refusal {
  files: readonly string[] = [];
}

/**
 * The refusal of a factory's command that failed while paths it derives were still unmerged: a person's, whose fixes offer the merge to
 * the work's own session beside the command, since either may be at fault.
 */
export class FailedOnConflict extends Refusal {}

/** Refuses the paths `unmerged`, where there are any, as `a`'s conflict; `when` says when they were read. */
function refuseUnmerged(unmerged: readonly string[], a: Asked, when: string) {
  if (unmerged.length === 0) return;
  const refusal = new Unmerged(
    `merging \`${a.onto}\` into \`${a.branch}\` leaves ${unmerged.join(', ')} unmerged ${when} the factory's refresh, which ` +
      `resolves only the paths it derives (${a.derives || 'none'}). Nothing is pushed.`,
  );
  refusal.files = unmerged;
  throw refusal;
}

/** How long the factory's install, and its command, may each run, in seconds. */
const COMMAND_SECONDS = 300;

/** `git -C at args`, trimmed; refuses, saying what could not be told, when it fails. */
const gitAt = (at: string, what: string, ...args: string[]) => git(what, '-C', at, ...args);

/** Whether a merge is in progress in the worktree `at`. */
const merging = (at: string) => run('git', ['-C', at, 'rev-parse', '-q', '--verify', 'MERGE_HEAD']).status === 0;

/**
 * Whether the reviewed tip lacks the base as the remote has it now, after a `git fetch origin`; refuses a fetch that fails, since a
 * landing that read a stale base would refresh against the wrong one.
 * @param onto The base branch.
 * @param tip The reviewed commit.
 */
export function lacksBase(onto: string, tip: string) {
  const fetched = run('git', ['fetch', 'origin']);
  if (fetched.status !== 0)
    throw new Refusal(`\`git fetch origin\` failed, so the base this landing merges onto is unknown: ${fetched.err}`);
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

/** The repositories inside the worktree `at` that its index records and that are there, each by its path. */
const nestedIn = (at: string) =>
  gitAt(at, `which repositories ${at} holds`, 'ls-files', '-s', '-z')
    .split('\0')
    .filter((entry) => entry.startsWith('160000 '))
    .map((entry) => path.join(at, entry.slice(entry.indexOf('\t') + 1)))
    .filter((dir) => fs.existsSync(path.join(dir, '.git')));

/**
 * The worktree `at` read as a refresh needs it: clean, with no merge in progress, and no repository of its own inside it, which a merge
 * would enter and run by that repository's configuration. Refuses one a person is working in, and one that holds a repository, naming it.
 */
function quiet(at: string, branch: string) {
  const nested = nestedIn(at);
  if (nested.length)
    throw new Refusal(
      `${nested.join(', ')} is a repository inside the worktree \`${branch}\` is checked out in, and git would run what its configuration ` +
        'names as the landing merges the base there. Nothing is merged or pushed.',
      MENDS.nested(nested.join(', ')),
    );
  const dirty = gitAt(at, `whether ${at} is clean`, 'status', '--porcelain', '--untracked-files=no', ENTERS_NONE);
  if (dirty || merging(at))
    throw new Refusal(
      `\`${at}\` has \`${branch}\` checked out with ${dirty ? `uncommitted changes:\n${dirty}\n ` : 'a merge in progress, and'} the ` +
        'landing merges the base into it there. Nothing is merged or pushed.',
      MENDS.unclean(at),
    );
}

/** The paths `derives` names, each as a git pathspec left out of a diff: `:(exclude,glob)<path>`. */
const excluded = (derives: string) =>
  derives
    .split(/\s+/)
    .filter(Boolean)
    .map((it) => `:(exclude,glob)${it}`);

/** The paths the merge in progress in `at` leaves unmerged, those `derives` names left out. */
const unmergedIn = (at: string, derives = '') =>
  gitAt(at, 'the paths left unmerged', 'diff', '--name-only', '--diff-filter=U', ENTERS_NONE, '--', '.', ...excluded(derives))
    .split('\n')
    .filter(Boolean);

/**
 * The refusal of the factory's command in `setting`, which failed in `at`, saying `message`: `FailedOnConflict` where a path is unmerged
 * there, whose fix sends nobody to merge by hand; else a person is told to see it fail in `where`.
 */
function commandRefused(setting: string, at: string, where: string, a: Asked, message: string) {
  const bare = setting === 'landingRefresh' && a.install === '';
  return unmergedIn(at).length > 0
    ? new FailedOnConflict(message, MENDS.commandFailed(setting, undefined, bare))
    : new Refusal(message, MENDS.commandFailed(setting, { at: where, onto: a.onto }, bare));
}

/** What tells `a`'s program that the factory's `what`, its command `line`, waits for the machine's room, where it asked to be told. */
const heldBy = (a: Asked, what: string, line: string) => (words: string) => a.held?.(`the factory's ${what} (\`${line}\`) ${words}`);

/** What a command that ran said of its end: that it did not finish, or its exit. */
const ended = (status: number | null) => (status === null ? 'did not finish' : `exited ${status}`);

/**
 * The factory's install of `a` run in the worktree `at`, a merge of the base in progress there, so the refresh reads the dependencies
 * the merged tree names. Refuses, its stderr quoted, where it failed. A person is sent to `where`, since a scratch `at` is removed.
 */
function install(at: string, where: string, a: Asked) {
  if (!a.install) return;
  const ran = walled(a.run, at, a.install, COMMAND_SECONDS, {
    memory: a.installMemory,
    setting: 'landingInstallMemoryRequest',
    held: heldBy(a, 'install', a.install),
  });
  if (ran.status !== 0)
    throw commandRefused(
      'landingInstall',
      at,
      where,
      a,
      `the factory's install (\`${a.install}\`) ${ended(ran.status)} on the base merged into \`${a.branch}\`, so the refresh was not ` +
        `run, the landing took the merge back and pushed nothing. It said:\n${ran.err}`,
    );
}

/**
 * The trial in the worktree `at`, a merge of the base in progress there and the factory's install run: the factory's command run, and the
 * index it left read against git's plain merge. Refuses where the command failed, left a path unmerged or a change out of the index, or
 * changed anything outside the derived paths. With no command named, none is run, and a path left unmerged or a difference from git's
 * plain merge still refuses. A person is sent to `where`, as `install` sends them.
 */
function tried(at: string, where: string, a: Asked) {
  const ran = a.command ? walled(a.run, at, a.command, COMMAND_SECONDS, { held: heldBy(a, 'refresh', a.command) }) : undefined;
  if (ran && ran.status !== 0)
    throw commandRefused(
      'landingRefresh',
      at,
      where,
      a,
      `the factory's refresh (\`${a.command}\`) ${ended(ran.status)} on the base merged ` +
        `into \`${a.branch}\`, so the refresh took the merge back and pushed nothing. It said:\n${ran.err}`,
    );
  refuseUnmerged(unmergedIn(at), a, 'after');
  const unstaged = gitAt(at, 'what the refresh left out of the index', 'diff', '--name-only', ENTERS_NONE);
  if (unstaged)
    throw new Refusal(
      `the factory's ${a.install ? 'install or refresh' : 'refresh'} changed ${unstaged.split('\n').join(', ')} and left ${unstaged.includes('\n') ? 'them' : 'it'} out of the ` +
        'index. Nothing is pushed.',
      MENDS.unstaged(),
    );
  const index = gitAt(at, 'the tree the refresh made', 'write-tree');
  const plain = run('git', ['-C', at, 'merge-tree', '--write-tree', a.tip, `origin/${a.onto}`]);
  if (plain.status !== 0 && plain.status !== 1)
    throw new Refusal(`\`git merge-tree --write-tree\` failed, so the refresh cannot be bounded: ${plain.err}`, MENDS.git(where));
  const tree = plain.out.split('\n')[0].trim();
  const outside = gitAt(at, 'what the refresh changed', 'diff', '--name-only', tree, index, '--', '.', ...excluded(a.derives));
  if (outside)
    throw new Refusal(
      `the base merged into \`${a.branch}\` and refreshed differs from git's plain merge in ${outside.split('\n').join(', ')}, outside the ` +
        `paths the factory derives (${a.derives || 'none'}), and a landing lands nothing the review did not read but those. Nothing is pushed.`,
      MENDS.outside(),
    );
}

/** The merge in `at` committed and pushed to the branch, never forced: the head pushed. Takes the commit back where the push failed. */
function pushed(at: string, a: Asked) {
  gitAt(
    at,
    'the refreshed merge',
    'commit',
    '-q',
    '--no-verify',
    '-m',
    `Merge ${a.onto} into ${a.branch}${a.command ? ', its derived files refreshed' : ''}`,
  );
  const head = gitAt(at, 'the refreshed head', 'rev-parse', 'HEAD');
  const push = pushTo(at, head, a.branch);
  if (push.status !== 0) {
    gitAt(at, 'the branch put back on its reviewed tip', 'reset', '-q', '--hard', a.tip);
    throw new Refusal(
      `\`git push origin ${head.slice(0, 12)}:refs/heads/${a.branch}\` was declined, so the refreshed merge was taken back and ` +
        `\`${a.branch}\` is at the reviewed tip again: ${push.err}`,
      MENDS.pushDeclined(a.branch),
    );
  }
  return head;
}

/**
 * The base merged into `a`'s branch, which lacks it, in the worktree that has the branch checked out (a scratch one where none has):
 * a path left unmerged outside the derived ones refused, then the factory's install and command run where it names them, the result
 * bounded by `tried`, then committed and pushed, whether or not
 * the command changed anything, so CI judges the tree that lands: the head pushed. Takes the merge back where `tried` refused, and
 * removes a scratch worktree. Refuses as `tried` does, and a worktree a person is working in.
 * @param a The pull request, its branch and tip, the base, the factory's install, command and derived paths, and who is told one waits.
 */
export function refresh(a: Asked) {
  const held = checkedOut(a.branch);
  if (held) quiet(held, a.branch);
  const at = held ?? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-refresh-')), 'tree');
  const where = held ?? `a checkout of \`${a.branch}\``;
  if (!held) git('a scratch worktree of the branch', 'worktree', 'add', '-q', at, a.branch);
  try {
    const merged = run('git', ['-C', at, 'merge', '-q', '--no-ff', '--no-commit', `origin/${a.onto}`]);
    if (!merging(at)) throw new Refusal(`\`git merge origin/${a.onto}\` did not start in ${where}: ${merged.err}`, MENDS.git(where));
    try {
      refuseUnmerged(unmergedIn(at, a.derives), a, 'before');
      install(at, where, a);
      tried(at, where, a);
      return pushed(at, a);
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
