/**
 * The fixes the landing's programs write beside a False they leave to a person (`remedies` of a condition's answer): each of them, said
 * once, so the message beside it says only why. A command of Nemia's is an act, its name in the commands table and its arguments; a step
 * outside Nemia is a hint, with the page it is done on where it has one, and is always followed by the recheck that reads the world
 * again once it is done (`mended`). A False for a retry carries none: the step's next session answers it, and reads what to do in its
 * message.
 *
 * Nemia refuses a fix whose command it would not take, and the condition is then never written: `test/remedies.test.ts` has each one
 * judged by Nemia's own readers. Pure. The type of a fix is `objects`' own, taken by a whole `import type`, which the build erases.
 */
import type { Act, Remedy } from 'objects';

/** The fixes of a False, the recommended one first; one at least. */
export type Remedies = [Remedy, ...Remedy[]];

/** A False no session answers: who unblocks it, a person or CI's next word, and the fixes it is never written without. */
export type Barred = { status: 'False'; unblock: 'person' | 'recheck'; remedies: Remedies };

/** The step a condition is written for: its run and its name. */
export type At = { id: string; step: string };

/**
 * What is mended outside Nemia: its name and what to do, the page it is done on, and what is then true, which ends the name of the recheck
 * after it, "Check again once …", in 43 characters at most; none where no recheck could pass, and the run is ended instead.
 */
export type Mend = { name: string; hint: string; once: string | undefined; link?: string };

/** Why something is refused, and what mends it. */
export type Why = { why: string; mend: Mend };

/** A pull request, as far as a fix names it. */
type Pull = { number: number; url: string };

/** The form of a link a fix may carry; one GitHub gives otherwise is left out, since the whole write would be refused for it. */
const LINK = /^(?=.{1,2048}$)https?:\/\/\S+$/;

/** The value of an act's argument. */
const given = <T extends string | boolean | string[]>(value: T) => ({ value });

/** The command that runs again the checks of the step that did not pass. */
const rechecked = ({ id, step }: At) => ({ command: 'retry', args: { runId: given(id), step: given(step), mode: given('recheck') } });

/**
 * The step's refused checks run again.
 * @param at The step.
 * @param name What the fix is called.
 */
export const recheck = (at: At, name = 'Check again') => ({ name, acts: [rechecked(at)] }) satisfies Remedy;

/**
 * The one fix of a run whose labels match no rule: a label the rules take, set over the one it has, then the recheck.
 * @param at The step.
 * @param labels The labels the rules take, each a whole `key=value`.
 */
export function relabel(at: At, labels: readonly string[]) {
  const taken = [...new Set(labels)];
  const said = taken.length === 1 ? given(taken) : { choice: taken };
  const label = { command: 'label', args: { resource: given(`runs/${at.id}`), labels: said, overwrite: given(true) } };
  return [{ name: 'Label the run and check again', acts: [label, rechecked(at)] }] satisfies Remedies;
}

/**
 * A step outside Nemia, then the recheck that reads it done, or the end of a run no recheck could pass.
 * @param at The step.
 * @param mend What is done, and where.
 */
export function mended(at: At, { name, hint, once, link }: Mend) {
  const done = link !== undefined && LINK.test(link) ? { name, hint, link } : { name, hint };
  const next =
    once === undefined
      ? { name: 'End the run', acts: [{ command: 'cancel', args: { runId: given(at.id) } }] }
      : recheck(at, `Check again once ${once}`);
  return [done, next] satisfies Remedies;
}

/**
 * The work sent back to the implementer to take its base in, or the recheck once it is mended.
 * @param at The land step.
 * @param words Whether the implementer needs words to know what to fix, as for a red: a conflict says itself.
 */
export function sendBack(at: At, words: boolean) {
  const base = { runId: given(at.id), base: given(true) };
  const back: Act = { command: 'refresh', args: words ? { ...base, message: { open: 'what to fix' } } : base };
  return [{ name: 'Send the work back', acts: [back] }, recheck(at, 'Check again once it is mended')] satisfies Remedies;
}

/**
 * The step's session asked to merge its base once more, or the recheck once a person merged it.
 * @param at The step, one with a session of its own.
 */
