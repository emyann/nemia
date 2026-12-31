/**
 * The condition `ci`: the CI context the factory names, at the head of the run's one pull request, for the round of implement and for the
 * land step. A red no log says is the change's is re-run once, a run GitHub queued and never started is dispatched once, and a pull
 * request that conflicts with its base is brought up to it where the factory names a refresh. A red that stands goes to the step's own
 * session, or from the land step back to the implementer, with the head, the failing jobs and their address.
 *
 * On a land step a `ci` already decided is looked at again while the step stands (`revisit`): a red for a head the branch has left, and
 * a pass the landing then found red, are judged again (`rejudged`).
 */
import { FailedOnConflict, Unmerged, lacksBase, refresh } from '../landing/refresh.ts';
import { LinkLeft, Refusal, Unread, run, seconds } from '../landing/command.ts';
import { here, inFolder } from '../landing/here.ts';
import { type Handed, type Judging, answered, orNotRun } from '../landing/hook.ts';
import { pushTo, short } from '../landing/landing.ts';
import { MENDS, type Remedies, askAgain, mended, sendBack } from '../landing/remedies.ts';
import { forwarded, retriedBack, sentBack } from '../landing/send-back.ts';
import { SENT_BACK, type ServedCheck, type ServedRun, type ServedStep, branchOf, decidedIn, folderOf, waitOn } from '../landing/served.ts';
import { PASSED, latest, linkOf, listing, nameOf, named, pending, verdict } from './ci-log.ts';
import { type Act, type Ci, type HeadRead, type Red, headWrite, rejudgeWrite, waitState } from './ci-write.ts';
import {
  type Entry,
  type Pr,
  about,
  afterRerun,
  baseRed,
  ciOf,
  declaresAt,
  jobsFailing,
  pullsOf,
  redOf,
  startedOf,
  timedOut,
} from './ci-read.ts';
import { dispatchStuck, runsAt, stuckIn } from './dispatch.ts';
import type { Given } from './given.ts';
import { rerunOnce } from './rerun.ts';
import type { Written } from './states.ts';

/** The code `landed.ts` writes `landed` Unknown with where ci is red at the head that would land. */
const CI_RED = 'CiRed';

/** The most failing jobs a red's first sentence names; the lines under it list the rest. */
const NAMED_JOBS = 5;

/**
 * Whether `step` is a wait node, the land step: no session works it, so it has no branch of its own, and the api serves it the
 * repository's checkout as its workspace, or none.
 */
const waitNode = (step: ServedStep) => step.workspace === null || step.branch === null;

/** How many seconds a run GitHub queued at a head waits, never started, before it is dispatched; `WF_CI_STUCK_SECONDS` sets it. */
const STUCK_SECONDS = 900;

/** What is known of a step asked about: its run and that run's result branch, the folder `gh` works in, and the repository's checkout. */
type Asked = {
  id: string;
  step: ServedStep;
  cwd: string;
  branch: string;
  repo: string | null;
  /** What is served of `ci`, and the name of the check that waits on it. */
  was: Judging['was'];
  check: string;
};

/**
 * The commit the run's result branch is at, as git reads it in the repository of `a.cwd`, for every step, the land step included: the
 * landing's push moves the branch before GitHub shows the pull request at it. Undefined where the repository has no such branch.
 */
async function tipOf(a: Asked) {
  const ran = await run('git', ['rev-parse', '--verify', '-q', `refs/heads/${a.branch}`], a.cwd);
  return ran.status === 0 ? ran.out.trim() : undefined;
}

/** The pull request of `prs` the run stands on: the one merged, or the one open where none is merged; undefined where that is not one. */
const standingOn = (prs: readonly Pr[]) => {
  const merged = prs.filter((pr) => pr.state === 'MERGED');
  const open = prs.filter((pr) => pr.state === 'OPEN');
  return merged.length === 1 ? merged[0] : merged.length === 0 && open.length === 1 ? open[0] : undefined;
};

