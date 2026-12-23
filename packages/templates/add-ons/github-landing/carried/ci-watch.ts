/**
 * `node ci-watch.ts --check <name> --wait-on-ci <true|false> [--labels <rules>] [--once]` — sdlc's watch on CI, the program
 * `programs/ci-watch/program.yaml` the daemon keeps running per factory (`$WF_FACTORY`), run from the factory's carried files with `gh`'s
 * sign-in and the program's own session token. It writes the three conditions the steps of `build` and `quick` wait on, so no check
 * pushes or waits on CI:
 *
 * - `pushed`, the round's commit on the run's own branch at `origin` and its one pull request, opened or brought up to date from the
 *   step's closeout and labelled by the factory's rules (`--labels`, `pullRequestLabels`): `pushed.ts` does it and says what is written.
 * - `ci`, CI at the head of the run's pull request: `<name>` is the CI context branch protection requires of the base branch (`ciCheck`).
 *   The round's `ci` (implement) and the land step's, at the head the landing program will merge, brought up to the base.
 * - `base-ci`, CI at the merge commit the run landed as on the base branch, where `--wait-on-ci` is true (`landingWaitsOnCi`).
 *
 * Each pass, woken by a frame of the factory's runs' watch (`follow.ts`) or every 30 s at the latest (`WF_CI_WATCH_SECONDS`), it lists
 * the factory's runs not finished (`nemia get runs --field-selector status.state!=finished`, the same set the watch follows), and for
 * each step that is checking and waits on one of the conditions it asks `conditionDue` (`ci-write.ts`): the condition is read only once
 * every check before it has passed on this try, so a write never speaks of a head the step's checks have not proved (`pushed` is True
 * once the pull request's head is the step's commit), and never while its session runs. Only then does it read GitHub (`gh`, in the
 * step's workspace) and act on what `pushedWrite`, `headWrite` or `mergeWrite` decide: write `True`; write `False`; write `Unknown` with
 * words, the step waiting; re-run the failed jobs of a red that is not the change's, once; dispatch a workflow run GitHub queued and
 * never started; and where the step's pull request conflicts with its base and the factory names a refresh (`--refresh <cmd> --derives
 * <paths> [--install <cmd>]`, `landingRefresh`, `landingDerives`, `landingInstall`), merge the base into the run's branch in the step's
 * workspace, derive the factory's files again and push (`refresh.ts`, as the landing does), writing `Unknown` while CI judges that head:
 * a conflict only in those files costs the try nothing. One outside them, a path left unmerged, is written `False` for a retry on
 * implement, whose session is asked to merge the base itself (`send-back.ts`, `retriedBack`) while fewer than two merges were asked of
 * it, the landing's send-backs among them, then `False` for a person, saying how many merges were asked. On the land step, a wait node
 * with no branch of its own (the api serves it the repository's checkout as its workspace, or none), a conflict no refresh mends — the
 * pull request conflicting where no refresh is named, or the refresh leaving a path unmerged — is sent back instead, as `land.ts` sends
 * it (`send-back.ts`, `nemia refresh <run> --base`): `Unknown` with the reason `SentBack`, twice at most for a run, conflicts and reds
 * together, counting the landing's own send-backs alone (neither the asks of the implementer's own ci nor a person's are among them),
 * then `False` for a person, saying what was tried. A red on the land step that one re-run did not clear goes back the same way, with
 * `--message`: the head judged, the failing jobs and the Actions address. A red written for a head the run's branch then left is written
 * `Unknown` again, its new tip pushed first, and so is a pass at a head `land.ts` then found red (`landed` Unknown, `CiRed`): the tick
 * files the step's next try, which judges the head as it is (`rejudgeWrite`). `--once` runs one pass and ends.
 *
 * **Level-triggered**: nothing is carried between passes. A condition already True or False for the try is left alone; a write equal to
 * the one served is skipped; the one re-run of a red is read from GitHub's `run_attempt`, a dispatch from the runs at the head, so a
 * watcher started again does what the one before it would have done, never a second re-run. A pull request whose head is not the tip
 * of the run's result branch, as git reads it in the step's workspace, is not the step's: nothing is written for it. A read that fails
 * for one run is said on stderr and the pass goes on to the next, the steps waiting; for `pushed` it is written `Unknown` with its
 * words, and `gh` signed out or missing `False` for a person.
 *
 * It polls GitHub: the server is reachable over Tailscale only, so no webhook reaches it. A woken pass reads GitHub only for a condition
 * nothing is written for yet (`pace.ts`); the 30 s pass reads every due one. A red is told by what GitHub says and what the red
 * jobs' logs say (`failures`, `rerunDue`, `ci-log.ts`): the change's, written `False` with the head, the failing jobs and the Actions
 * address, never the log lines, which the engineer reads through the GitHub server. A repository whose head and base declare no CI
 * workflow is written `True` within one pass, saying the local check judged it.
 *
 * Each `False` says who unblocks it (`nemia condition --unblock`): `retry` where it is the change's own — a red its log calls the
 * change's or a re-run did not clear, a conflict the step's session merges its base over (a path a refresh left unmerged, while fewer
 * than two merges were asked of it) — on a step with a branch of its own; `person` where no try mends it — a conflict
 * or a red on the land step, a wait node, once the run was sent back twice, a path left unmerged once two merges were asked, a
 * merge left unfinished in the worktree, a refresh refused for anything but a path left unmerged, a red merge already on the base;
 * `recheck` where CI is due again — a re-run due that GitHub refused, a merge commit cancelled whose base's tip is red.
 *
 * It imports `ci-log.ts`, `ci-write.ts`, `follow.ts`, `github.ts`, `pace.ts`, `pushed.ts`, `refresh.ts`, `rerun.ts`, `send-back.ts` and
 * `exec.ts`, beside it: the run freezes the carried folder whole.
 */
import { parseArgs } from 'node:util';
import {
  type Check,
  type Landing,
  type Told,
  JOBS,
  PASSED,
  declaresCi,
  failures,
  latest,
  linkOf,
  listing,
  named,
  nameOf,
  noVerdict,
  pending,
  reddened,
  rerunDue,
  seenOf,
  toldOf,
  verdict,
} from './ci-log.ts';
import { SENT_BACK, forwarded, retriedBack, sentBack } from './send-back.ts';
import {
  type Act,
  type Ci,
  type HeadRead,
  type MergeRead,
  type Red,
  conditionDue,
  headWrite,
  mergeWrite,
  rejudgeWrite,
} from './ci-write.ts';
import { Refusal, pushTo, run, seconds } from './exec.ts';
import { followRuns, runsScope, UNFINISHED } from './follow.ts';
import { Unread, gh, parsed } from './github.ts';
import { type PassKind, readsNow } from './pace.ts';
import { judgePushed } from './pushed.ts';
import { Unmerged, lacksBase, refresh } from './refresh.ts';
import { attemptOfRun, jobIdOf, judgedRed, redJobsOf, rerunOnce, runIdOf, toldSaid } from './rerun.ts';

