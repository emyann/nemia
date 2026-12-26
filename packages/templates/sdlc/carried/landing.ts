/**
 * The reads of a landing on GitHub and in git, which `land.ts`, sdlc's landing program, imports: where this run's pull requests stand
 * (`standing`, `pullOf`), the result branches here (`tips`), what a pull request's head leaves out (`leftOut`), the merge that brought
 * the result into the base (`mergeOf`), whether the pull request is the
 * run's own (`ownWhy`) or a push GitHub has yet to show (`pushedPast`), and how its CI context reads at its head (`ciAt`). A library with
 * no command of its own: it merges nothing and writes nothing, and a read that fails refuses (`Refusal`), which the program says on
 * stderr before its pass goes on. It imports `ci-log.ts`, beside it, for how a check of a commit reads and `exec.ts` for how a command is
 * run: the run freezes the carried folder whole (`$WF_CARRIED_FILES`), so a script may import a sibling it holds. Every read is made in
 * the folder the process is in, which the program sets to the run's worktree, where `gh` resolves the repository.
 */
import { PASSED, declaresCi, latest, pending, verdict } from './ci-log.ts';
import type { HeadCi, Queue } from './land-write.ts';
import { Refusal, Unread, git, noGh, run } from './exec.ts';
import { type Why, MENDS } from './remedies.ts';

/** The one `mergeable` GitHub gives a pull request that can be merged now; `CONFLICTING` and `UNKNOWN` are not. */
export const MERGEABLE = 'MERGEABLE';

/** An entry of a commit's checks: a check run, or a status context, as `gh pr view --json statusCheckRollup` gives one. */
type Entry = Partial<Record<'name' | 'context' | 'status' | 'state' | 'conclusion' | 'detailsUrl' | 'targetUrl' | 'startedAt', string>>;

/** A pull request as the landing reads one. */
export type Pr = {
  number: number;
  url: string;
  state?: string;
  isDraft: boolean;
  baseRefName: string;
  headRefName: string;
  headRefOid: string;
  mergeable?: string;
  mergeCommit?: { oid?: string } | null;
};

/** A result branch of the run in this checkout, with its tip. */
export type Branch = { branch: string; tip: string };

/** What `gh` printed for `args`, trimmed; refuses, naming what it was asked, when `gh` fails or is not there. */
export function gh(...args: string[]) {
  const ran = run('gh', args);
  if (ran.missing) {
    const { why, mend } = noGh('the merge of the pull request');
    throw new Refusal(`${why}. ${mend.hint}`, mend);
  }
  if (ran.status !== 0) throw new Refusal(`\`gh ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/** `text` parsed as JSON; refuses, naming what was read, when it does not parse. */
export function parsed<T>(what: string, text: string) {
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Refusal(`cannot read ${what}: ${(err as Error).message}`);
  }
}

/** The remote `origin`; refuses, naming the fix, where there is none. */
export function origin() {
  if (run('git', ['remote', 'get-url', 'origin']).status !== 0)
    throw new Refusal(
      'this repository has no `origin` remote, and the pull request is merged on it: see `git remote -v`, and add it with ' +
        '`git remote add origin <address>`',
    );
}

/**
 * The branches of `named` that `head` leaves out, each with its commits whose patch `head` has no equivalent of. A branch is judged by
 * patch, not ancestry (`git cherry <head> <tip>`, whose `+` lines are those commits): a part taken into the run's branch as a commit
 * of its own is never an ancestor of the head, yet nothing of it is left out.
 * @param named The run's result branches, each with its tip.
 * @param head The commit the branches are judged against: a pull request's head, a merge commit, or the base's tip.
 */
export function leftOut(named: readonly Branch[], head: string) {
  return named
    .map(({ branch, tip }) => ({
      branch,
      commits: git(`what of \`${branch}\` ${head.slice(0, 12)} has no patch of`, 'cherry', head, tip)
        .split('\n')
        .filter((line) => line.startsWith('+ '))
        .map((line) => line.slice(2, 14)),
    }))
    .filter((it) => it.commits.length > 0);
}

/**
 * The latest merge commit on the first-parent line of `onto` that merged a tip of `named` into it, whatever landed after it; undefined
 * where none did, as where the base was fast-forwarded to the result or its commits were picked by hand.
 * @param named The run's result branches, each with its tip.
 * @param onto The base branch here.
 */