/** What the pull request `pr` is as `headWrite` reads it: `none` where the run stands on none. */
const pullOf = (pr: Pr | undefined) => {
  if (pr === undefined) return 'none' as const;
  if (pr.state === 'MERGED') return 'merged' as const;
  return (pr.mergeable ?? '').toUpperCase() === 'CONFLICTING' ? ('conflicting' as const) : ('open' as const);
};

/** The state and the words for a run that stands on no pull request of its branch: more than one merged or open, or none. */
const absentSaid = (branch: string, prs: readonly Pr[]) => {
  const merged = prs.filter((pr) => pr.state === 'MERGED').length;
  const open = prs.filter((pr) => pr.state === 'OPEN').length;
  if (merged > 1)
    return { reason: 'Several' as const, message: `${merged} pull requests of \`${branch}\` are merged: a person says which landed` };
  if (open > 1)
    return { reason: 'Several' as const, message: `${open} pull requests of \`${branch}\` are open, and CI judges one: close the others` };
  return {
    reason: 'Missing' as const,
    message: `no pull request of \`${branch}\` is open: the condition \`pushed\` opens it, so it was closed since, or a person opens it again`,
  };
};

/** The merge the step's session is asked to make, in the words of a False for its retry. */
const RETRY =
  "  Merge the base into the run's branch, resolve the conflicts, commit, and open the round again:\n  git merge main-worktree/HEAD";

/**
 * The words for a pull request GitHub says conflicts with its base, where no \`pull_request\` workflow runs: the head it conflicts at
 * first, which `headNamed` reads back.
 */
const conflictSaid = (pr: Pr, check: string) =>
  `GitHub says #${pr.number} at ${short(pr.headRefOid)} conflicts with its base \`${pr.baseRefName}\`, and it runs no \`pull_request\` workflow on a conflicting ` +
  `head, so no \`${check}\` would come.`;

/**
 * The fixes of a refresh of `a` refused by `err` for a person: what mends it in `cwd`, and first, where a command failed on a conflict, the
 * merge asked of the work's own session.
 */
function refusedFixes(a: Asked, err: Refusal, cwd: string) {
  const at = { id: a.id, step: a.step.name };
  const fixes = mended(at, err.mend ?? MENDS.git(cwd));
  if (!(err instanceof FailedOnConflict)) return fixes;
  const [back] = waitNode(a.step) ? sendBack(at, true) : askAgain(at);
  return [back, ...fixes] satisfies Remedies;
}

/**
 * A conflicting pull request of the step's own refreshed, in the step's workspace: `Unknown` naming the head pushed, for CI to judge;
 * `Unknown` where GitHub's word is stale (the head holds the base) or the merge changed nothing; `False` with the refusal's words where
 * the refresh refuses, but a path left unmerged: on the land step sent back to the implementer (`sentBack`), as `send-back.ts` sends it,
 * and on a step with a session of its own written `False` for its retry, asked to merge the base, or for a person once the run was asked
 * two merges (`retriedBack`, the check `served` read for the merges asked before). A command that was not run to its end is said as
 * `Unknown`, `NotRun`, with why, and a fetch that fails is an unread, said on stderr: the branch is as it was, and the next ask reads
 * again.
 */
