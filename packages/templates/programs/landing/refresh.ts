/**
 * The refresh of a branch onto its base, for a run about to land (`turn`, and `landed` where the base moved after the turn) and for a
 * round whose pull request conflicts with its base (`ci`), so a conflict only in derived files costs the try nothing. CI must judge the
 * tree that lands, and two runs that change one derived file side by side (a version, a digest) would otherwise meet at the landing as a
 * conflict no review can answer. So the base is merged into the run's branch, in the worktree that has it checked out (a scratch one,
 * removed after, where none has); the factory's install is run there where it names one, so the dependencies are the merged tree's; then
 * its command that derives its files again; and the result is pushed for CI to judge. Both commands run what the branch holds, so each
 * runs behind the wall (`walled`), with no sign-in; the commit and the push are this program's. Where one could not be run, the merge is
 * taken back and the hook is asked again.
 *
 * The bound is mechanical, since the review read a head that no longer lands as is: the head pushed is git's plain merge of the reviewed
 * head and the base (`git merge-tree --write-tree`), differing from it only in the paths the factory derives. A command that exits
 * non-zero, a path left unmerged, a change left out of the index, and a difference outside those paths each take the merge back and refuse,
 * nothing pushed. A path the merge leaves unmerged outside those the factory derives is refused as `Unmerged` before either command runs:
 * no command may resolve it, and one run on such a tree fails for the conflict and not for itself, which would leave to a person what the
 * work's own session resolves. A head is pushed even where the command changed nothing: a head that lacks the base is not the tree that
 * lands. One hook refreshes a worktree at a time.
 *
 * The base is read once: the commit `origin/<base>` names as the merge starts is the one merged and the one the result is compared with,
 * since another landing, or a fetch, moves that name while the factory's commands run. A base moved meanwhile is no difference of this
 * run's: the head is pushed without it, and the next pass of `landed` finds the head lacks it and merges it in.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ENTERS_NONE, Refusal, agentStarted, git, refuseStray, refuseStrayRemote, run, sharedOf, walled } from './command.ts';
import { here, toItsEnd } from './here.ts';
import { inTurn } from './in-turn.ts';
import { fetched, pushTo } from './landing.ts';
import { MENDS } from './remedies.ts';
import { LINK, strayBranch, strayHead } from './strays.ts';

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
  held?: (said: string) => Promise<void>;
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
const gitAt = async (at: string, what: string, ...args: string[]) => await git(what, '-C', at, ...args);

/** Whether a merge is in progress in the worktree `at`. */
const merging = async (at: string) => (await run('git', ['-C', at, 'rev-parse', '-q', '--verify', 'MERGE_HEAD'])).status === 0;

/**
 * Whether the reviewed tip lacks the base as the remote has it now, after a `git fetch origin`; refuses a fetch that fails, since a
 * landing that read a stale base would refresh against the wrong one.
 * @param onto The base branch.
 * @param tip The reviewed commit.
 */
export async function lacksBase(onto: string, tip: string) {
  const read = await fetched();
  if (read.status !== 0) throw new Refusal(`\`git fetch origin\` failed, so the base this landing merges onto is unknown: ${read.err}`);
  return (await run('git', ['merge-base', '--is-ancestor', `origin/${onto}`, tip])).status !== 0;
}

/** The worktree of this repository with `branch` checked out, or none: read from `git worktree list --porcelain`. */
async function checkedOut(branch: string) {
  const blocks = (await git('the worktrees of this repository', 'worktree', 'list', '--porcelain')).split('\n\n');
  const block = blocks.find((it) => it.split('\n').includes(`branch refs/heads/${branch}`));
  return block
    ?.split('\n')
    .find((line) => line.startsWith('worktree '))
    ?.slice('worktree '.length);
}