export function mergeOf(named: readonly Branch[], onto: string) {
  const tipsNamed = named.map((it) => it.tip);
  const merges = git(`the merges of \`${onto}\``, 'log', '--first-parent', '--merges', '--format=%H %P', onto, '--not', ...tipsNamed);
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
export function tips(id: string) {
  const listed = git(`the result branches of ${id}`, 'for-each-ref', '--format=%(refname:short) %(objectname)', `refs/heads/wf/${id}/`);
  return listed
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [branch, tip] = line.split(' ');
      return { branch, tip } satisfies Branch;
    });
}

/** The fields of a pull request this script reads, as `gh pr list --json` takes them. */
const FIELDS = 'number,url,state,isDraft,baseRefName,headRefName,headRefOid,mergeable,mergeCommit';

/**
 * Where this run's pull requests stand, in one read: every one whose head is a branch of `wf/<id>/`, those of them GitHub has merged,
 * and those still open. Read afresh each pass, so a pull request merged by the program before a restart, or by a person, reads as merged.
 */
export function standing(id: string) {
  const text = gh('pr', 'list', '--state', 'all', '--limit', '100', '--json', FIELDS);
  const all = parsed<Pr[]>('the pull requests', text).filter((pr) => pr.headRefName?.startsWith(`wf/${id}/`));
  const inState = (state: string) => all.filter((pr) => (pr.state ?? '').toUpperCase() === state);
  return { all, merged: inState('MERGED'), open: inState('OPEN') };
}

/**
 * How the run's pull requests stand as `Pull` says, with the one open pull request and the merge commit where there is one; where they
 * stand as none the program lands, the state that says which, why and what mends it, and the merged pull request it is `about` where
 * there is one alone.
 * @param id The run.
 * @param onto The base branch.
 */
export function pullOf(id: string, onto: string) {
  const { merged, open } = standing(id);
  if (merged.length > 1 || open.length > 1 || (merged.length === 1 && open.length === 1))
    return {
      pull: 'other' as const,
      reason: 'SeveralPullRequests' as const,
      why: `the run has ${merged.length} merged and ${open.length} open pull requests, and a run lands one`,
      mend: merged.length > 1 ? MENDS.severalMerged(merged[0], `wf/${id}/`, onto) : MENDS.several(open[0], `wf/${id}/`),
    };
  if (merged.length === 1) {
    const oid = merged[0].mergeCommit?.oid;
    if (!oid)
      return {
        pull: 'other' as const,
        reason: 'Missing' as const,
        about: merged[0],
        why: `#${merged[0].number} is merged but names no merge commit`,
        mend: MENDS.noMergeCommit(merged[0]),
      };
    run('git', ['fetch', 'origin']);
    const parents = run('git', ['rev-list', '--parents', '-n', '1', oid]);
    if (parents.status !== 0)
      throw new Unread(`${short(oid)}, the merge commit of #${merged[0].number}, is not in this repository after a fetch`);
    if (parents.out.trim().split(' ').length - 1 < 2)
      return {
        pull: 'other' as const,
        reason: 'Squashed' as const,
        about: merged[0],
        why: `#${merged[0].number} landed as ${short(oid)}, which is not a merge commit: it was squashed or rebased`,
        mend: MENDS.squashed(merged[0], onto),
      };
    return { pull: 'merged' as const, pr: merged[0], oid };
  }
  if (open.length === 1) {
    const conflicts = (open[0].mergeable ?? '').toUpperCase() === 'CONFLICTING';
    return { pull: conflicts ? ('conflicting' as const) : ('open' as const), pr: open[0] };
  }
  return { pull: 'none' as const };
}

/**
 * What a condition written on GitHub is about: the run's one pull request, opened at its own page, or nothing where it has none or
 * several.
 * @param found How the run's pull requests stand.
 */
export function aboutOf(found: ReturnType<typeof pullOf>) {
  const pr = 'pr' in found ? found.pr : 'about' in found ? found.about : undefined;
  return pr ? { subject: `#${pr.number}`, link: pr.url } : {};
}

/**
 * Why `pr` is not this run's own and what mends it, or undefined where it is: not a draft, on the base, its head the tip of a result
 * branch here — the sha the review read.
 * @param pr The pull request.
 * @param onto The base branch.
 * @param named The run's result branches here.
 */