async function refreshed(a: Asked, pr: Pr, given: Given) {
  const cwd = a.step.workspace ?? a.cwd;
  return await inFolder(cwd, async () => {
    let lacks: boolean;
    try {
      lacks = await lacksBase(pr.baseRefName, pr.headRefOid);
    } catch (err) {
      if (err instanceof Refusal && !(err instanceof LinkLeft)) throw new Unread(err.message);
      throw err;
    }
    if (!lacks)
      return {
        status: 'Unknown' as const,
        reason: 'Refreshed' as const,
        message: `GitHub says #${pr.number} conflicts with \`${pr.baseRefName}\`, but ${short(pr.headRefOid)} holds it: waiting for GitHub to compute the merge again`,
      };
    try {
      const head = await refresh({
        run: a.id,
        pr: pr.number,
        branch: pr.headRefName,
        tip: pr.headRefOid,
        onto: pr.baseRefName,
        command: given.refresh,
        derives: given.derives,
        install: given.install,
        installMemory: given.installMemory,
      });
      return {
        status: 'Unknown' as const,
        reason: 'Refreshed' as const,
        message: `#${pr.number} conflicted with \`${pr.baseRefName}\` only in files the factory derives: the base is merged into \`${pr.headRefName}\` and refreshed (\`${given.refresh}\`), ${short(head)} is pushed, and CI judges it`,
      };
    } catch (err) {
      if (!(err instanceof Refusal) || err instanceof Unread) throw err;
      const message = `#${pr.number} at ${short(pr.headRefOid)} did not take its base in: ${err.message}`;
      if (err instanceof Unmerged && waitNode(a.step)) {
        await forwarded(a.repo, pr.baseRefName);
        return await sentBack(a.id, a.step.name, { cause: 'conflict', conflicts: err.files }, { message, reason: 'RefreshRefused' });
      }
      if (err instanceof Unmerged) return await retriedBack(a.id, a.step.name, a.check, { message, reason: 'RefreshRefused' }, RETRY);
      const remedies = refusedFixes(a, err, cwd);
      return { status: 'False' as const, reason: 'RefreshRefused' as const, message, unblock: 'person' as const, remedies };
    }
  });
}

/** What GitHub says of the context `check` at the head of `pr`: the verdict, the red's kind and a stuck queue. */
async function readCi(a: Asked, pr: Pr, check: string) {
  const entries = await afterRerun(a.cwd, await timedOut(a.cwd, latest(pr.statusCheckRollup ?? []), check), check);
  const ourEntries = named(entries, check);
  const found = ciOf(entries, check);
  const ci: Ci =
    found === 'absent' && !(await declaresAt(a.cwd, pr.headRefOid)) && !(await declaresAt(a.cwd, pr.baseRefName)) ? 'undeclared' : found;
  const none: { red: Red; line: string } = { red: 'again', line: '' };
  const red = ci === 'failed' ? await redOf(a.cwd, ourEntries, entries, check) : none;
  const stuck =
    ci === 'absent' &&
    a.was.reason !== 'Stuck' &&
    stuckIn(await runsAt(a.cwd, pr.headRefOid), seconds('WF_CI_STUCK_SECONDS', STUCK_SECONDS));
  return { ci, entries, ourEntries, red, stuck };
}

/**
 * The write for the condition `ci` of the step: what `headWrite` decides of what GitHub says of the run's pull request at the step's
 * head, done, and the condition's status and words where one is to be written.
 */
async function judgeHead(a: Asked, given: Given) {
  const { check } = given;
  const prs = await pullsOf(a.cwd, a.branch);
  const pr = standingOn(prs);
  const pull = pullOf(pr);
  const tip = await tipOf(a);
  const ours = pr !== undefined && (tip === undefined || tip === pr.headRefOid);
  const refreshes = given.refresh !== '' && a.step.workspace !== null;
  const base: HeadRead = { pull, refreshes, ours, ci: 'absent', red: 'again', stuck: false };
  if (pr === undefined) return headWrite(base) === 'wait' ? { status: 'Unknown' as const, ...absentSaid(a.branch, prs) } : undefined;
  const first = headWrite(base);
  if (pull === 'merged')
    return first === 'pass'
      ? { status: 'True' as const, reason: 'Merged' as const, ...about(pr), message: `#${pr.number} is merged: ${pr.url}` }
      : undefined;
  if (first === 'nothing') return undefined;
  if (first === 'refresh') return { ...(await refreshed(a, pr, given)), ...about(pr) };
  if (first === 'refuse') {
    const refused = { message: conflictSaid(pr, check), reason: 'Conflicting' as const };
    if (!waitNode(a.step))
      return {
        status: 'False' as const,
        ...refused,
        ...about(pr),
        message: `${refused.message}${RETRY.replace(/^ {2}/, ' ')}`,
        unblock: 'retry' as const,
      };
    await forwarded(a.repo, pr.baseRefName);
    return { ...(await sentBack(a.id, a.step.name, { cause: 'conflict', conflicts: [] }, refused)), ...about(pr) };
  }
  const read = await readCi(a, pr, check);
  const act = headWrite({ ...base, ci: read.ci, red: read.red.red, stuck: read.stuck });
  const head = `\`${check}\` at ${short(pr.headRefOid)} of #${pr.number}`;
  return await headSaid(a, act, { pr, head, check, ...read });
}

