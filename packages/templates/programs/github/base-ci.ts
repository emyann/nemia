/**
 * The condition `base-ci`: the CI context the factory names at the run's merge commit on the base branch, so a landing that turns the base
 * red fails its land step after the merge; True at once where the merge has the tree of the head `ci` judged, or the factory waits on none.
 */
import { Refusal, Unread } from '../landing/command.ts';
import { here } from '../landing/here.ts';
import { type Handed, answered } from '../landing/hook.ts';
import { short } from '../landing/landing.ts';
import { MENDS, mended } from '../landing/remedies.ts';
import { branchOf } from '../landing/served.ts';
import { type Landing, commitUrl, latest, linkOf, named, noVerdict, pending, reddened, verdict } from './ci-log.ts';
import { type Entry, type Pr, about, afterRerun, api, ciOf, declaresAt, entriesAt, firstAttempt, pullsOf, startedOf } from './ci-read.ts';
import { type Ci, type MergeRead, type Red, mergeWrite, waitState } from './ci-write.ts';
import { folderOfStep } from './ci.ts';
import type { Given } from './given.ts';
import { rerunOnce } from './rerun.ts';
import type { Written } from './states.ts';

/** What is asked about: the run, its land step, the folder `gh` works in and the run's result branch. */
type Asked = { id: string; step: string; cwd: string; branch: string };

/** The pull request the run landed, with its merge commit; undefined with the words that say why where there is none to speak of. */
async function mergeOf(a: Asked) {
  const prs = (await pullsOf(a.cwd, a.branch)).filter((pr) => pr.state === 'MERGED');
  if (prs.length > 1)
    return {
      said: {
        reason: 'Several' as const,
        message: `${prs.length} pull requests of \`${a.branch}\` are merged: a person says which landed`,
      },
    };
  const pr = prs[0];
  if (!pr) return { said: { reason: 'Unmerged' as const, message: `no pull request of \`${a.branch}\` is merged yet` } };
  const oid = pr.mergeCommit?.oid;
  if (!oid)
    return {
      said: { reason: 'Missing' as const, ...about(pr), message: `#${pr.number} is merged but names no merge commit: read ${pr.url}` },
    };
  const parents = (await api<{ parents?: unknown[] }>(a.cwd, `commits/${oid}`)).parents ?? [];
  if (parents.length < 2)
    return {
      said: {
        reason: 'Squashed' as const,
        ...about(pr),
        message: `#${pr.number} landed as ${short(oid)}, which has ${parents.length} parent and not the two a merge commit has: it was squashed or rebased, and a person says what to do`,
      },
    };
  return { pr, oid };
}

/** The tree of the commit `sha`, over REST. */
const treeOf = async (cwd: string, sha: string) =>
  (await api<{ commit?: { tree?: { sha?: string } } }>(cwd, `commits/${sha}`)).commit?.tree?.sha;

/**
 * The base's tip where it holds `oid`, by GitHub's compare (`ahead` or `identical`), with how `check` reads there; `none` where the tip
 * is `oid` itself, does not hold it, or cannot be read.
 */
async function tipAt(cwd: string, oid: string, onto: string, check: string) {
  try {
    const sha = (await api<{ sha?: string }>(cwd, `commits/${onto}`)).sha;
    if (!sha || sha === oid) return { read: 'none' as const };
    const compared = (await api<{ status?: string }>(cwd, `compare/${oid}...${sha}`)).status;
    if (compared !== 'ahead' && compared !== 'identical') return { read: 'none' as const };
    const entries = latest(await entriesAt(cwd, sha));
    const seen = ciOf(entries, check);
    return { read: seen === 'passed' ? ('passed' as const) : seen === 'failed' ? ('failed' as const) : ('none' as const), sha, entries };
  } catch (err) {
    if (err instanceof Refusal) return { read: 'none' as const };
    throw err;
  }
}

/** The write for the condition `base-ci` of the step: what `mergeWrite` decides of CI at the run's merge commit, done. */
async function judgeMerge(a: Asked, check: string, waits: boolean) {
  const base: MergeRead = {
    waits,
    merged: false,
    sameTree: false,
    ci: 'absent',
    red: 'again',
    tip: 'none',
  };
  if (!waits)
    return {
      status: 'True' as const,
      reason: 'Skipped' as const,
      message: `\`${check}\` at the merge on the base branch was not waited on: the factory's \`landingWaitsOnCi\` is false`,
    };
  const found = await mergeOf(a);
  if (found.said !== undefined) return { status: 'Unknown' as const, ...found.said };
  const { pr, oid } = found;
  const at = `\`${check}\` on \`${pr.baseRefName}\` at ${short(oid)}, the merge of #${pr.number}`;
  const sameTree = (await treeOf(a.cwd, oid)) === (await treeOf(a.cwd, pr.headRefOid));
  if (sameTree) {
    const act = mergeWrite({ ...base, merged: true, sameTree });
    return await mergeSaid(a, act, {
      pr,
      oid,
      at,
      check,
      entries: [],
      ours: [],
      red: 'again',
      ci: 'passed',
      tip: { read: 'none' },
      sameTree,
    });
  }
  const read = await readMerge(a, pr, oid, check);
  const act = mergeWrite({ ...base, merged: true, sameTree, ci: read.ci, red: read.red, tip: read.tip.read });
  return await mergeSaid(a, act, { pr, oid, at, check, sameTree, ...read });
}