export function ownWhy(pr: Pr, onto: string, named: readonly Branch[]) {
  const said = (why: string, mend: Why['mend']) => ({ why, mend }) satisfies Why;
  if (pr.isDraft) return said(`#${pr.number} is a draft`, MENDS.draft(pr));
  if (pr.baseRefName !== onto)
    return said(`#${pr.number} is based on \`${pr.baseRefName}\`, not on the base branch \`${onto}\``, MENDS.otherBase(pr, onto));
  const mine = named.find((it) => it.branch === pr.headRefName);
  if (!mine)
    return said(`#${pr.number}'s head is \`${pr.headRefName}\`, which this checkout has no branch of`, MENDS.noBranch(pr, pr.headRefName));
  if (pr.headRefOid !== mine.tip) {
    const stands = ancestry(pr.headRefOid, mine.tip);
    return said(
      `#${pr.number} has ${pr.headRefOid.slice(0, 12)} as its head and \`${mine.branch}\` is at ${mine.tip.slice(0, 12)} here (${stands})`,
      MENDS.apart(pr, mine.branch),
    );
  }
  return undefined;
}

/**
 * Whether the tree of `sha`, a commit of this checkout, or else the tree of `base`, the base it lands on, declares any CI workflow
 * (`declaresCi`): where neither does, no context will come.
 */
const ciAtCommit = (sha: string, base: string) => declaresCi(workflowsAt(sha)) || declaresCi(workflowsAt(base));

/** The paths under `.github/workflows` in the tree of `rev`, a revision of this checkout. */
const workflowsAt = (rev: string) =>
  git(`the files of ${rev.slice(0, 12)}`, 'ls-tree', '-r', '--name-only', rev, '--', '.github/workflows').split('\n');

/**
 * Whether `tip` descends from `head`: false where this checkout lacks `head` (nothing here descends from it) or `head` is no ancestor
 * (git answers 1); refuses, naming the command, where git fails to answer, so a failed read is never taken for a no.
 * @param head The commit the pull request shows.
 * @param tip The tip of the run's branch here.
 */
export function descends(head: string, tip: string) {
  return ancestry(head, tip) === 'descends';
}

/**
 * How `tip` stands to `head`: `absent` where this checkout lacks `head` (`git cat-file -e` exits 1), `diverged` where `head` is no
 * ancestor (`git merge-base --is-ancestor` exits 1), else `descends`; refuses, naming the command, its exit status and what git said,
 * on any other status, so a failed read is never taken for a no.
 * @param head The commit the pull request shows.
 * @param tip The tip of the run's branch here.
 */
function ancestry(head: string, tip: string) {
  const failed = (cmd: string, ran: { status: number | null; err: string }) =>
    new Refusal(
      `cannot tell how ${tip.slice(0, 12)} stands to ${head.slice(0, 12)}, since \`git ${cmd}\` ended with status ${ran.status ?? 'none'}: ${ran.err}`,
    );
  const known = run('git', ['cat-file', '-e', head]);
  if (known.status === 1) return 'absent' as const;
  if (known.status !== 0) throw failed('cat-file -e', known);
  const ran = run('git', ['merge-base', '--is-ancestor', head, tip]);
  if (ran.status === 0) return 'descends' as const;
  if (ran.status === 1) return 'diverged' as const;
  throw failed('merge-base --is-ancestor', ran);
}

/**
 * Whether `pr` would be the run's own but for its head: not a draft, on the base, its head an ancestor of the tip of its result branch
 * here and the tip past it, as after a commit made on the branch since its last push.
 * @param pr The pull request.
 * @param onto The base branch.
 * @param named The run's result branches here.
 */
export function pastHeadOf(pr: Pr, onto: string, named: readonly Branch[]) {
  if (pr.isDraft || pr.baseRefName !== onto) return false;
  const mine = named.find((it) => it.branch === pr.headRefName);
  if (!mine || mine.tip === pr.headRefOid) return false;
  return descends(pr.headRefOid, mine.tip);
}

/**
 * Whether `pr`'s head is not the tip of its result branch here only because GitHub has not shown a push yet: `origin` holds the tip, and
 * the tip descends from the head GitHub still shows, as after the landing's own push.
 * @param pr The pull request.
 * @param named The run's result branches here.
 */