/** What `judgeHead` read, handed to `headSaid`. */
type HeadReading = {
  pr: Pr;
  ci: Ci;
  ourEntries: Entry[];
  entries: Entry[];
  red: { red: Red; line: string };
  head: string;
  check: string;
};

/** The words of a head that passed, or that no CI will judge. */
const headPassSaid = ({ pr, ci, head }: HeadReading) =>
  ci === 'undeclared'
    ? `neither ${short(pr.headRefOid)} nor \`${pr.baseRefName}\` declares a CI workflow under .github/workflows, so no context will come: the local check judged it`
    : `${head} passed: ${pr.url}`;

/** The words of a head still to be judged: superseded, pending, or with no context yet. */
function headWaitSaid({ pr, ci, ourEntries, head, check }: HeadReading) {
  const states = ourEntries.map((entry) =>
    pending(entry) ? (entry.status ?? entry.state ?? '').toLowerCase() : verdict(entry).toLowerCase(),
  );
  const checks = linkOf(ourEntries[0] ?? {}) || `${pr.url}/checks`;
  if (ci === 'superseded')
    return `${head} has no verdict of its own: ${states.join(', ')}. A person re-runs it at ${checks}, or pushes again`;
  if (ci === 'pending') return `${head} is still ${states.join(', ')}: ${checks}`;
  return `${head}: no context was reported yet, and \`${check}\` is the one context the base branch requires: ${pr.url}/checks`;
}

/**
 * Whether the condition already says this head was red and is re-run, and that re-run has no verdict yet: the words stand until it has, so
 * the red is not lost behind a plain wait. Read from what is written, so a restarted program keeps them too.
 */
const rerunning = ({ was }: Asked, { ci, pr }: HeadReading) =>
  (ci === 'pending' || ci === 'absent') && was.reason === 'Rerunning' && headNamed(was.message ?? '') === short(pr.headRefOid);

/** The page that says how the context stands at the head: its job, else the pull request's checks. */
const pageOf = ({ pr, ourEntries }: HeadReading) => linkOf(ourEntries[0] ?? {}) || `${pr.url}/checks`;

/** The act `headWrite` decided done, and what it writes. */
async function headSaid(a: Asked, act: Act, r: HeadReading) {
  const { pr } = r;
  if (act === 'pass') {
    const reason = r.ci === 'undeclared' ? ('Skipped' as const) : ('Passed' as const);
    return { status: 'True' as const, reason, ...about(pr), message: headPassSaid(r) };
  }
  if (act === 'dispatch') {
    const done = await dispatchStuck(a.cwd, pr.headRefOid, a.branch);
    const message = [`${r.head} was queued by GitHub and never started:`, ...done.lines].join('\n');
    return { status: 'Unknown' as const, reason: done.state, ...about(pr, `${pr.url}/checks`), message };
  }
  if (act === 'rerun') {
    const again = await rerunOnce(r.ourEntries, a.cwd);
    if (!again?.runs.length) {
      const remedies = mended({ id: a.id, step: a.step.name }, MENDS.rerun(pageOf(r)));
      return { ...(await falsely(a, r, again?.lines ?? [])).left, status: 'False' as const, unblock: 'recheck' as const, remedies };
    }
    const done = `${r.head} was red on ${jobsSaid(await failedIn(a, r.entries), r.ourEntries, r.check)}, and its failed jobs are re-run once (run ${again.runs.join(', ')})`;
    const message = [done, r.red.line, ...again.lines].join('\n');
    return { status: 'Unknown' as const, reason: 'Rerunning' as const, ...about(pr, pageOf(r)), message };
  }
  if (act === 'refuse')
    return waitNode(a.step)
      ? await redSentBack(a, r)
      : { ...(await falsely(a, r, [])).asked, status: 'False' as const, unblock: 'retry' as const };
  if (act === 'wait' && rerunning(a, r)) return undefined;
  if (act === 'wait' && !(a.was.reason === 'Stuck' && r.ci === 'absent'))
    return {
      status: 'Unknown' as const,
      reason: waitState(r.ci, r.ourEntries.map(startedOf)),
      ...about(pr, pageOf(r)),
      message: headWaitSaid(r),
    };
  return undefined;
}