export function askAgain(at: At) {
  const asked = { command: 'retry', args: { runId: given(at.id), step: given(at.step), message: { open: 'the conflict' } } };
  return [{ name: 'Ask for the merge once more', acts: [asked] }, recheck(at, 'Check again once the base is merged')] satisfies Remedies;
}

/** The page of the repository the pull request at `url` is in. */
const repositoryOf = (url: string) => url.replace(/\/pull\/\d+$/, '');

/** The page that lists the pull requests of `head`, in the repository of the one at `url`. */
const pullsPage = (url: string, head: string) => `${repositoryOf(url)}/pulls?q=${encodeURIComponent(`is:pr head:${head}`)}`;

/** What ending the run leaves, said where that is the way out. */
const ENDED = 'Then end the run: a card or a run that waits on it stays held until `nemia release <run>` lets it go.';

/** `text` as one word of a shell, whatever a session put in it: a person types these words. */
const quoted = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;

/** What a person mends outside Nemia, for each refusal of the landing's programs: its facts in, its `Mend` out. */
export const MENDS = {
  /** No `gh` on the machine. */
  noGh: () => ({
    name: 'Install the GitHub CLI',
    hint: 'Install `gh` on the machine Nemia runs on, then sign in with `gh auth login`.',
    once: '`gh` is signed in',
    link: 'https://cli.github.com',
  }),
  /** `gh` signed out. */
  signedOut: () => ({
    name: 'Sign in to GitHub',
    hint: 'Run `gh auth login` on the machine Nemia runs on, as the user it runs as.',
    once: '`gh` is signed in',
    link: 'https://cli.github.com/manual/gh_auth_login',
  }),
  /** The repository in `folder` has no `origin`. */
  noOrigin: (folder: string) => ({
    name: 'Add the remote',
    hint: `In ${folder}, run \`git remote add origin <address>\`.`,
    once: 'it has an `origin`',
  }),
  /** A rule of `pullRequestLabels` that is none. */
  labelRule: () => ({
    name: 'Fix the label rules',
    hint:
      "Write each rule of the factory's setting `pullRequestLabels` as `<key>=<value>:<label>`, its `<key>=<value>` a label `nemia label` takes: " +
      '`work=fix:bug` labels `bug` the pull request of a run labelled work=fix.',
    once: 'the rules are fixed',
  }),
  /** The repository, at `page` where its address is known, lacks `labels`. */
  missingLabels: (labels: readonly string[], page?: string) => ({
    name: labels.length === 1 ? 'Create the label on GitHub' : 'Create the labels on GitHub',
    hint: `Create ${labels.map((label) => `\`${label}\``).join(', ')} in the repository, or take it out of the factory's setting \`pullRequestLabels\`.`,
    once: 'the repository has it',
    ...(page ? { link: `${page}/labels` } : {}),
  }),
  /** Several pull requests of the run, one merged at most, whose head is `head` or under it, `one` among them. */
  several: (one: Pull, head: string) => ({
    name: 'Leave the run one pull request',
    hint: 'Close each open pull request of the run but the one to land. Where one is merged already, close every open one.',
    once: 'one is left',
    link: pullsPage(one.url, head),
  }),
  /** Several pull requests of the run merged, whose head is under `head`, `one` among them: a landing reads one merge, so none passes. */
  severalMerged: (one: Pull, head: string, onto: string) => ({
    name: 'See that the work is on the base',
    hint: `A landing reads one merge, so this run cannot land. See that \`${onto}\` holds all its work, and merge by hand what it lacks. ${ENDED}`,
    once: undefined,
    link: pullsPage(one.url, head),
  }),
  /** A draft. */
  draft: (pr: Pull) => ({
    name: 'Mark the pull request ready',
    hint: `Mark #${pr.number} ready for review.`,
    once: 'it is ready',
    link: pr.url,
  }),
  /** A pull request based on a branch that is not `onto`. */
  otherBase: (pr: Pull, onto: string) => ({
    name: 'Change the base of the pull request',
    hint: `Edit #${pr.number} and choose \`${onto}\` as its base.`,
    once: 'its base is changed',
    link: pr.url,
  }),
  /** A head whose branch `branch` this checkout lacks. */
  noBranch: (pr: Pull, branch: string) => ({
    name: 'Fetch the branch',
    hint: `In the repository's checkout, run \`git fetch origin ${branch}:${branch}\`.`,
    once: 'the branch is here',
    link: pr.url,
  }),
  /** A head and a branch here that hold different commits. */
  apart: (pr: Pull, branch: string) => ({
    name: 'Bring the branch and its remote together',
    hint: `Merge \`origin/${branch}\` into \`${branch}\` in the run's worktree.`,
    once: 'the branch holds both',
    link: pr.url,
  }),
  /** A merged pull request with no merge commit named. */
  noMergeCommit: (pr: Pull) => ({
    name: 'Read the merge on GitHub',
    hint: `Open #${pr.number} and see how it was merged: a landing reads its merge commit.`,
    once: 'GitHub names the commit',
    link: pr.url,
  }),
  /** A pull request squashed or rebased onto `onto`. */
  squashed: (pr: Pull, onto: string) => ({
    name: 'See that the work is on the base',
    hint:
      `A landing reads a merge commit, and #${pr.number} left none, so this run cannot land. See that \`${onto}\` holds all its work. ${ENDED} ` +
      'Turn off squash and rebase merging, so the next run lands whole.',
    once: undefined,
    link: pr.url,
  }),
  /** No open pull request of the run. */
  noPull: () => ({
    name: 'Reopen the pull request',
    hint: "Reopen the run's pull request on GitHub.",
    once: 'it is open',
  }),
  /** Commits `left`, said by branch, that the merge of `pr` left out. */
  leftOutMerged: (pr: Pull, left: string) => ({
    name: 'Settle the commits left out',
    hint: `Land ${left} by hand where the work is wanted. Then remove those branches here.`,
    once: 'the branches are settled',
    link: pr.url,
  }),
  /** Commits `left`, said by branch, that merging `pr` would leave out. */
  leftOut: (pr: Pull, left: string, head: string) => ({
    name: 'Merge the commits left out',
    hint: `Merge ${left} into \`${head}\`, and push it.`,
    once: 'the branch holds them',
    link: pr.url,
  }),
  /** A pull request GitHub took out of the merge queue. */
  ejected: (pr: Pull, head: string) => ({
    name: 'Fix what the merge queue refused',
    hint: `Read why on #${pr.number}: a check of its merge group, or a conflict with the pull requests ahead. Fix it on \`${head}\`.`,
    once: 'it is fixed',
    link: pr.url,
  }),
  /** A merge queue of `onto` that squashes or rebases. */
  queueMethod: (pr: Pull, onto: string) => ({
    name: 'Set the merge queue to merge commits',
    hint: `In the rules of \`${onto}\`, set the merge method of its merge queue to Merge.`,
    once: 'the queue merges',
    link: `${repositoryOf(pr.url)}/settings/rules`,
  }),
  /** A merge, or a place in the queue, GitHub declined. */
  declined: (pr: Pull) => ({
    name: 'Settle what GitHub asks',
    hint: `Open #${pr.number} and settle what stops its merge: a rule of the branch, a review, or a right the sign-in of \`gh\` lacks.`,
    once: 'it can be merged',
    link: pr.url,
  }),
  /** CI cancelled, or red with a re-run nobody could ask, at `page`. */
  rerun: (page: string) => ({
    name: 'Re-run the jobs on GitHub',
    hint: 'Re-run the jobs that did not pass.',
    once: 'they have run',
    link: page,
  }),
  /** The base `onto` red, its checks at `page`. */
  baseRed: (onto: string, page: string) => ({
    name: 'Land a fix',
    hint: `Read which checks of \`${onto}\` failed. Land a fix, or re-run the jobs where CI failed on its own account.`,
    once: 'the base is green',
    link: page,
  }),
  /** A push to `branch` its remote declined. */
  pushDeclined: (branch: string) => ({
    name: 'Settle what the remote asks',
    hint: `Read why the remote declined \`${branch}\`. Where it holds commits the branch here lacks, merge \`origin/${branch}\` into it.`,
    once: 'it can be pushed',
  }),
  /** The link `file` in place of a worktree's `HEAD`, without which the worktree is none. */
  linkedHead: (file: string) => ({
    name: 'Put the worktree back on its branch',
    hint: `Read what ${file} leads to, then run \`rm ${quoted(file)} && echo 'ref: refs/heads/<its branch>' > ${quoted(file)}\`, with the name of the worktree's branch.`,
    once: 'it is back',
  }),
  /** The link `file`, in the folders git writes. */
  linked: (file: string) => ({
    name: 'Remove the link',
    hint: `Read what ${file} leads to, then run \`rm ${quoted(file)}\`. Where it stood for a branch, put the branch back at its last commit, which its file under \`logs\` names.`,
    once: 'it is removed',
  }),
  /** What `mend` mends, then the end of the merge it left in progress in the worktree `at`. */
  leftMerging: (mend: Mend, at: string) => ({ ...mend, hint: `${mend.hint} Then run \`git -C ${quoted(at)} merge --abort\`.` }),
  /** The folder `dir` of git's, which could not be listed. */
  unlisted: (dir: string) => ({
    name: 'Open the folder',
    hint: `Run \`chmod u+rwx ${quoted(dir)}\`: it is one git writes, and nobody could read what is in it.`,
    once: 'it is open',
  }),
  /** A ref kept in `file` that leads to a branch it should not. */
  stray: (file: string) => ({
    name: 'Remove the ref',
    hint: `Remove ${file}: it is a name git follows to another branch, and the work it hides is on that branch.`,
    once: 'it is removed',
  }),
  /** The branch that lands, kept in `file` of the folder `shared`, is another name of one, or a link: it goes back to its reviewed tip. */
  strayBranch: (file: string, shared: string, branch: string, tip: string) => ({
    name: 'Put the branch back',
    hint: `Run \`rm ${quoted(file)} && git --git-dir=${quoted(shared)} update-ref --no-deref ${quoted(`refs/heads/${branch}`)} ${tip}\`, which puts the branch back at the commit that was reviewed.`,
    once: 'it is back',
  }),
  /** The worktree `at`, whose `HEAD` is `file`, was left off the branch that lands: `linked` where that file is a link. */
  strayHead: (file: string, at: string, branch: string, linked: boolean) => ({
    name: 'Put the worktree back on its branch',
    hint: `Where ${at} is still there, run \`${linked ? `rm ${quoted(file)} && echo ${quoted(`ref: refs/heads/${branch}`)} > ${quoted(file)}` : `git -C ${quoted(at)} switch ${quoted(branch)}`}\`. What the factory installs or refreshes with moved it, and does again until that is corrected.`,
    once: 'it is back',
  }),
  /** Repositories `nested` inside the run's worktree. */
  nested: (nested: string) => ({
    name: 'Move the inner repository away',
    hint: `Move ${nested} out of the run's worktree.`,
    once: 'it is moved',
  }),
  /** A worktree `folder` with changes, or a merge, left in it. */
  unclean: (folder: string) => ({
    name: 'Clean the worktree',
    hint: `In ${folder}, commit the changes or put them aside. End a merge left in progress with \`git merge --abort\`.`,
    once: 'it is clean',
  }),
  /**
   * A command of the factory's, its setting `setting`, that failed on the base merged in, nothing installed if `bare`: where to `see` it
   * fail, the base `onto` merged in the checkout `at`, or undefined where that merge conflicts, which nobody is sent to make by hand.
   */
  commandFailed: (setting: string, see: { at: string; onto: string } | undefined, bare = false) => ({
    name: 'Fix what the command names',
    hint:
      `Fix the factory's setting \`${setting}\`, or what it reads on the branch and the base.` +
      (see ? ` To see it fail, run it in ${see.at} after \`git merge --no-ff --no-commit origin/${see.onto}\`.` : '') +
      (bare ? ' Where it needs a dependency the base added, set `landingInstall`.' : ''),
    once: 'it passes',
  }),
  /** An install or a refresh that left files out of the index. */
  unstaged: () => ({
    name: "Fix the factory's commands",
    hint: '`landingInstall` changes no tracked file, and `landingRefresh` adds each file it derives with `git add`.',
    once: 'they are fixed',
  }),
  /** A refresh that changed files outside the paths it derives. */
  outside: () => ({
    name: "Fix the factory's refresh",
    hint: 'Have `landingRefresh` change only the paths `landingDerives` names, or name those files there.',
    once: 'it is fixed',
  }),
  /** Anything git refused in the checkout `at`, a folder or the words for one. */
  git: (at: string) => ({
    name: 'Mend what git says',
    hint: `Mend what git names in ${at}.`,
    once: 'it is mended',
  }),
} satisfies Record<string, (...facts: never[]) => Mend>;
