/**
 * What `ci` and `base-ci` both read of GitHub: a commit's checks, whether it declares a CI workflow, whose a red is, and the pull requests
 * of a branch. Each read is made in the folder the step works in, where `gh` resolves the repository.
 */
import { Unread } from '../landing/command.ts';
import { declaresCi } from '../../add-ons/github/carried/declares-ci.ts';
import {
  type Check,
  JOBS,
  PASSED,
  type Told,
  failures,
  latest,
  linkOf,
  listing,
  nameOf,
  named,
  pending,
  refusal,
  rerunDue,
  seenOf,
  toldOf,
  verdict,
} from './ci-log.ts';
import type { Reading } from '../../contracts/second-run.contract.ts';
import type { Red } from './ci-write.ts';
import { gh, hinted, jobsOf, parsed, read } from './gh.ts';
import { attemptOfRun, jobIdOf, judgedRed, redJobsOf, runIdOf, toldSaid } from './rerun.ts';

/** A check run or a status context as `gh pr list --json statusCheckRollup` gives one, and as REST's are mapped to (`entriesAt`). */
export type Entry = Check;

/** A pull request as the hooks read it. */
export type Pr = {
  number: number;
  url: string;
  state: string;
  baseRefName: string;
  headRefName: string;
  headRefOid: string;
  mergeable?: string;
  mergeCommit?: { oid?: string } | null;
  statusCheckRollup?: Entry[];
};

/** What GitHub's REST API answers at `repos/{owner}/{repo}/<path>`, parsed; refuses where `gh` fails or the answer is no JSON. */
export const api = async <T>(cwd: string, path: string) =>
  parsed<T>(`gh api ${path}`, await gh(cwd, 'api', `repos/{owner}/{repo}/${path}`));

/** A check run or a status context as REST gives one: lower-case, a field absent or `null` where it has none. */
type Rest = Partial<Record<string, string | null>>;

/**
 * A commit's check runs and status contexts as entries, read over REST: check runs come lower-case, so they are upper-cased here. One
 * page of 100 check runs is read. The combined status's own `state` is never read: a repository whose CI is all check runs answers
 * `pending` with no context in it.
 * @param cwd The folder `gh` resolves the repository from.
 * @param sha The commit.
 */
export async function entriesAt(cwd: string, sha: string) {
  const runs = (await api<{ check_runs?: Rest[] }>(cwd, `commits/${sha}/check-runs?per_page=100`)).check_runs ?? [];
  const statuses = (await api<{ statuses?: Rest[] }>(cwd, `commits/${sha}/status`)).statuses ?? [];
  return [
    ...runs.map((r) => ({
      name: r.name ?? undefined,
      status: r.status?.toUpperCase(),
      conclusion: r.conclusion?.toUpperCase(),
      detailsUrl: r.html_url ?? r.details_url ?? undefined,
      startedAt: r.started_at ?? undefined,
    })),
    ...statuses.map((s) => ({ context: s.context ?? undefined, state: s.state?.toUpperCase(), targetUrl: s.target_url ?? undefined })),
  ] satisfies Entry[];
}

/**
 * Whether the tree of the commit `ref` declares a CI workflow (`declaresCi`), read over REST; a tree with no `.github/workflows` has none.
 * @param cwd The folder `gh` resolves the repository from.
 * @param ref A commit or a branch.
 */
export async function declaresAt(cwd: string, ref: string) {
  const ran = await read(cwd, 'api', `repos/{owner}/{repo}/contents/.github/workflows?ref=${ref}`);
  if (ran.status !== 0) {
    if (/Not Found|HTTP 404/.test(ran.err)) return false;
    throw new Unread(`cannot tell whether ${ref.slice(0, 12)} declares a CI workflow: ${ran.err}`);
  }
  const files = parsed<{ name?: string }[]>(`the workflows of ${ref.slice(0, 12)}`, ran.out);
  return Array.isArray(files) && declaresCi(files.map((f) => ['.github/workflows', f.name ?? ''].join('/')));
}

/**
 * `entry` as the jobs that failed it: itself where it names a job or no Actions run, and where it names only a run — the rollup entry of
 * a run started by `workflow_dispatch` links the run, not a job — that run's jobs that did not pass, each as an entry linking its job.
 */
