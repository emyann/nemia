/**
 * The reads of git a landing makes, in the folder its hook works in, whichever way the factory lands: the run's result branches here
 * (`tips`), what a commit leaves out of them (`leftOut`), the merge that brought them into the base (`mergeOf`), how two commits stand
 * (`descends`), and the one fetch of `origin`; and the one push, of a run's branch. A read that fails refuses.
 */
import { fetchedAside, inAside } from './aside.ts';
import { Refusal, type Ran, git, refuseStrayRemote, run, sharedOf } from './command.ts';
import { here } from './here.ts';
import { inTurn } from './in-turn.ts';

/** A result branch of the run in this checkout, with its tip. */
export type Branch = { branch: string; tip: string };

/**
 * The branches of `named` that `head` leaves out, each with its commits whose patch `head` has no equivalent of. A branch is judged by
 * patch, not ancestry (`git cherry <head> <tip>`, whose `+` lines are those commits): a part taken into the run's branch as a commit
 * of its own is never an ancestor of the head, yet nothing of it is left out.
 * @param named The run's result branches, each with its tip.
 * @param head The commit the branches are judged against: a pull request's head, a merge commit, or the base's tip.
 */
export async function leftOut(named: readonly Branch[], head: string) {
  const each = named.map(async ({ branch, tip }) => ({
    branch,
    commits: (await git(`what of \`${branch}\` ${short(head)} has no patch of`, 'cherry', head, tip))
      .split('\n')
      .filter((line) => line.startsWith('+ '))
      .map((line) => line.slice(2, 14)),
  }));
  return (await Promise.all(each)).filter((it) => it.commits.length > 0);
}

/**
 * The latest merge commit on the first-parent line of `onto` that merged a tip of `named` into it, whatever landed after it; undefined
 * where none did, as where the base was fast-forwarded to the result or its commits were picked by hand.
 * @param named The run's result branches, each with its tip.
 * @param onto The base branch here.
 */
export async function mergeOf(named: readonly Branch[], onto: string) {
  const tipsNamed = named.map((it) => it.tip);
  const merges = await git(`the merges of \`${onto}\``, 'log', '--first-parent', '--merges', '--format=%H %P', onto, '--not', ...tipsNamed);
  return merges
    .split('\n')
    .map((line) => line.split(' '))
    .find(([, , ...brought]) => brought.some((parent) => tipsNamed.includes(parent)))?.[0];
}

/** `left`, each branch with its commits, said in a sentence. */
export const withCommits = (left: readonly { branch: string; commits: string[] }[]) =>
  left.map((it) => `\`${it.branch}\` (${it.commits.join(', ')})`).join(', ');

/** The first twelve characters of a commit. @param sha The commit. */
export const short = (sha: string) => sha.slice(0, 12);

/** The run's result branches in this checkout, each with its tip: `refs/heads/wf/<id>/*`; none where it has none here. */
export async function tips(id: string) {
  const listed = await git(
    `the result branches of ${id}`,
    'for-each-ref',
    '--format=%(refname:short) %(objectname)',
    `refs/heads/wf/${id}/`,
  );
  return listed
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [branch, tip] = line.split(' ');
      return { branch, tip } satisfies Branch;
    });
}

/**
 * Whether `tip` descends from `head`: false where this checkout lacks `head` (nothing here descends from it) or `head` is no ancestor
 * (git answers 1); refuses, naming the command, where git fails to answer, so a failed read is never taken for a no.
 * @param head The commit the pull request shows.
 * @param tip The tip of the run's branch here.
 */
export async function descends(head: string, tip: string) {
  return (await ancestry(head, tip)) === 'descends';
}

/**
 * How `tip` stands to `head`: `absent` where this checkout lacks `head` (`git cat-file -e` exits 1), `diverged` where `head` is no
 * ancestor (`git merge-base --is-ancestor` exits 1), else `descends`; refuses, naming the command, its exit status and what git said,
 * on any other status, so a failed read is never taken for a no.
 * @param head The commit the pull request shows.
 * @param tip The tip of the run's branch here.
 */
export async function ancestry(head: string, tip: string) {
  const failed = (cmd: string, ran: { status: number | null; err: string }) =>
    new Refusal(
      `cannot tell how ${tip.slice(0, 12)} stands to ${head.slice(0, 12)}, since \`git ${cmd}\` ended with status ${ran.status ?? 'none'}: ${ran.err}`,
    );
  const known = await run('git', ['cat-file', '-e', head]);
  if (known.status === 1) return 'absent' as const;
  if (known.status !== 0) throw failed('cat-file -e', known);
  const ran = await run('git', ['merge-base', '--is-ancestor', head, tip]);
  if (ran.status === 0) return 'descends' as const;
  if (ran.status === 1) return 'diverged' as const;
  throw failed('merge-base --is-ancestor', ran);
}

/**
 * The fetch of each repository a factory asked for and not started yet, which every ask before it starts shares. A free lock starts its
 * work at once, so the work waits a turn before it takes its entry off: the entry is then there.
 */
const queued = new Map<string, Promise<Ran>>();

/**
 * Fetches `origin`, one fetch of a repository at a time: what was asked while another ran is one fetch after it, made for all who asked.
 * Refuses, nothing fetched, while a ref outside the branches leads by name to one, which the fetch would move.
 * @param cwd A folder of the repository; the hook's where none is given.
 */
export const fetched = (cwd = here().cwd) => {
  const of = sharedOf(cwd) ?? cwd;
  const key = `${here().factory} ${of}`;
  const asked = queued.get(key);
  if (asked !== undefined) return asked;
  const made = inTurn({ kind: 'repository', of }, async () => {
    await Promise.resolve();
    queued.delete(key);
    refuseStrayRemote(cwd, '`origin` is not fetched');
    return await fetchedAside(cwd, of);
  });
  queued.set(key, made);
  return made;
};

/**
 * The commit `commit` pushed to `branch` of `origin`, never forced: that branch alone, no tag and no submodule with it whatever the
 * repository's settings ask. It runs no git hook, as no git here does (`run`), and is pushed from a repository aside, so it writes nothing
 * here: what git last read of that branch of the remote moves at the next fetch. Refuses where git's record of the remote leads to a
 * branch here, which that fetch would move.
 * @param cwd The folder of the repository, or of a worktree of it.
 * @param commit The commit to push, by its hash.
 * @param branch The run's branch, the one ref written.
 */
export const pushTo = (cwd: string, commit: string, branch: string) => {
  const of = sharedOf(cwd) ?? cwd;
  return inTurn({ kind: 'repository', of }, async () => {
    refuseStrayRemote(cwd, `\`${branch}\` is not pushed`);
    const push = ['push', '--no-follow-tags', '--no-recurse-submodules', 'origin', `${commit}:refs/heads/${branch}`];
    return await inAside(cwd, of, async (at, top) => await run('git', push, top, at));
  });
};