/** A check run or a status context as `gh pr list --json statusCheckRollup` gives one, and as REST's are mapped to (`entriesAt`). */
type Entry = Check;

/** A pull request as the watcher reads it. */
type Pr = {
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

/** A check of a step's current try as the api serves it, with the condition it waits on where it waits on one. */
type ServedStepCheck = {
  name: string;
  verdict: { result: string } | null;
  condition?: { name: string; try: number; status: 'True' | 'False' | 'Unknown' | null; message: string | null; reason?: string | null };
};

/** A step of a served run, as far as the watcher reads one. */
type ServedStep = {
  name: string;
  status: string;
  workspace: string | null;
  branch: string | null;
  current: { try: number } | null;
  check: ServedStepCheck | null;
  checks?: ServedStepCheck[];
};

/** A served run, as far as the watcher reads one. */
type ServedRun = {
  metadata: { name: string; labels?: Record<string, string> };
  spec?: { repo: string | null };
  status: { steps: ServedStep[] };
};

/**
 * What the factory names: the CI context (`ciCheck`, `--check`), whether it waits on CI at the merge (`landingWaitsOnCi`,
 * `--wait-on-ci`), its label rules (`pullRequestLabels`, `--labels`), and for refreshing a round's conflicting pull request
 * `landingRefresh`, `landingDerives` and `landingInstall` (`--refresh`, `--derives` and `--install`): each empty where it names none.
 */
type Given = { check: string; waits: boolean; labels: string; refresh: string; derives: string; install: string };

/** The conditions the watcher writes, in the order a step waits on them. */
const CONDITIONS = ['pushed', 'ci', 'base-ci'] as const;

/** The folder the program started in, which a pass returns to after a refresh moved into a step's workspace. */
const HOME = process.cwd();

/**
 * Who unblocks a False, written with it (`nemia condition --unblock`): `recheck`, CI is due again, so the check is run again; `retry`, the
 * change failed it, so the step is tried again; `person`, no step can mend it.
 */
type Unblock = 'recheck' | 'retry' | 'person';

/** The code `land.ts` writes `landed` Unknown with where ci is red at the head that would land, and a red left to a person here. */
const CI_RED = 'CiRed';

/** The most failing jobs a red's first sentence names; the lines under it list the rest. */
const NAMED_JOBS = 5;

/** A step's words on which its `ci` may be judged again: on its checks still, or refused by one. */
const ON_ITS_CHECKS: readonly string[] = ['checking', 'failed (check)'];

/** What the watcher writes of a condition: its status and the words with it, and with a False who unblocks it. */
type Written =
  | { status: 'True' | 'Unknown'; message: string; reason?: string }
  | { status: 'False'; message: string; unblock: Unblock; reason?: string };

/**
 * Whether `step` is a wait node, the land step: no session works it, so it has no branch of its own, and the api serves it the
 * repository's checkout as its workspace, or none.
 */
const waitNode = (step: ServedStep) => step.workspace === null || step.branch === null;

/** How many seconds a run GitHub queued at a head waits, never started, before it is dispatched; `WF_CI_STUCK_SECONDS` sets it. */
const STUCK_SECONDS = 900;

/** The most seconds between two full passes; `WF_CI_WATCH_SECONDS` sets it. */
const BACKSTOP_SECONDS = 30;

/** What starts a message the watcher writes after a dispatch GitHub refused, so that the same refusal is not asked again each pass. */
const REFUSED_DISPATCH = 'not dispatched';

/** Whatever `gh` printed for `args` in `cwd`, a failure included, for a read whose failure is no refusal. */
const read = (cwd: string, ...args: string[]) => run('gh', args, cwd);

/** `read` parsed as JSON; undefined where it failed or is none. */
function hinted<T>(cwd: string, ...args: string[]) {
  const ran = read(cwd, ...args);
  try {
    return ran.status === 0 ? (JSON.parse(ran.out) as T) : undefined;
  } catch {
    return undefined;
  }
}

/** What GitHub's REST API answers at `repos/{owner}/{repo}/<path>`, parsed; refuses where `gh` fails or the answer is no JSON. */
const api = <T>(cwd: string, path: string) => parsed<T>(`gh api ${path}`, gh(cwd, 'api', `repos/{owner}/{repo}/${path}`));

/** A check run or a status context as REST gives one: lower-case, a field absent or `null` where it has none. */
type Rest = Partial<Record<string, string | null>>;

/**
 * A commit's check runs and status contexts as entries, read over REST: check runs come lower-case, so they are upper-cased here. One
 * page of 100 check runs is read. The combined status's own `state` is never read: a repository whose CI is all check runs answers
 * `pending` with no context in it.
 * @param cwd The folder `gh` resolves the repository from.
 * @param sha The commit.
 */
function entriesAt(cwd: string, sha: string) {
  const runs = api<{ check_runs?: Rest[] }>(cwd, `commits/${sha}/check-runs?per_page=100`).check_runs ?? [];
  const statuses = api<{ statuses?: Rest[] }>(cwd, `commits/${sha}/status`).statuses ?? [];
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
function declaresAt(cwd: string, ref: string) {
  const ran = read(cwd, 'api', `repos/{owner}/{repo}/contents/.github/workflows?ref=${ref}`);
  if (ran.status !== 0) {
    if (/Not Found|HTTP 404/.test(ran.err)) return false;
    throw new Unread(`cannot tell whether ${ref.slice(0, 12)} declares a CI workflow: ${ran.err}`);
  }
  const files = parsed<{ name?: string }[]>(`the workflows of ${ref.slice(0, 12)}`, ran.out);
  return Array.isArray(files) && declaresCi(files.map((f) => ['.github/workflows', f.name ?? ''].join('/')));
}

/** The job GitHub names in `entry`'s workflow run, as `gh api repos/{owner}/{repo}/actions/runs/<id>/jobs` gives one. */
type Job = { id?: number; name?: string; status?: string; conclusion?: string | null; html_url?: string };

/** The jobs of the workflow run `id`, its latest attempt's; undefined where they cannot be read. */
const jobsOf = (cwd: string, id: string) => hinted<{ jobs?: Job[] }>(cwd, 'api', `repos/{owner}/{repo}/actions/runs/${id}/jobs`)?.jobs;

/**
 * `entry` as the jobs that failed it: itself where it names a job or no Actions run, and where it names only a run — the rollup entry of
 * a run started by `workflow_dispatch` links the run, not a job — that run's jobs that did not pass, each as an entry linking its job.
 */
function jobsFailing(cwd: string, entry: Entry) {
  const id = runIdOf(entry);
  if (jobIdOf(entry) || !id) return [entry];
  const runUrl = linkOf(entry).replace(/(\/actions\/runs\/\d+).*$/, '$1');
  const failed = (jobsOf(cwd, id) ?? [])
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
 * What the log of the red job `job` says of why it failed (`failures`): read only where GitHub concluded it failed, since whose a job
 * timed out or started up wrong is is said by its conclusion alone; `unread` where it names no job or GitHub gives no log.
 */
function readingOf(cwd: string, job: Entry) {
  const id = jobIdOf(job);
  if (verdict(job) !== 'FAILURE' || !id) return 'unread';
  const at = `repos/{owner}/{repo}/actions/jobs/${id}/logs`;
  const flagged = read(cwd, 'api', at, '--allow-escape-sequences');
  const log = flagged.status === 0 && flagged.out.trim() ? flagged : read(cwd, 'api', at);
  if (log.status !== 0 || !log.out.trim()) return 'unread';
  return failures(log.out).tests ? 'failing' : 'bare';
}

/**
 * Whether the red the context `check` judged, its entries `ours` among the commit's latest `entries`, is re-run once or reported now
 * (`rerunDue`), with the line that says why (`toldSaid`): each red job a re-run would bring back, the context's own last and at most
 * `JOBS` of them, told by its conclusion and its log (`toldOf`).
 */
function secondOf(cwd: string, ours: readonly Entry[], entries: readonly Entry[], check: string) {
  const red = redJobsOf(ours, entries).flatMap((entry) => jobsFailing(cwd, entry));
  const jobs = [...red.filter((job) => nameOf(job) !== check), ...red.filter((job) => nameOf(job) === check)].slice(0, JOBS);
  const told = jobs.map((job) => toldOf({ verdict: verdict(job), reading: readingOf(cwd, job) }));
  const all: Told[] = red.length > jobs.length || !jobs.length ? [...told, 'untold'] : told;
  const due = rerunDue(all);
  return { due, line: toldSaid(jobs, all, due) };
}

/**
 * Whose the red `ours` is, by GitHub's `run_attempt` and the jobs' logs: `change` where a red job's log names a line that failed it,
 * `rerun` where none does and a red run is on its first attempt, `again` otherwise.
 */
function redOf(cwd: string, ours: readonly Entry[], entries: readonly Entry[], check: string) {
  const second = secondOf(cwd, ours, entries, check);
  if (second.due === 'report') return { red: 'change' as Red, line: second.line };
  const runs = [...new Set(ours.filter(judgedRed).flatMap((entry) => runIdOf(entry) ?? []))];
  const again: Red = runs.some((id) => attemptOfRun(id, cwd) === 1) ? 'rerun' : 'again';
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
function afterRerun(cwd: string, entries: readonly Entry[], check: string) {
  return entries.map((entry) => {
    const runId = runIdOf(entry);
    const jobId = jobIdOf(entry);
    if (!(nameOf(entry) === check && judgedRed(entry) && runId && jobId)) return entry;
    const now = attemptOfRun(runId, cwd);
    const then = hinted<{ run_attempt?: unknown }>(cwd, 'api', `repos/{owner}/{repo}/actions/jobs/${jobId}`)?.run_attempt;
    return typeof now === 'number' && typeof then === 'number' && then < now ? { ...entry, status: 'IN_PROGRESS' } : entry;
  });
}

/**
 * `entries` with each cancelled job of the CI context `check` that GitHub cut off at its time limit read as GitHub's own conclusion for
 * it, `TIMED_OUT`: a red, re-run once as any red. A job cancelled without the mark, or that names no job, stays cancelled.
 */
function timedOut(cwd: string, entries: readonly Entry[], check: string) {
  return entries.map((entry) => {
    const id = jobIdOf(entry);
    if (!(nameOf(entry) === check && !pending(entry) && verdict(entry) === 'CANCELLED' && id)) return entry;
    const notes = hinted<unknown>(cwd, 'api', `repos/{owner}/{repo}/check-runs/${id}/annotations?per_page=100`);
    const marked =
      Array.isArray(notes) &&
      notes.some(
        (note: { message?: unknown } | null) =>
          typeof note?.message === 'string' && /has exceeded the maximum execution time/.test(note.message),
      );
    return marked ? { ...entry, conclusion: 'TIMED_OUT' } : entry;
  });
}

/**
 * How the context `check` reads among `entries`: a context with a verdict that is a pass, a red, or nothing of its own (every run
 * cancelled, or over with only skipped or neutral entries), still running, or not reported.
 */
function ciOf(entries: readonly Entry[], check: string) {
  const ours = named(entries, check);
  const seen = seenOf(ours);
  if (seen === 'failed') return ours.some(judgedRed) ? 'failed' : 'superseded';
  if (seen === 'pending' || seen === 'passed') return seen;
  return 'absent';
}

/**
 * The lines that say the base is red too, where `check` is red on `onto` at the commit the head holds (`compare`'s merge base): the base's
 * jobs that did not pass, and how to read the head's against them. A hint, never a verdict: a read that fails adds nothing.
 */
function baseRed(cwd: string, pr: Pr, check: string) {
  const sha = hinted<{ merge_base_commit?: { sha?: string } }>(
    cwd,
    'api',
    `repos/{owner}/{repo}/compare/${pr.baseRefName}...${pr.headRefOid}`,
  )?.merge_base_commit?.sha;
  if (!sha) return [];
  try {
    const entries = latest(entriesAt(cwd, sha));
    if (ciOf(entries, check) !== 'failed') return [];
    return [
      `  \`${check}\` is red on \`${pr.baseRefName}\` too, at ${sha.slice(0, 12)}, the base this head holds: a job failing there fails here whatever`,
      `  this change does, so read the jobs below against these, and merge \`${pr.baseRefName}\` where it moved since:`,
      ...listing(entries.filter((entry) => !pending(entry) && ![PASSED, 'SKIPPED', 'NEUTRAL'].includes(verdict(entry)))),
      '  git merge main-worktree/HEAD',
    ];
  } catch {
    return [];
  }
}

/**
 * A workflow run of a commit, as `gh run list --commit <sha> --json databaseId,workflowName,status,event,createdAt` gives one.
 */
type Listed = { databaseId?: number; workflowName?: string; status?: string; event?: string; createdAt?: string };

/** The workflow runs of the commit `sha`; undefined where they cannot be read. */
const runsAt = (cwd: string, sha: string) =>
  hinted<Listed[]>(cwd, 'run', 'list', '--commit', sha, '--json', 'databaseId,workflowName,status,event,createdAt');

/**
 * Whether a workflow run of `runs` was queued past the stuck bound and never started, with no run of the head dispatched already: a
 * run GitHub creates during an incident of its Actions can stay `queued` with no job for good.
 */
const stuckIn = (runs: readonly Listed[] | undefined, bound: number) =>
  Array.isArray(runs) &&
  !runs.some((r) => r.event === 'workflow_dispatch') &&
  runs.some((r) => (r.status ?? '').toLowerCase() === 'queued' && Date.now() - Date.parse(r.createdAt ?? '') >= bound * 1000);

/** The workflow file of the run `id`, by the name `gh workflow run` takes; undefined where it cannot be read. */
function fileOf(cwd: string, id: string) {
  const at = hinted<{ path?: string }>(cwd, 'api', `repos/{owner}/{repo}/actions/runs/${id}`)?.path;
  return at ? (at.split('@')[0] ?? at).split('/').pop() : undefined;
}

/**
 * The inputs `yaml`, a workflow file, requires of a `workflow_dispatch`: each input under its `workflow_dispatch:`'s `inputs:` that says
 * `required: true`. Read by indentation, as no YAML parser is beside this script; a file it cannot read so gives none, and the command
 * it is told then is one GitHub refuses naming the input it lacks.
 */
function requiredInputs(yaml: string) {
  const lines = yaml.split('\n').filter((line) => line.trim() && !line.trim().startsWith('#'));
  const indent = (line: string) => line.search(/\S/);
  const under = (at: number) => {
    const out: number[] = [];
    for (let i = at + 1; i < lines.length && indent(lines[i] ?? '') > indent(lines[at] ?? ''); i++) out.push(i);
    return out;
  };
  const key = (at: number, word: string) => new RegExp(`^\\s*${word}:\\s*(?:#.*)?$`).test(lines[at] ?? '');
  const dispatch = lines.findIndex((_, at) => key(at, 'workflow_dispatch'));
  const inputs = dispatch === -1 ? undefined : under(dispatch).find((at) => key(at, 'inputs'));
  const listed = inputs === undefined ? [] : under(inputs);
  const child = Math.min(...listed.map((at) => indent(lines[at] ?? '')));
  const names: string[] = [];
  let current: string | undefined;
  for (const at of listed) {
    const line = lines[at] ?? '';
    if (indent(line) === child) current = /^\s*["']?([\w-]+)["']?:/.exec(line)?.[1];
    else if (current && /^\s*required:\s*true\b/.test(line) && !names.includes(current)) names.push(current);
  }
  return names;
}

/**
 * The workflows of the head `sha` whose run GitHub queued and never started, dispatched once each on `branch`: a `workflow_dispatch` at
 * the branch frees what no re-run or cancel does, its check runs attaching to the head commit, where the pull request's rollup reads
 * them. The workflow is the stuck run's own, read from GitHub, never a name the template knows. A run whose jobs cannot be read is not
 * dispatched, and a dispatch GitHub refuses names the stuck run and the command a person types, with `-f` for each input the file
 * requires. Answers the words for the step's note, and whether any dispatch was made.
 */
function dispatchStuck(cwd: string, sha: string, branch: string) {
  const lines: string[] = [];
  let dispatched = false;
  const handled = new Set<string>();
  for (const r of runsAt(cwd, sha) ?? []) {
    const name = r.workflowName ?? '';
    if ((r.status ?? '').toLowerCase() !== 'queued' || r.event === 'workflow_dispatch' || r.databaseId === undefined || handled.has(name))
      continue;
    const id = String(r.databaseId);
    const jobs = jobsOf(cwd, id);
    if (!jobs) {
      lines.push(`  ${REFUSED_DISPATCH}: run ${id} of ${name} is queued, and its jobs could not be read`);
      continue;
    }
    if (jobs.some((job) => (job.status ?? '').toLowerCase() !== 'queued')) continue;
    handled.add(name);
    const file = fileOf(cwd, id) ?? name;
    const command = `gh workflow run ${file} --ref ${branch}`;
    if (read(cwd, 'workflow', 'run', file, '--ref', branch).status === 0) {
      dispatched = true;
      lines.push(`  dispatched ${name} once (\`${command}\`): its run ${id} on this head was queued with no job started`);
      continue;
    }
    const yaml = read(cwd, 'workflow', 'view', file, '--yaml', '--ref', branch);
    const inputs = yaml.status === 0 ? requiredInputs(yaml.out) : [];
    lines.push(
      `  ${REFUSED_DISPATCH}: run ${id} of ${name} is queued with no job started, which no re-run or cancel frees, and \`${command}\` failed.`,
      `  Dispatch it on the branch yourself, giving the workflow a \`workflow_dispatch\` trigger first where it has none:`,
      `  ${[command, ...inputs.map((input) => `-f ${input}=<value>`)].join(' ')}`,
    );
  }
  return { lines, dispatched };
}

/** The pull requests of `branch`, every state, with what the watcher reads of each. */
const pullsOf = (cwd: string, branch: string) =>
  parsed<Pr[]>(
    `the pull requests of ${branch}`,
    gh(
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

/** The first twelve characters of a commit. */
const short = (sha: string) => sha.slice(0, 12);

/** Whether the condition is served Unknown for a conflict sent back to the implementer (`send-back.ts`): left alone until the try moves. */
const sentBackIn = (served: ServedStepCheck) => served.condition?.status === 'Unknown' && served.condition.reason === SENT_BACK;

/** What the watcher knows of a step it is asked about: the run, the step's try and its workspace's result branch. */
type Asked = {
  id: string;
  labels: Record<string, string>;
  step: ServedStep;
  tried: number;
  cwd: string;
  branch: string;
  repo: string | null;
};

/**
 * The commit the run's result branch is at, as git reads it in the repository of `a.cwd`, for every step, the land step included: the
 * landing's push moves the branch before GitHub shows the pull request at it. Undefined where the repository has no such branch.
 */
function tipOf(a: Asked) {
  const ran = run('git', ['rev-parse', '--verify', '-q', `refs/heads/${a.branch}`], a.cwd);
  return ran.status === 0 ? ran.out.trim() : undefined;
}

/** Whether the api serves the condition as decided for the try: `True` or `False`, which a watcher leaves alone. */
const decidedIn = (served: ServedStepCheck) => served.condition?.status === 'True' || served.condition?.status === 'False';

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

/** The words for a run that stands on no pull request of its branch: more than one merged or open, or none. */
const absentSaid = (branch: string, prs: readonly Pr[]) => {
  const merged = prs.filter((pr) => pr.state === 'MERGED').length;
  const open = prs.filter((pr) => pr.state === 'OPEN').length;
  if (merged > 1) return `${merged} pull requests of \`${branch}\` are merged: a person says which landed`;
  if (open > 1) return `${open} pull requests of \`${branch}\` are open, and CI judges one: close the others`;
  return `no pull request of \`${branch}\` is open: the condition \`pushed\` opens it, so it was closed since, or a person opens it again`;
};

/** What a refusal to refresh ends with: the merge a person types. */
const RETRY =
  "  Merge the base into the run's branch, resolve the conflicts, commit, and open the round again:\n  git merge main-worktree/HEAD";

/**
 * The words for a pull request GitHub says conflicts with its base, where no \`pull_request\` workflow runs: the head it conflicts at
 * first, which `headNamed` reads back.
 */
const conflictSaid = (pr: Pr, check: string) =>
  `GitHub says #${pr.number} at ${short(pr.headRefOid)} conflicts with its base \`${pr.baseRefName}\`, and it runs no \`pull_request\` workflow on a conflicting ` +
  `head, so no \`${check}\` would come.${RETRY.replace(/^ {2}/, ' ')}`;

/**
 * A conflicting pull request of the step's own refreshed, in the step's workspace: \`Unknown\` naming the head pushed, for CI to judge;
 * \`Unknown\` where GitHub's word is stale (the head holds the base) or the merge changed nothing; \`False\` with the refusal's words where
 * the refresh refuses, but a path left unmerged: on the land step sent back to the implementer (\`sentBack\`), as \`land.ts\` sends it, and
 * on a step with a session of its own written \`False\` for its retry, asked to merge the base, or for a person once the run was asked two
 * merges (\`retriedBack\`, the check \`served\` read for the merges asked before). A fetch that fails is an unread, said on stderr.
 */
function refreshed(a: Asked, pr: Pr, given: Given, served: ServedStepCheck) {
  const cwd = a.step.workspace ?? a.cwd;
  process.chdir(cwd);
  try {
    let lacks: boolean;
    try {
      lacks = lacksBase(pr.baseRefName, pr.headRefOid, RETRY);
    } catch (err) {
      if (err instanceof Refusal) throw new Unread(err.message);
      throw err;
    }
    if (!lacks)
      return {
        status: 'Unknown' as const,
        message: `GitHub says #${pr.number} conflicts with \`${pr.baseRefName}\`, but ${short(pr.headRefOid)} holds it: waiting for GitHub to compute the merge again`,
      };
    try {
      const head = refresh({
        pr: pr.number,
        branch: pr.headRefName,
        tip: pr.headRefOid,
        onto: pr.baseRefName,
        command: given.refresh,
        derives: given.derives,
        install: given.install,
        retry: RETRY,
      });
      return {
        status: 'Unknown' as const,
        message: `#${pr.number} conflicted with \`${pr.baseRefName}\` only in files the factory derives: the base is merged into \`${pr.headRefName}\` and refreshed (\`${given.refresh}\`), ${short(head)} is pushed, and CI judges it`,
      };
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      const message = `#${pr.number} at ${short(pr.headRefOid)} did not take its base in: ${err.message}`;
      if (err instanceof Unmerged && waitNode(a.step)) {
        forwarded(a.repo, pr.baseRefName);
        return sentBack(a.id, a.step.name, { cause: 'conflict', conflicts: err.files }, { message, reason: 'RefreshRefused' });
      }
      if (err instanceof Unmerged) return retriedBack(a.id, a.step.name, served.name, { message, reason: 'RefreshRefused' });
      return { status: 'False' as const, message, unblock: 'person' as const };
    }
  } finally {
    process.chdir(HOME);
  }
}

/** What GitHub says of the context `check` at the head of `pr`: the verdict, the red's kind and a stuck queue. */
function readCi(a: Asked, pr: Pr, check: string, served: ServedStepCheck) {
  const entries = afterRerun(a.cwd, timedOut(a.cwd, latest(pr.statusCheckRollup ?? []), check), check);
  const ourEntries = named(entries, check);
  const found = ciOf(entries, check);
  const ci: Ci = found === 'absent' && !declaresAt(a.cwd, pr.headRefOid) && !declaresAt(a.cwd, pr.baseRefName) ? 'undeclared' : found;
  const none: { red: Red; line: string } = { red: 'again', line: '' };
  const red = ci === 'failed' ? redOf(a.cwd, ourEntries, entries, check) : none;
  const kept = (served.condition?.message ?? '').includes(REFUSED_DISPATCH);
  const stuck = ci === 'absent' && !kept && stuckIn(runsAt(a.cwd, pr.headRefOid), seconds('WF_CI_STUCK_SECONDS', STUCK_SECONDS));
  return { ci, entries, ourEntries, red, stuck };
}

/**
 * The write for the condition `ci` of the step: what `headWrite` decides of what GitHub says of the run's pull request at the step's
 * head, done, and the condition's status and words where one is to be written.
 */
function judgeHead(a: Asked, served: ServedStepCheck, check: string, due: boolean, given: Given) {
  if (decidedIn(served) || sentBackIn(served)) return undefined;
  const prs = pullsOf(a.cwd, a.branch);
  const pr = standingOn(prs);
  const pull = pullOf(pr);
  const tip = tipOf(a);
  const ours = pr !== undefined && (tip === undefined || tip === pr.headRefOid);
  const refreshes = given.refresh !== '' && a.step.workspace !== null;
  const base: HeadRead = { due, decided: decidedIn(served), pull, refreshes, ours, ci: 'absent', red: 'again', stuck: false };
  if (pr === undefined) return headWrite(base) === 'wait' ? { status: 'Unknown' as const, message: absentSaid(a.branch, prs) } : undefined;
  const first = headWrite(base);
  if (pull === 'merged') return first === 'pass' ? { status: 'True' as const, message: `#${pr.number} is merged: ${pr.url}` } : undefined;
  if (first === 'nothing') return undefined;
  if (first === 'refresh') return refreshed(a, pr, given, served);
  if (first === 'refuse') {
    if (!waitNode(a.step)) return { status: 'False' as const, message: conflictSaid(pr, check), unblock: 'retry' as const };
    forwarded(a.repo, pr.baseRefName);
    return sentBack(a.id, a.step.name, { cause: 'conflict', conflicts: [] }, { message: conflictSaid(pr, check), reason: 'Conflicting' });
  }
  const read = readCi(a, pr, check, served);
  const act = headWrite({ ...base, ci: read.ci, red: read.red.red, stuck: read.stuck });
  const head = `\`${check}\` at ${short(pr.headRefOid)} of #${pr.number}`;
  return headSaid(a, act, { pr, head, check, served, ...read });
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
  served: ServedStepCheck;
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

/** How the words of a red that is re-run begin, naming its head: `rerunning` reads them back. */
const redSaid = (head: string) => `${head} was red on`;

/**
 * Whether the condition already says this head was red and is re-run, and that re-run has no verdict yet: the words stand until it has, so
 * the red is not lost behind a plain wait. Read from what is written, so a restarted program keeps them too.
 */
const rerunning = ({ ci, head, served }: HeadReading) =>
  (ci === 'pending' || ci === 'absent') && (served.condition?.message ?? '').startsWith(redSaid(head));

/** The act `headWrite` decided done, and what it writes. */
function headSaid(a: Asked, act: Act, r: HeadReading) {
  if (act === 'pass') return { status: 'True' as const, message: headPassSaid(r) };
  if (act === 'dispatch') {
    const done = dispatchStuck(a.cwd, r.pr.headRefOid, a.branch);
    return { status: 'Unknown' as const, message: [`${r.head} was queued by GitHub and never started:`, ...done.lines].join('\n') };
  }
  if (act === 'rerun') {
    const again = rerunOnce(r.ourEntries, a.cwd);
    if (!again?.runs.length) return falsely(a, r, again?.lines ?? [], 'recheck');
    const done = `${redSaid(r.head)} ${jobsSaid(failedIn(a, r.entries), r.ourEntries, r.check)}, and its failed jobs are re-run once (run ${again.runs.join(', ')})`;
    return { status: 'Unknown' as const, message: [done, r.red.line, ...again.lines].join('\n') };
  }
  if (act === 'refuse') return waitNode(a.step) ? redSentBack(a, r) : falsely(a, r, [], 'retry');
  if (act === 'wait' && rerunning(r)) return undefined;
  if (act === 'wait' && !((r.served.condition?.message ?? '').includes(REFUSED_DISPATCH) && r.ci === 'absent'))
    return { status: 'Unknown' as const, message: headWaitSaid(r) };
  return undefined;
}

/**
 * A red at the head of a run on its land step, which one re-run did not clear: the work sent back to fix it (`sentBack`), with what a
 * False would say of it, or left to a person once the run was sent back too often. The repository's checkout is brought up first, since
 * the merge asked reads its base.
 */
function redSentBack(a: Asked, r: HeadReading) {
  const { message } = falsely(a, r, [], 'person');
  forwarded(a.repo, r.pr.baseRefName);
  return sentBack(a.id, a.step.name, { cause: 'red', said: message }, { message, reason: CI_RED });
}

/** The jobs of `entries` that did not pass, each entry over and not a pass read into its jobs. */
const failedIn = (a: Asked, entries: readonly Entry[]) =>
  entries.filter((entry) => !pending(entry) && verdict(entry) !== PASSED).flatMap((entry) => jobsFailing(a.cwd, entry));

/** The jobs of a red head by name, for its first sentence: those that did not pass but the context itself, or the context's verdict. */
function jobsSaid(failed: readonly Entry[], ours: readonly Entry[], check: string) {
  const names = [...new Set(failed.map(nameOf))].filter((name) => name !== check);
  if (!names.length) return ours.map(verdict).join(', ').toLowerCase();
  return `${names.slice(0, NAMED_JOBS).join(', ')}${names.length > NAMED_JOBS ? ` and ${names.length - NAMED_JOBS} more` : ''}`;
}

/**
 * A red head written `False`: what it says, its first sentence naming the head judged (which `headNamed` reads back) and the failing
 * jobs, where the base is red too, the failing jobs and the Actions address, and `unblock`: a
 * recheck where the re-run due could not be made, else the change's own.
 */
function falsely(a: Asked, r: HeadReading, rerun: string[], unblock: Unblock) {
  const { pr, ourEntries, entries, red, check } = r;
  const failed = failedIn(a, entries);
  return {
    status: 'False' as const,
    message: [
      `${check} failed at ${short(pr.headRefOid)} of #${pr.number}: ${jobsSaid(failed, ourEntries, check)}.`,
      ...(red.line ? [red.line] : []),
      ...rerun,
      ...baseRed(a.cwd, pr, check),
      `  The Actions URL: ${linkOf(ourEntries[0] ?? {}) || `${pr.url}/checks`}`,
      '  The jobs that did not pass (read why through the GitHub server: `actions_list`, `get_job_logs`):',
      ...listing(failed),
    ].join('\n'),
    unblock,
  };
}

/** The pull request the run landed, with its merge commit; undefined with the words that say why where there is none to speak of. */
function mergeOf(a: Asked) {
  const prs = pullsOf(a.cwd, a.branch).filter((pr) => pr.state === 'MERGED');
  if (prs.length !== 1)
    return {
      said: prs.length
        ? `${prs.length} pull requests of \`${a.branch}\` are merged: a person says which landed`
        : `no pull request of \`${a.branch}\` is merged yet`,
    };
  const pr = prs[0];
  const oid = pr?.mergeCommit?.oid;
  if (!pr || !oid) return { said: `#${pr?.number ?? 0} is merged but names no merge commit: read ${pr?.url ?? ''}` };
  const parents = api<{ parents?: unknown[] }>(a.cwd, `commits/${oid}`).parents ?? [];
  if (parents.length < 2)
    return {
      said: `#${pr.number} landed as ${short(oid)}, which has ${parents.length} parent and not the two a merge commit has: it was squashed or rebased, and a person says what to do`,
    };
  return { pr, oid };
}

/** The tree of the commit `sha`, over REST. */
const treeOf = (cwd: string, sha: string) => api<{ commit?: { tree?: { sha?: string } } }>(cwd, `commits/${sha}`).commit?.tree?.sha;

/**
 * The base's tip where it holds `oid`, by GitHub's compare (`ahead` or `identical`), with how `check` reads there; `none` where the tip
 * is `oid` itself, does not hold it, or cannot be read.
 */
function tipAt(cwd: string, oid: string, onto: string, check: string) {
  try {
    const sha = api<{ sha?: string }>(cwd, `commits/${onto}`).sha;
    if (!sha || sha === oid) return { read: 'none' as const };
    const compared = api<{ status?: string }>(cwd, `compare/${oid}...${sha}`).status;
    if (compared !== 'ahead' && compared !== 'identical') return { read: 'none' as const };
    const entries = latest(entriesAt(cwd, sha));
    const seen = ciOf(entries, check);
    return { read: seen === 'passed' ? ('passed' as const) : seen === 'failed' ? ('failed' as const) : ('none' as const), sha, entries };
  } catch (err) {
    if (err instanceof Refusal) return { read: 'none' as const };
    throw err;
  }
}

/** The write for the condition `base-ci` of the step: what `mergeWrite` decides of CI at the run's merge commit, done. */
function judgeMerge(a: Asked, served: ServedStepCheck, check: string, waits: boolean, due: boolean) {
  const base: MergeRead = {
    due,
    decided: decidedIn(served),
    waits,
    merged: false,
    sameTree: false,
    ci: 'absent',
    red: 'again',
    tip: 'none',
  };
  if (mergeWrite(base) === 'nothing') return undefined;
  if (!waits)
    return {
      status: 'True' as const,
      message: `\`${check}\` at the merge on the base branch was not waited on: the factory's \`landingWaitsOnCi\` is false`,
    };
  const found = mergeOf(a);
  if (found.pr === undefined || found.oid === undefined) return { status: 'Unknown' as const, message: found.said ?? '' };
  const { pr, oid } = found;
  const at = `\`${check}\` on \`${pr.baseRefName}\` at ${short(oid)}, the merge of #${pr.number}`;
  const sameTree = treeOf(a.cwd, oid) === treeOf(a.cwd, pr.headRefOid);
  if (sameTree) {
    const act = mergeWrite({ ...base, merged: true, sameTree });
    return mergeSaid(a, act, { pr, oid, at, check, entries: [], ours: [], red: 'again', ci: 'passed', tip: { read: 'none' }, sameTree });
  }
  const read = readMerge(a, pr, oid, check);
  const act = mergeWrite({ ...base, merged: true, sameTree, ci: read.ci, red: read.red, tip: read.tip.read });
  return mergeSaid(a, act, { pr, oid, at, check, sameTree, ...read });
}

/** What GitHub says of the context `check` at the merge commit `oid` of `pr`: the verdict, the red's kind and the base's tip. */
function readMerge(a: Asked, pr: Pr, oid: string, check: string) {
  const entries = afterRerun(a.cwd, latest(entriesAt(a.cwd, oid)), check);
  const ours = named(entries, check);
  const found = ciOf(entries, check);
  const parent = api<{ parents?: { sha?: string }[] }>(a.cwd, `commits/${oid}`).parents?.[0]?.sha ?? `${oid}^1`;
  const ci: Ci = found === 'absent' && !declaresAt(a.cwd, oid) && !declaresAt(a.cwd, parent) ? 'undeclared' : found;
  const tip = ci === 'failed' || ci === 'superseded' ? tipAt(a.cwd, oid, pr.baseRefName, check) : { read: 'none' as const };
  const runs = ci === 'failed' ? [...new Set(ours.filter(judgedRed).flatMap((entry) => runIdOf(entry) ?? []))] : [];
  const red: Red = runs.some((id) => attemptOfRun(id, a.cwd) === 1) ? 'rerun' : 'again';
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
  tip: ReturnType<typeof tipAt>;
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
function mergeSaid(a: Asked, act: Act, r: MergeReading) {
  const { pr, oid, at, check, entries, ours, tip } = r;
  const l: Landing = { number: pr.number, url: pr.url, oid, onto: pr.baseRefName, check };
  const retry = `  Then: nemia retry ${a.id} ${a.step.name} --recheck`;
  if (act === 'pass') return { status: 'True' as const, message: mergePassSaid(r) };
  if (act === 'rerun') {
    const again = rerunOnce(ours, a.cwd);
    if (again?.runs.length)
      return { status: 'Unknown' as const, message: `${at} was red, and the failed jobs of run ${again.runs.join(', ')} were re-run once` };
    return {
      status: 'False' as const,
      message: [...reddened(l, oid, entries, undefined, again?.lines ?? [], false), retry].join('\n'),
      unblock: 'recheck' as const,
    };
  }
  if (act === 'refuse') {
    const refused =
      r.ci === 'superseded'
        ? reddened(l, tip.sha ?? oid, tip.entries ?? [], noVerdict(ours))
        : reddened(l, oid, entries, undefined, [], true);
    return {
      status: 'False' as const,
      message: [...refused, retry].join('\n'),
      unblock: r.ci === 'superseded' ? ('recheck' as const) : ('person' as const),
    };
  }
  return act === 'wait' ? { status: 'Unknown' as const, message: mergeWaitSaid(r) } : undefined;
}

/** The checks of `step` of the current try, with the condition each waits on. */
const checksOf = (step: ServedStep) => step.checks ?? (step.check ? [step.check] : []);

/** The result branch of the run: the branch of the first of its steps on one of `wf/<id>/…`. */
const branchOfRun = (r: ServedRun) =>
  r.status.steps.find((s) => s.branch !== null && s.branch.startsWith(`wf/${r.metadata.name}/`))?.branch ?? undefined;

/**
 * The folder `gh` resolves the run's repository from where a step has none of its own (the land step, a wait node): the workspace of the
 * run's first step on one of its result branches, else the repository's own checkout.
 */
const folderOfRun = (r: ServedRun) =>
  r.status.steps.find((s) => s.workspace !== null && s.branch?.startsWith(`wf/${r.metadata.name}/`))?.workspace ??
  r.spec?.repo ??
  undefined;

/** Writes `written` as the condition `name` of the step's try, unless the api serves just that already. */
function write(a: Asked, served: ServedStepCheck, name: string, written: Written) {
  const was = served.condition;
  if (was?.status === written.status && (was.message ?? '') === written.message && (was.reason ?? null) === (written.reason ?? null))
    return false;
  const ran = run('nemia', [
    'condition',
    a.id,
    a.step.name,
    name,
    '--status',
    written.status,
    '--message',
    written.message,
    '--try',
    String(a.tried),
    ...(written.status === 'False' ? ['--unblock', written.unblock] : []),
    ...(written.reason ? ['--reason', written.reason] : []),
  ]);
  if (ran.status !== 0) throw new Unread(`\`nemia condition ${a.id} ${a.step.name} ${name}\` failed: ${ran.err}`);
  process.stdout.write(`nemia ci-watch: ${a.id} ${a.step.name} ${name}: ${written.status} for try ${a.tried}\n`);
  return true;
}

/** Whether each check of `checks` listed before the first that waits on the condition `name` passed on this try, in order. */
const aheadOf = (checks: readonly ServedStepCheck[], name: string) => {
  const at = checks.findIndex((c) => c.condition?.name === name);
  return checks.slice(0, at < 0 ? 0 : at).map((c) => c.verdict?.result === 'passed');
};

/** What is to be written for the condition `name` of the step, once what it asks is done; undefined where nothing is. */
function judged(a: Asked, waiting: ServedStepCheck, name: (typeof CONDITIONS)[number], given: Given) {
  if (name === 'ci') return judgeHead(a, waiting, given.check, true, given);
  if (name === 'base-ci') return judgeMerge(a, waiting, given.check, given.waits, true);
  if (decidedIn(waiting)) return undefined;
  const { id, labels, tried, cwd } = a;
  return judgePushed({ id, labels, step: a.step.name, tried, branch: a.step.branch ?? a.branch, cwd }, given.labels);
}

/** One condition of one step, read by `reads` and written; a refusal of the read is said, and the pass goes on. */
function saidOf(a: Asked, waiting: ServedStepCheck, name: (typeof CONDITIONS)[number], reads: (a: Asked) => Written | undefined) {
  try {
    const written = reads(a);
    if (written) write(a, waiting, name, written);
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`nemia ci-watch: ${a.id} ${a.step.name} ${name}: ${err.message}\n`);
  }
}

/**
 * The head a False names, off its first line (`at <12 hex>`), as `falsely`, `conflictSaid` and `refreshed` write it:
 * undefined where it names none, as a person's own word.
 * @param message What the condition says.
 */
const headNamed = (message: string) => /\bat `?([0-9a-f]{12})\b/.exec(message.split('\n')[0] ?? '')?.[1];

/** How the tip of the run's branch stands to the head `pr` shows: it, past it, or neither. */
function tipAgainst(a: Asked, pr: Pr | undefined, tip: string | undefined) {
  if (pr === undefined || tip === undefined) return 'apart' as const;
  if (tip === pr.headRefOid) return 'head' as const;
  return run('git', ['merge-base', '--is-ancestor', pr.headRefOid, tip], a.cwd).status === 0 ? ('ahead' as const) : ('apart' as const);
}

/** Whether the head a red named is the branch's tip now, another, or unsaid: named by neither the words nor git. */
function judgedAgainst(head: string | undefined, tip: string | undefined) {
  if (head === undefined || tip === undefined) return 'unsaid';
  return tip.startsWith(head) ? 'same' : 'other';
}

/**
 * The `ci` of a land step, already decided, judged again where its verdict no longer speaks of the head that lands (`rejudgeWrite`): a red
 * naming a head the run's branch left, or a pass at a head `landed` then found red. Written `Unknown`, on which the tick files the step's
 * next try; a tip GitHub was not given is pushed first, never forced, and the next pass judges it. GitHub is read only where one may be.
 */
function rejudged(a: Asked, served: ServedStepCheck, landed: ServedStepCheck | undefined) {
  const { status = null, message } = served.condition ?? {};
  const redAtLanding = landed?.condition?.status === 'Unknown' && landed.condition.reason === CI_RED;
  const tip = tipOf(a);
  const head = headNamed(message ?? '');
  const judgedAt = judgedAgainst(head, tip);
  if (status === null || (status === 'False' ? judgedAt !== 'other' : !redAtLanding)) return undefined;
  const pr = standingOn(pullsOf(a.cwd, a.branch));
  const stands = ON_ITS_CHECKS.includes(a.step.status);
  const act = rejudgeWrite({ stands, status, judged: judgedAt, pull: pullOf(pr), tip: tipAgainst(a, pr, tip), redAtLanding });
  if (act === 'nothing') return undefined;
  if (act === 'push') {
    const push = pushTo(a.cwd, tip ?? '', a.branch);
    if (push.status !== 0) throw new Refusal(`the commits made on ${a.branch} since ${head} could not be pushed: ${push.err}`);
    return undefined;
  }
  const at = pr?.state === 'MERGED' ? `#${pr.number} is merged` : `the branch is at ${short(tip ?? '')}`;
  const said = status === 'False' ? `ci was not green at ${head}, and ${at}` : 'The landing found ci red after it passed';
  return { status: 'Unknown' as const, message: `${said}: it is judged again.`, reason: 'Rejudged' };
}

/**
 * One pass over one served run: each due condition read and acted on, and on the backstop's pass a land step's `ci` already decided judged
 * again where the head moved (`rejudged`). A read that fails for a condition is said and the next goes on.
 * @param served The run as the api serves it.
 * @param given What the factory names.
 * @param kind Whether the pass is the backstop's, or a line woke it and it reads GitHub only for a condition nothing is written for yet.
 */
function passOver(served: ServedRun, given: Given, kind: PassKind) {
  const branch = branchOfRun(served);
  for (const step of served.status.steps) {
    const checks = checksOf(step);
    const cwd = step.workspace ?? folderOfRun(served);
    const { name: id, labels = {} } = served.metadata;
    const askedOf = (waiting: ServedStepCheck, there: { cwd: string; branch: string }) =>
      ({
        id,
        labels,
        step,
        tried: step.current?.try ?? waiting.condition?.try ?? 1,
        ...there,
        repo: served.spec?.repo ?? null,
      }) satisfies Asked;
    const on = (name: string) => checks.find((c) => c.condition?.name === name);
    const ci = on('ci');
    if (kind === 'full' && ci && branch && cwd && waitNode(step) && ON_ITS_CHECKS.includes(step.status))
      saidOf(askedOf(ci, { cwd, branch }), ci, 'ci', (a) => rejudged(a, ci, on('landed')));
    for (const name of CONDITIONS) {
      const waiting = on(name);
      const due = conditionDue(step.status === 'checking', waiting !== undefined, aheadOf(checks, name));
      if (!waiting || !due) continue;
      if (!readsNow({ woken: kind === 'woken', written: waiting.condition?.status === 'Unknown', freed: false })) continue;
      if (!branch || !cwd) {
        process.stderr.write(`nemia ci-watch: ${served.metadata.name} ${step.name}: no result branch or workspace to read GitHub from\n`);
        continue;
      }
      saidOf(askedOf(waiting, { cwd, branch }), waiting, name, (a) => judged(a, waiting, name, given));
    }
  }
}

/** The runs of the factory that are not finished, as the api serves them. */
function unfinished() {
  const args = ['get', 'runs', ...runsScope(), ...UNFINISHED, '-o', 'json'];
  const ran = run('nemia', args);
  if (ran.status !== 0) throw new Unread(`\`nemia ${args.join(' ')}\` failed: ${ran.err}`);
  return parsed<{ items?: ServedRun[] }>("the factory's runs", ran.out).items ?? [];
}

/** The whole run: the passes, until stopped, or one where `--once` says so. */
async function main() {
  const { values } = parseArgs({
    options: {
      check: { type: 'string' },
      'wait-on-ci': { type: 'string' },
      labels: { type: 'string' },
      refresh: { type: 'string' },
      derives: { type: 'string' },
      install: { type: 'string' },
      once: { type: 'boolean' },
    },
    strict: true,
  });
  const check = values.check;
  if (!check) {
    process.stderr.write("nemia ci-watch: give the CI context branch protection requires, `--check <name>` (the factory's `ciCheck`)\n");
    return 1;
  }
  const waitOn = values['wait-on-ci'];
  if (waitOn !== 'true' && waitOn !== 'false') {
    process.stderr.write("nemia ci-watch: give `--wait-on-ci true` or `--wait-on-ci false` (the factory's `landingWaitsOnCi`)\n");
    return 1;
  }
  const given: Given = {
    check,
    waits: waitOn === 'true',
    labels: (values.labels ?? '').trim(),
    refresh: (values.refresh ?? '').trim(),
    derives: (values.derives ?? '').trim(),
    install: (values.install ?? '').trim(),
  };
  const pass = (kind: PassKind) => {
    try {
      for (const served of unfinished()) passOver(served, given, kind);
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      process.stderr.write(`nemia ci-watch: ${err.message}\n`);
    }
  };
  if (values.once) {
    pass('full');
    return 0;
  }
  await followRuns('nemia ci-watch', seconds('WF_CI_WATCH_SECONDS', BACKSTOP_SECONDS), pass);
  return 0;
}

process.exitCode = await main();