export function pushedPast(pr: Pr, named: readonly Branch[]) {
  const mine = named.find((it) => it.branch === pr.headRefName);
  if (!mine || mine.tip === pr.headRefOid) return false;
  if (!descends(pr.headRefOid, mine.tip)) return false;
  const remote = run('git', ['ls-remote', 'origin', `refs/heads/${mine.branch}`]);
  return remote.status === 0 && remote.out.trim().split(/\s+/)[0] === mine.tip;
}

/**
 * The CI context `check` at `pr`'s head, read as it is now by the latest run of each check: green where every check of it passed or none
 * is declared there, pending where none is reported or over yet, red where one is over and did not pass, cancelled where
 * each such was only cancelled, which CI runs again rather than the change answers; and the words that say what was read.
 * @param pr The pull request.
 * @param check The CI context's name (`ciCheck`).
 */
export function ciAt(pr: Pr, check: string) {
  const at = pr.headRefOid.slice(0, 12);
  const said = (ci: HeadCi, words: string) => ({ ci, words });
  if (!ciAtCommit(pr.headRefOid, pr.baseRefName))
    return said('green', `${at} declares no CI workflow, nor does its base: no context was waited on`);
  const text = gh('pr', 'view', String(pr.number), '--json', 'statusCheckRollup');
  const entries = latest(parsed<{ statusCheckRollup?: Entry[] }>(`the checks of #${pr.number}`, text).statusCheckRollup ?? []);
  const ours = entries.filter((entry) => (entry.name ?? entry.context ?? '') === check);
  if (ours.length === 0) return said('pending', `no \`${check}\` context is reported for #${pr.number} at ${at} yet`);
  const unpassed = ours.filter((entry) => pending(entry) || verdict(entry) !== PASSED);
  const red = unpassed.filter((entry) => !pending(entry));
  if (red.length)
    return said(
      red.every((entry) => verdict(entry) === 'CANCELLED') ? 'cancelled' : 'red',
      `\`${check}\` for #${pr.number} is ${red.map((entry) => verdict(entry).toLowerCase() || 'without a verdict').join(', ')} at ${at}`,
    );
  if (unpassed.length)
    return said(
      'pending',
      `\`${check}\` for #${pr.number} is still ${unpassed.map((entry) => (entry.status ?? entry.state ?? '').toLowerCase()).join(', ')} at ${at}`,
    );
  return said('green', `\`${check}\` passed at ${at}`);
}

/**
 * The pull request and its place in the base's merge queue, as `mergeQueue`, `mergeQueueEntry` and the merge-queue events
 * of its timeline give them.
 */
export type Queued = {
  /** The pull request's GraphQL id, which `enqueuePullRequest` takes as `pullRequestId`. */
  id: string;
  queue: Queue;
  entry: {
    position: number;
    state: 'QUEUED' | 'AWAITING_CHECKS' | 'MERGEABLE' | 'LOCKED' | 'UNMERGEABLE';
    estimatedTimeToMerge: number | null;
  } | null;
  /** The pull request's latest merge-queue event is its removal, with the reason GitHub gave (a free string), or none. */
  removed: { reason: string | null } | null;
};

/**
 * The query of `queueOf`: GitHub's GraphQL `mergeQueue` (null where the base has no queue) with its
 * `mergeMethod`,
 * `mergeQueueEntry` (`position`, `state`, `estimatedTimeToMerge`) and the last of `ADDED_TO_MERGE_QUEUE_EVENT` and
 * `REMOVED_FROM_MERGE_QUEUE_EVENT` of its `timelineItems`, whose removal has a `reason`.
 */