/**
 * A red at the head of a run on its land step, which one re-run did not clear: the work sent back to fix it (`sentBack`), with what a
 * False would say of it, or left to a person once the run was sent back too often. The repository's checkout is brought up first, since
 * the merge asked reads its base.
 */
async function redSentBack(a: Asked, r: HeadReading) {
  const { asked, left } = await falsely(a, r, []);
  const { message, reason, subject, link } = left;
  await forwarded(a.repo, r.pr.baseRefName);
  const sent = await sentBack(a.id, a.step.name, { cause: 'red', said: asked.message }, { message, reason });
  return { ...sent, subject, link: sent.reason === SENT_BACK ? r.pr.url : link };
}

/** The jobs of `entries` that did not pass, each entry over and not a pass read into its jobs. */
const failedIn = async (a: Asked, entries: readonly Entry[]) => {
  const red = entries.filter((entry) => !pending(entry) && verdict(entry) !== PASSED);
  return (await Promise.all(red.map(async (entry) => await jobsFailing(a.cwd, entry)))).flat();
};

/** The jobs of a red head by name, for its first sentence: those that did not pass but the context itself, or the context's verdict. */
function jobsSaid(failed: readonly Entry[], ours: readonly Entry[], check: string) {
  const names = [...new Set(failed.map(nameOf))].filter((name) => name !== check);
  if (!names.length) return ours.map(verdict).join(', ').toLowerCase();
  return `${names.slice(0, NAMED_JOBS).join(', ')}${names.length > NAMED_JOBS ? ` and ${names.length - NAMED_JOBS} more` : ''}`;
}

/**
 * A red head written `False`: its first sentence naming the head judged (which `headNamed` reads back) and the failing jobs, where the
 * base is red too, the failing jobs and the Actions address. Said twice: `asked`, to a session, with how it reads and answers them, and
 * `left`, to a person, whose fixes are written beside it.
 */
async function falsely(a: Asked, r: HeadReading, rerun: string[]) {
  const { pr, ourEntries, entries, red, check } = r;
  const failed = await failedIn(a, entries);
  const base = await baseRed(a.cwd, pr, check);
  const said = (session: boolean) => ({
    reason: 'Failed' as const,
    ...about(pr, pageOf(r)),
    message: [
      `${check} failed at ${short(pr.headRefOid)} of #${pr.number}: ${jobsSaid(failed, ourEntries, check)}.`,
      ...(red.line ? [red.line] : []),
      ...(session && red.red === 'change' ? ['  A failing line this change did not touch (a flaky test) is said so in the sign-off.'] : []),
      ...rerun,
      ...base.why,
      ...(session ? base.how : []),
      `  The Actions URL: ${pageOf(r)}`,
      `  The jobs that did not pass${session ? ' (read why through the GitHub server: `actions_list`, `get_job_logs`)' : ''}:`,
      ...listing(failed),
    ].join('\n'),
  });
  return { asked: said(true), left: said(false) };
}

/**
 * The head a False names, off its first line (`at <12 hex>`), as `falsely`, `conflictSaid` and `refreshed` write it:
 * undefined where it names none, as a person's own word.
 * @param message What the condition says.
 */