export async function jobsFailing(cwd: string, entry: Entry) {
  const id = runIdOf(entry);
  if (jobIdOf(entry) || !id) return [entry];
  const runUrl = linkOf(entry).replace(/(\/actions\/runs\/\d+).*$/, '$1');
  const failed = ((await jobsOf(cwd, id)) ?? [])
    .map((job) => ({
      name: job.name ?? '',
      workflowName: entry.workflowName,
      status: job.status?.toUpperCase(),
      conclusion: job.conclusion?.toUpperCase(),
      detailsUrl: job.html_url ?? `${runUrl}/job/${job.id ?? ''}`,
    }))
    .filter((job) => !pending(job) && verdict(job) !== PASSED && !['SKIPPED', 'NEUTRAL'].includes(verdict(job)));
  return failed.length ? failed : [entry];
}

/**
 * What the log of the red job `job` says of why it failed: a line that failed it (`failures`), else the failed command's own count of its
 * faults (`refusal`), whose lines are `quoted`. Read only where GitHub concluded it failed, since whose a job timed out or started up
 * wrong is is said by its conclusion alone; `unread` where it names no job or GitHub gives no log.
 */
async function readingOf(cwd: string, job: Entry) {
  const unread: { reading: Reading; quoted: string[] } = { reading: 'unread', quoted: [] };
  const id = jobIdOf(job);
  if (verdict(job) !== 'FAILURE' || !id) return unread;
  const at = `repos/{owner}/{repo}/actions/jobs/${id}/logs`;
  const flagged = await read(cwd, 'api', at, '--allow-escape-sequences');
  const log = flagged.status === 0 && flagged.out.trim() ? flagged : await read(cwd, 'api', at);
  if (log.status !== 0 || !log.out.trim()) return unread;
  if (failures(log.out).tests) return { ...unread, reading: 'failing' as const };
  const quoted = refusal(log.out);
  return { reading: quoted.length ? ('refused' as const) : ('bare' as const), quoted };
}

/**
 * Whether the red the context `check` judged, its entries `ours` among the commit's latest `entries`, is re-run once or reported now
 * (`rerunDue`), with the lines that say why (`toldSaid`): each red job a re-run would bring back, the context's own last and at most
 * `JOBS` of them, told by its conclusion and its log (`toldOf`), with what its command said it refused.
 */
async function secondOf(cwd: string, ours: readonly Entry[], entries: readonly Entry[], check: string) {
  const red = (await Promise.all(redJobsOf(ours, entries).map(async (entry) => await jobsFailing(cwd, entry)))).flat();
  const jobs = [...red.filter((job) => nameOf(job) !== check), ...red.filter((job) => nameOf(job) === check)].slice(0, JOBS);
  const readings = await Promise.all(jobs.map(async (job) => await readingOf(cwd, job)));
  const told = jobs.map((job, i) => toldOf({ verdict: verdict(job), reading: readings[i]?.reading ?? 'unread' }));
  const all: Told[] = red.length > jobs.length || !jobs.length ? [...told, 'untold'] : told;
  const due = rerunDue(all);
  const quoted = readings.map((read) => read.quoted);
  return { due, line: toldSaid(jobs, all, due, quoted) };
}

/**
 * Whether a run a red entry of `ours` names is on its first attempt, which has yet to be re-run.
 * @param cwd The folder `gh` resolves the repository from.
 * @param ours The context's entries.
 */
export async function firstAttempt(cwd: string, ours: readonly Entry[]) {
  const runs = [...new Set(ours.filter(judgedRed).flatMap((entry) => runIdOf(entry) ?? []))];
  return (await Promise.all(runs.map(async (id) => await attemptOfRun(id, cwd)))).includes(1);
}

/**
 * Whose the red `ours` is, by GitHub's `run_attempt` and the jobs' logs: `change` where a red job's log names a line that failed it or
 * its command's count of its faults, `rerun` where none does and a red run is on its first attempt, `again` otherwise.
 */
export async function redOf(cwd: string, ours: readonly Entry[], entries: readonly Entry[], check: string) {
  const second = await secondOf(cwd, ours, entries, check);
  if (second.due === 'report') return { red: 'change' as Red, line: second.line };
  const again: Red = (await firstAttempt(cwd, ours)) ? 'rerun' : 'again';
  return { red: again, line: second.line };
}

/**
 * `entries` with each red job of the CI context `check` that an earlier attempt of its run made read as not over: after the failed jobs
 * are re-run, GitHub shows the first attempt's red until the next attempt reports, and that red is no verdict of the new one. Each job
 * says its own `run_attempt`, which the run's current attempt is compared with; a job or a run that cannot be read stays as it was.
 * @param cwd The step's workspace, which `gh` reads GitHub from.
 * @param entries The context's entries of the commit.
 * @param check The CI context's name.
 */