const QUEUE_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      id
      mergeQueue { configuration { mergeMethod } }
      mergeQueueEntry { position state estimatedTimeToMerge }
      timelineItems(last: 1, itemTypes: [ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT]) {
        nodes { __typename ... on RemovedFromMergeQueueEvent { reason } }
      }
    }
  }
}`;

/**
 * Whether the base of pull request `number` has a merge queue and how it merges, where the pull request stands in it, and whether
 * GitHub last removed it from it: one read of GitHub's GraphQL, in the repository of the folder the process is in. Refuses where the
 * read fails or answers no pull request.
 * @param number The pull request's number.
 */
export function queueOf(number: number) {
  const text = gh('api', 'graphql', '-F', 'owner={owner}', '-F', 'name={repo}', '-F', `number=${number}`, '-f', `query=${QUEUE_QUERY}`);
  const asked = parsed<{
    data?: {
      repository?: {
        pullRequest?: {
          id: string;
          mergeQueue: { configuration?: { mergeMethod?: string } } | null;
          mergeQueueEntry: Queued['entry'];
          timelineItems?: { nodes?: ({ __typename?: string; reason?: string | null } | null)[] };
        } | null;
      } | null;
    };
  }>(`the merge queue of #${number}`, text).data?.repository?.pullRequest;
  if (!asked) throw new Refusal(`GitHub's GraphQL answered no pull request #${number}: ${text.slice(0, 200)}`);
  const last = asked.timelineItems?.nodes?.[0];
  const queue: Queue = asked.mergeQueue === null ? 'none' : asked.mergeQueue.configuration?.mergeMethod === 'MERGE' ? 'merge' : 'other';
  return {
    id: asked.id,
    queue,
    entry: asked.mergeQueueEntry ?? null,
    removed: last?.__typename === 'RemovedFromMergeQueueEvent' ? { reason: last.reason ?? null } : null,
  } satisfies Queued;
}

/**
 * Whether `head` changes a path the factory derives since it forked from the base as the remote has it now, after a fetch: where two
 * such runs would meet in the derived files of one merge group. False where `derives` names no path.
 * @param onto The base branch.
 * @param head The commit of the run's branch.
 * @param derives The paths the factory derives (`--derives`), separated by whitespace, each a glob.
 * @param side Whose change is asked: the branch's own, or the base's since the two forked.
 */
export function derivesOf(onto: string, head: string, derives: string, side: 'branch' | 'base' = 'branch') {
  const paths = derives.split(/\s+/).filter(Boolean);
  if (paths.length === 0) return false;
  const fetched = run('git', ['fetch', 'origin']);
  if (fetched.status !== 0)
    throw new Refusal(`\`git fetch origin\` failed, so the base this landing forks from is unknown: ${fetched.err}`);
  const fork = git(`where ${head.slice(0, 12)} forked from ${onto}`, 'merge-base', `origin/${onto}`, head);
  const changed = git(
    `what ${side === 'branch' ? head.slice(0, 12) : onto} changed since ${fork.slice(0, 12)}`,
    'diff',
    '--name-only',
    fork,
    side === 'branch' ? head : `origin/${onto}`,
    '--',
    ...paths.map((it) => `:(glob)${it}`),
  );
  return changed !== '';
}

/**
 * The code of a place in the merge queue, from the state GitHub gives the entry; `Queued` where GitHub shows no entry yet.
 * @param entry The pull request's entry, as GitHub gives it.
 */
export const placeOf = (entry: Queued['entry']) => {
  if (!entry) return 'Queued' as const;
  if (entry.state === 'AWAITING_CHECKS') return 'Testing' as const;
  if (entry.state === 'UNMERGEABLE') return 'Unmergeable' as const;
  if (entry.state === 'QUEUED') return 'Queued' as const;
  return 'Merging' as const;
};

/**
 * Where a pull request stands in the merge queue, in words: its place, and the time GitHub estimates where it gives one.
 * @param pr The pull request.
 * @param onto The base branch.
 * @param entry Its entry, as GitHub gives it.
 */
export function standsIn(pr: Pr, onto: string, entry: Queued['entry']) {
  if (!entry) return `#${pr.number} is queued to merge into \`${onto}\`: GitHub shows no entry yet`;
  const eta = entry.estimatedTimeToMerge ? `, about ${Math.max(1, Math.round(entry.estimatedTimeToMerge / 60))} min to merge` : '';
  const doing = {
    QUEUED: 'waits behind the pull requests ahead of it',
    AWAITING_CHECKS: 'is in a merge group whose checks are running',
    MERGEABLE: 'passed the merge group and is merging',
    LOCKED: 'is locked while the merge completes',
    UNMERGEABLE: 'cannot be merged now, and GitHub may remove it',
  }[entry.state];
  return `#${pr.number} is at position ${entry.position} of the merge queue of \`${onto}\` and ${doing}${eta}: ${pr.url}`;
}