const headNamed = (message: string) => /\bat `?([0-9a-f]{12})\b/.exec(message.split('\n')[0] ?? '')?.[1];

/** How the tip of the run's branch stands to the head `pr` shows: it, past it, or neither. */
async function tipAgainst(a: Asked, pr: Pr | undefined, tip: string | undefined) {
  if (pr === undefined || tip === undefined) return 'apart' as const;
  if (tip === pr.headRefOid) return 'head' as const;
  return (await run('git', ['merge-base', '--is-ancestor', pr.headRefOid, tip], a.cwd)).status === 0
    ? ('ahead' as const)
    : ('apart' as const);
}

/** Whether the head a red named is the branch's tip now, another, or unsaid: named by neither the words nor git. */
function judgedAgainst(head: string | undefined, tip: string | undefined) {
  if (head === undefined || tip === undefined) return 'unsaid';
  return tip.startsWith(head) ? 'same' : 'other';
}

/**
 * The `ci` of a land step, already decided, judged again where its verdict no longer speaks of the head that lands (`rejudgeWrite`): a red
 * naming a head the run's branch left, or a pass at a head `landed` then found red. Written `Unknown`, on which the tick files the step's
 * next try; a tip GitHub was not given is pushed first, never forced, and judged when it is looked at again. GitHub is read only where
 * one may be.
 */
async function rejudged(a: Asked, landed: ServedCheck | undefined) {
  const { status, message } = a.was;
  const redAtLanding = landed?.condition?.status === 'Unknown' && landed.condition.reason === CI_RED;
  const tip = await tipOf(a);
  const head = headNamed(message ?? '');
  const judgedAt = judgedAgainst(head, tip);
  if ((status !== 'True' && status !== 'False') || (status === 'False' ? judgedAt !== 'other' : !redAtLanding)) return undefined;
  const pr = standingOn(await pullsOf(a.cwd, a.branch));
  const act = rejudgeWrite({ status, judged: judgedAt, pull: pullOf(pr), tip: await tipAgainst(a, pr, tip), redAtLanding });
  if (act === 'nothing') return undefined;
  if (act === 'push') {
    const push = await pushTo(a.cwd, tip ?? '', a.branch);
    if (push.status !== 0) throw new Refusal(`the commits made on ${a.branch} since ${head} could not be pushed: ${push.err}`);
    return undefined;
  }
  const at = pr?.state === 'MERGED' ? `#${pr.number} is merged` : `the branch is at ${short(tip ?? '')}`;
  const said = status === 'False' ? `ci was not green at ${head}, and ${at}` : 'The landing found ci red after it passed';
  return { status: 'Unknown' as const, reason: 'Rejudged' as const, ...(pr ? about(pr) : {}), message: `${said}: it is judged again.` };
}

/** What is asked about, off the run the hook was handed; refuses where the run has no branch to read GitHub about. */
const askedOf = ({ served, step: name, was }: Judging, cwd: string) => {
  const step = served.status.steps.find((one) => one.name === name);
  const branch = branchOf(served);
  if (step === undefined || branch === undefined) throw new Unread('no result branch or workspace to read GitHub from');
  return {
    id: served.metadata.name,
    step,
    cwd,
    branch,
    repo: served.spec.repo,
    was,
    check: waitOn(step, 'ci')?.name ?? 'ci',
  } satisfies Asked;
};

/**
 * The folder a step's reads of GitHub are made in: its own workspace, else the run's.
 * @param name The step.
 */
export const folderOfStep = (name: string) => (served: ServedRun) =>
  served.status.steps.find((one) => one.name === name)?.workspace ?? folderOf(served);

/**
 * Answers `ci`, asked again of one already decided.
 * @param call What the hook was handed.
 * @param given What the factory names.
 */
export const ciFor = (call: Handed, given: Given) =>
  answered('ci', call, folderOfStep(call.step.name), async (judging) => {
    const a = askedOf(judging, here().cwd);
    if (!decidedIn(judging.was)) return (await orNotRun(() => judgeHead(a, given))) satisfies Written<'ci'> | undefined;
    return waitNode(a.step) ? ((await rejudged(a, waitOn(a.step, 'landed'))) satisfies Written<'ci'> | undefined) : undefined;
  });