export async function afterRerun(cwd: string, entries: readonly Entry[], check: string) {
  const read = entries.map(async (entry) => {
    const runId = runIdOf(entry);
    const jobId = jobIdOf(entry);
    if (!(nameOf(entry) === check && judgedRed(entry) && runId && jobId)) return entry;
    const now = await attemptOfRun(runId, cwd);
    const then = (await hinted<{ run_attempt?: unknown }>(cwd, 'api', `repos/{owner}/{repo}/actions/jobs/${jobId}`))?.run_attempt;
    return typeof now === 'number' && typeof then === 'number' && then < now ? { ...entry, status: 'IN_PROGRESS' } : entry;
  });
  return await Promise.all(read);
}

/**
 * `entries` with each cancelled job of the CI context `check` that GitHub cut off at its time limit read as GitHub's own conclusion for
 * it, `TIMED_OUT`: a red, re-run once as any red. A job cancelled without the mark, or that names no job, stays cancelled.
 */
export async function timedOut(cwd: string, entries: readonly Entry[], check: string) {
  const read = entries.map(async (entry) => {
    const id = jobIdOf(entry);
    if (!(nameOf(entry) === check && !pending(entry) && verdict(entry) === 'CANCELLED' && id)) return entry;
    const notes = await hinted<unknown>(cwd, 'api', `repos/{owner}/{repo}/check-runs/${id}/annotations?per_page=100`);
    const marked =
      Array.isArray(notes) &&
      notes.some(
        (note: { message?: unknown } | null) =>
          typeof note?.message === 'string' && /has exceeded the maximum execution time/.test(note.message),
      );
    return marked ? { ...entry, conclusion: 'TIMED_OUT' } : entry;
  });
  return await Promise.all(read);
}

/**
 * How the context `check` reads among `entries`: a context with a verdict that is a pass, a red, or nothing of its own (every run
 * cancelled, or over with only skipped or neutral entries), still running, or not reported.
 */
export function ciOf(entries: readonly Entry[], check: string) {
  const ours = named(entries, check);
  const seen = seenOf(ours);
  if (seen === 'failed') return ours.some(judgedRed) ? 'failed' : 'superseded';
  if (seen === 'pending' || seen === 'passed') return seen;
  return 'absent';
}

/**
 * The lines that say the base is red too, where `check` is red on `onto` at the commit the head holds (`compare`'s merge base): the base's
 * jobs that did not pass (`why`), and how a session reads the head's against them (`how`). A hint, never a verdict: a read that fails
 * adds nothing.
 */
export async function baseRed(cwd: string, pr: Pr, check: string) {
  const none: { why: string[]; how: string[] } = { why: [], how: [] };
  const sha = (
    await hinted<{ merge_base_commit?: { sha?: string } }>(cwd, 'api', `repos/{owner}/{repo}/compare/${pr.baseRefName}...${pr.headRefOid}`)
  )?.merge_base_commit?.sha;
  if (!sha) return none;
  try {
    const entries = latest(await entriesAt(cwd, sha));
    if (ciOf(entries, check) !== 'failed') return none;
    return {
      why: [
        `  \`${check}\` is red on \`${pr.baseRefName}\` too, at ${sha.slice(0, 12)}, the base this head holds: a job failing there fails here whatever this change does:`,
        ...listing(entries.filter((entry) => !pending(entry) && ![PASSED, 'SKIPPED', 'NEUTRAL'].includes(verdict(entry)))),
      ],
      how: [`  Read the jobs below against these, and merge \`${pr.baseRefName}\` where it moved since:`, '  git merge main-worktree/HEAD'],
    };
  } catch {
    return none;
  }
}

/** The pull requests of `branch`, every state, with what the hooks read of each. */
export const pullsOf = async (cwd: string, branch: string) =>
  parsed<Pr[]>(
    `the pull requests of ${branch}`,
    await gh(
      cwd,
      'pr',
      'list',
      '--head',
      branch,
      '--state',
      'all',
      '--limit',
      '20',
      '--json',
      'number,url,state,baseRefName,headRefName,headRefOid,mergeable,mergeCommit,statusCheckRollup',
    ),
  );

/** What a condition written of the pull request `pr` is about: it, opened at `link`, its own page where none is given. */
export const about = (pr: Pr, link = '') => ({ subject: `#${pr.number}`, link: link || pr.url });

/** The statuses of a check run that has not started, as GitHub names them. */
const NOT_STARTED: readonly string[] = ['QUEUED', 'WAITING', 'REQUESTED', 'PENDING'];

/** Whether `entry` has started; a commit status that is `PENDING` reads as started, since GitHub does not say. */
export const startedOf = (entry: Entry) =>
  entry.status === undefined ? entry.state?.toUpperCase() !== 'EXPECTED' : !NOT_STARTED.includes(entry.status.toUpperCase());