/** What GitHub says of the context `check` at the merge commit `oid` of `pr`: the verdict, the red's kind and the base's tip. */
async function readMerge(a: Asked, pr: Pr, oid: string, check: string) {
  const entries = await afterRerun(a.cwd, latest(await entriesAt(a.cwd, oid)), check);
  const ours = named(entries, check);
  const found = ciOf(entries, check);
  const parent = (await api<{ parents?: { sha?: string }[] }>(a.cwd, `commits/${oid}`)).parents?.[0]?.sha ?? `${oid}^1`;
  const ci: Ci = found === 'absent' && !(await declaresAt(a.cwd, oid)) && !(await declaresAt(a.cwd, parent)) ? 'undeclared' : found;
  const tip = ci === 'failed' || ci === 'superseded' ? await tipAt(a.cwd, oid, pr.baseRefName, check) : { read: 'none' as const };
  const red: Red = ci === 'failed' && (await firstAttempt(a.cwd, ours)) ? 'rerun' : 'again';
  return { entries, ours, ci, tip, red };
}

/** What `judgeMerge` read, handed to `mergeSaid`. */
type MergeReading = {
  pr: Pr;
  oid: string;
  at: string;
  check: string;
  entries: Entry[];
  ours: Entry[];
  red: Red;
  ci: Ci;
  tip: Awaited<ReturnType<typeof tipAt>>;
  sameTree: boolean;
};

/** The words of a merge commit that passed, or that no CI judges. */
const mergePassSaid = ({ pr, oid, at, tip, ci, sameTree }: MergeReading) => {
  if (sameTree)
    return `${at} was not waited on again: it has the same tree as ${short(pr.headRefOid)}, the head \`ci\` judged before the merge`;
  if (ci === 'undeclared')
    return `${short(oid)} declares no CI workflow under .github/workflows, nor does its base, so nothing will report a context on the base branch`;
  return ci === 'passed'
    ? `${at} passed`
    : `${at} has no green verdict of its own, and the base's tip ${short(tip.sha ?? '')}, which holds it, passed`;
};

/** The words of a merge commit still to be judged: pending, superseded, or with no context yet. */
function mergeWaitSaid({ pr, oid, at, check, ours, ci }: MergeReading) {
  const states = ours.map((entry) => (pending(entry) ? (entry.status ?? entry.state ?? '').toLowerCase() : verdict(entry).toLowerCase()));
  if (ci === 'pending') return `${at} is still ${states.join(', ')}: ${linkOf(ours[0] ?? {})}`;
  if (ci === 'superseded')
    return `${at} was cancelled, most likely replaced by a newer run of the base's CI; no later commit of the base that holds it has a verdict yet`;
  return `no \`${check}\` was reported on \`${pr.baseRefName}\` at ${short(oid)}, the merge of #${pr.number} yet. Either CI does not run it on pushes to \`${pr.baseRefName}\`, and the factory sets \`landingWaitsOnCi\` false (\`nemia factory upgrade <factory> --set landingWaitsOnCi=false\`), or it has not reported yet`;
}

/** The act `mergeWrite` decided done, and what it writes. */
async function mergeSaid(a: Asked, act: ReturnType<typeof mergeWrite>, r: MergeReading) {
  const { pr, oid, at, check, entries, ours, tip } = r;
  const l: Landing = { number: pr.number, url: pr.url, oid, onto: pr.baseRefName, check };
  const stopped = { id: a.id, step: a.step };
  const job = about(pr, linkOf(ours[0] ?? {}));
  if (act === 'pass') {
    const reason = !r.sameTree && r.ci === 'undeclared' ? ('Skipped' as const) : ('Passed' as const);
    return { status: 'True' as const, reason, ...about(pr), message: mergePassSaid(r) };
  }
  if (act === 'rerun') {
    const again = await rerunOnce(ours, a.cwd);
    if (again?.runs.length)
      return {
        status: 'Unknown' as const,
        reason: 'Rerunning' as const,
        ...job,
        message: `${at} was red, and the failed jobs of run ${again.runs.join(', ')} were re-run once`,
      };
    return {
      status: 'False' as const,
      reason: 'Failed' as const,
      ...job,
      message: reddened(l, oid, entries, undefined, again?.lines ?? [], false).join('\n'),
      unblock: 'recheck' as const,
      remedies: mended(stopped, MENDS.rerun(job.link)),
    };
  }
  if (act === 'refuse') {
    const red = r.ci === 'superseded' ? (tip.sha ?? oid) : oid;
    const refused =
      r.ci === 'superseded' ? reddened(l, red, tip.entries ?? [], noVerdict(ours)) : reddened(l, red, entries, undefined, [], true);
    return {
      status: 'False' as const,
      reason: 'Failed' as const,
      ...job,
      message: refused.join('\n'),
      unblock: r.ci === 'superseded' ? ('recheck' as const) : ('person' as const),
      remedies: mended(stopped, MENDS.baseRed(pr.baseRefName, `${commitUrl(l, red)}/checks`)),
    };
  }
  return { status: 'Unknown' as const, reason: waitState(r.ci, ours.map(startedOf)), ...job, message: mergeWaitSaid(r) };
}

/**
 * Answers `base-ci`.
 * @param call What the hook was handed.
 * @param given What the factory names.
 */
export const baseCiOf = (call: Handed, given: Given) =>
  answered('base-ci', call, folderOfStep(call.step.name), async ({ served, step }) => {
    const branch = branchOf(served);
    if (branch === undefined) throw new Unread('no result branch or workspace to read GitHub from');
    const a: Asked = { id: served.metadata.name, step, cwd: here().cwd, branch };
    return (await judgeMerge(a, given.check, given.waits)) satisfies Written<'base-ci'>;
  });