/** The repositories inside the worktree `at` that its index records and that are there, each by its path. */
const nestedIn = async (at: string) =>
  (await gitAt(at, `which repositories ${at} holds`, 'ls-files', '-s', '-z'))
    .split('\0')
    .filter((entry) => entry.startsWith('160000 '))
    .map((entry) => path.join(at, entry.slice(entry.indexOf('\t') + 1)))
    .filter((dir) => fs.existsSync(path.join(dir, '.git')));

/**
 * The worktree `at` read as a refresh needs it: clean, with no merge in progress, and no repository of its own inside it, which a merge
 * would enter and run by that repository's configuration. Refuses one a person is working in, and one that holds a repository, naming it.
 */
async function quiet(at: string, branch: string) {
  const nested = await nestedIn(at);
  if (nested.length)
    throw new Refusal(
      `${nested.join(', ')} is a repository inside the worktree \`${branch}\` is checked out in, and git would run what its configuration ` +
        'names as the landing merges the base there. Nothing is merged or pushed.',
      MENDS.nested(nested.join(', ')),
    );
  const dirty = await gitAt(at, `whether ${at} is clean`, 'status', '--porcelain', '--untracked-files=no', ENTERS_NONE);
  if (dirty || (await merging(at)))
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
const unmergedIn = async (at: string, derives = '') =>
  (await gitAt(at, 'the paths left unmerged', 'diff', '--name-only', '--diff-filter=U', ENTERS_NONE, '--', '.', ...excluded(derives)))
    .split('\n')
    .filter(Boolean);

/**
 * The refusal of the factory's command in `setting`, which failed in `at`, saying `message`: `FailedOnConflict` where a path is unmerged
 * there, whose fix sends nobody to merge by hand; else a person is told to see it fail in `where`.
 */
async function commandRefused(setting: string, at: string, where: string, a: Asked, message: string) {
  const bare = setting === 'landingRefresh' && a.install === '';
  return (await unmergedIn(at)).length > 0
    ? new FailedOnConflict(message, MENDS.commandFailed(setting, undefined, bare))
    : new Refusal(message, MENDS.commandFailed(setting, { at: where, onto: a.onto }, bare));
}

/** What tells `a`'s program that the factory's `what`, its command `line`, waits for the machine's room, where it asked to be told. */
const heldBy = (a: Asked, what: string, line: string) => async (words: string) => a.held?.(`the factory's ${what} (\`${line}\`) ${words}`);

/** What a command that ran said of its end: that it did not finish, or its exit. */
const ended = (status: number | null) => (status === null ? 'did not finish' : `exited ${status}`);

/**
 * The factory's install of `a` run in the worktree `at`, a merge of the base in progress there, so the refresh reads the dependencies
 * the merged tree names. Refuses, its stderr quoted, where it failed. A person is sent to `where`, since a scratch `at` is removed.
 */
async function install(at: string, where: string, a: Asked) {
  if (!a.install) return;
  const ran = await walled(a.run, at, a.install, COMMAND_SECONDS, {
    memory: a.installMemory,
    setting: 'landingInstallMemoryRequest',
    held: heldBy(a, 'install', a.install),
  });
  if (ran.status !== 0)
    throw await commandRefused(
      'landingInstall',
      at,
      where,
      a,
      `the factory's install (\`${a.install}\`) ${ended(ran.status)} on the base merged into \`${a.branch}\`, so the refresh was not ` +
        `run, the landing took the merge back and pushed nothing. It said:\n${ran.err}`,
    );
}

/**
 * The trial in the worktree `at`, a merge of the commit `base` in progress there and the factory's install run: the factory's command run,
 * and the index it left read against git's plain merge of that commit. Refuses where the command failed, left a path unmerged or a
 * change out of the index, or changed anything outside the derived paths. With no command named, none is run, and a path left unmerged or
 * a difference from git's plain merge still refuses. A person is sent to `where`, as `install` sends them.
 */
async function tried(at: string, where: string, a: Asked, base: string) {
  const ran = a.command ? await walled(a.run, at, a.command, COMMAND_SECONDS, { held: heldBy(a, 'refresh', a.command) }) : undefined;
  if (ran && ran.status !== 0)
    throw await commandRefused(
      'landingRefresh',
      at,
      where,
      a,
      `the factory's refresh (\`${a.command}\`) ${ended(ran.status)} on the base merged ` +
        `into \`${a.branch}\`, so the refresh took the merge back and pushed nothing. It said:\n${ran.err}`,
    );
  refuseUnmerged(await unmergedIn(at), a, 'after');
  const unstaged = await gitAt(at, 'what the refresh left out of the index', 'diff', '--name-only', ENTERS_NONE);
  if (unstaged)
    throw new Refusal(
      `the factory's ${a.install ? 'install or refresh' : 'refresh'} changed ${unstaged.split('\n').join(', ')} and left ${unstaged.includes('\n') ? 'them' : 'it'} out of the ` +
        'index. Nothing is pushed.',
      MENDS.unstaged(),
    );
  const index = await gitAt(at, 'the tree the refresh made', 'write-tree');
  const plain = await run('git', ['-C', at, 'merge-tree', '--write-tree', a.tip, base]);
  if (plain.status !== 0 && plain.status !== 1)
    throw new Refusal(`\`git merge-tree --write-tree\` failed, so the refresh cannot be bounded: ${plain.err}`, MENDS.git(where));
  const tree = plain.out.split('\n')[0].trim();
  const outside = await gitAt(at, 'what the refresh changed', 'diff', '--name-only', tree, index, '--', '.', ...excluded(a.derives));
  if (outside)
    throw new Refusal(
      `the base merged into \`${a.branch}\` and refreshed differs from git's plain merge in ${outside.split('\n').join(', ')}, outside the ` +
        `paths the factory derives (${a.derives || 'none'}), and a landing lands nothing the review did not read but those. Nothing is pushed.`,
      MENDS.outside(),
    );
}

/** Refuses `a`'s branch where it leads to another, or is a link: git would commit the merge there. */
function refuseAlias(a: Asked) {
  const { cwd } = here();
  const shared = sharedOf(cwd) ?? cwd;
  refuseStray(strayBranch(shared, a.branch), `\`${a.onto}\` is not merged into \`${a.branch}\``, ({ file }) =>
    MENDS.strayBranch(file, shared, a.branch, a.tip),
  );
}

/**
 * The merge in `at` committed and pushed to the branch, never forced: the head pushed. Takes the commit back where the push failed. Where
 * the merge goes is read again first, since the factory's commands ran what the branch holds, in a worktree they write.
 */
async function pushed(at: string, a: Asked) {
  refuseAlias(a);
  const own = await gitAt(at, `where git keeps ${at}`, 'rev-parse', '--absolute-git-dir');
  refuseStray(strayHead(own, a.branch), `the merge of \`${a.onto}\` is not committed in ${at}`, ({ file, to }) =>
    MENDS.strayHead(file, at, a.branch, to === LINK),
  );
  refuseStrayRemote(at, `\`${a.branch}\` is not pushed`);
  await agentStarted(at);
  await gitAt(
    at,
    'the refreshed merge',
    'commit',
    '-q',
    '--no-verify',
    '-m',
    `Merge ${a.onto} into ${a.branch}${a.command ? ', its derived files refreshed' : ''}`,
  );
  const head = await gitAt(at, 'the refreshed head', 'rev-parse', 'HEAD');
  const push = await pushTo(at, head, a.branch);
  if (push.status !== 0) {
    await gitAt(at, 'the branch put back on its reviewed tip', 'reset', '-q', '--hard', a.tip);
    throw new Refusal(
      `\`git push origin ${head.slice(0, 12)}:refs/heads/${a.branch}\` was declined, so the refreshed merge was taken back and ` +
        `\`${a.branch}\` is at the reviewed tip again: ${push.err}`,
      MENDS.pushDeclined(a.branch),
    );
  }
  return head;
}

/** The refusal `work` ends in, or undefined where it does its work. */
async function refusalOf(work: () => Promise<void> | void) {
  try {
    await work();
    return undefined;
  } catch (err) {
    if (err instanceof Refusal) return err;
    throw err;
  }
}

/**
 * The merge in `at` taken back, to its end though the program is stopped: undefined, or why git may not, as where what the factory's
 * commands ran left a link git would write through. The branch that lands says best how it is put back, where it is what is linked.
 */
const takenBack = (at: string, a: Asked) =>
  toItsEnd(async () => {
    const left = await refusalOf(async () => {
      if (await merging(at)) await run('git', ['-C', at, 'merge', '--abort']);
      await run('git', ['-C', at, 'reset', '-q', '--hard']);
    });
    return left && ((await refusalOf(() => refuseAlias(a))) ?? left);
  });

/**
 * The base merged in the worktree `at`, then installed, refreshed, bounded and pushed: the head pushed. Takes the merge back where any of
 * it refused (`takenBack`), and where it cannot be, says that it is left there and how a person ends it. A person is sent to `where`.
 */
async function merged(at: string, where: string, a: Asked) {
  await quiet(at, a.branch);
  const base = await gitAt(at, `the commit \`origin/${a.onto}\` names`, 'rev-parse', '--verify', `origin/${a.onto}^{commit}`);
  const started = await run('git', ['-C', at, 'merge', '-q', '--no-ff', '--no-commit', base]);
  if (!(await merging(at))) throw new Refusal(`\`git merge origin/${a.onto}\` did not start in ${where}: ${started.err}`, MENDS.git(where));
  try {
    refuseUnmerged(await unmergedIn(at, a.derives), a, 'before');
    await install(at, where, a);
    await tried(at, where, a, base);
    return await toItsEnd(async () => await pushed(at, a));
  } catch (err) {
    const left = await takenBack(at, a);
    if (left === undefined) throw err;
    const why = err instanceof Error && err.message !== left.message ? `${err.message} ` : '';
    throw new Refusal(`${why}${left.message} The merge is left in progress in ${at}.`, left.mend && MENDS.leftMerging(left.mend, at));
  }
}

/** `merged` in a worktree made at `at` for it, and removed after. */
async function scratched(at: string, a: Asked) {
  const { cwd } = here();
  const repository = { kind: 'repository', of: sharedOf(cwd) ?? cwd } as const;
  try {
    await inTurn(repository, async () => await git('a scratch worktree of the branch', 'worktree', 'add', '-q', at, a.branch));
    return await merged(at, `a checkout of \`${a.branch}\``, a);
  } finally {
    try {
      await toItsEnd(async () => await inTurn(repository, async () => await run('git', ['worktree', 'remove', '--force', at])));
    } finally {
      fs.rmSync(path.dirname(at), { recursive: true, force: true });
    }
  }
}

/**
 * The base merged into `a`'s branch, which lacks it, in the worktree that has the branch checked out (a scratch one where none has):
 * a path left unmerged outside the derived ones refused, then the factory's install and command run where it names them, the result
 * bounded by `tried`, then committed and pushed, whether or not
 * the command changed anything, so CI judges the tree that lands: the head pushed. Takes the merge back where `tried` refused, and
 * removes a scratch worktree. Refuses as `tried` does, a worktree a person is working in, and a branch that leads to another.
 * @param a The pull request, its branch and tip, the base, the factory's install, command and derived paths, and who is told one waits.
 */
export async function refresh(a: Asked) {
  refuseAlias(a);
  const held = await checkedOut(a.branch);
  const at = held ?? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-refresh-')), 'tree');
  return await inTurn({ kind: 'tree', of: at }, async () => await (held ? merged(at, held, a) : scratched(at, a)));
}
