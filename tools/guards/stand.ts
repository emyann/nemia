/**
 * Whether a run of `ci` stands on a judgement `ci` already gave, so that jobs do not run again. Two runs can:
 *
 * - a push to main that is one merge, of a head that held main and has the merge's own tree, where a run of `.github/workflows/ci.yml`
 *   for that head, of this repository, ended green (`standOn`): no job of work runs;
 * - a dispatch on the release branch, whose head is one commit writing the version, and nothing else, on a commit a run on main judged
 *   green (`standOnMain`): the one job the version reaches runs (`REACHED`). What the version alone is, `tools/release/release.ts`
 *   says: the parent's files with the version written in them as a release writes it are the head's, byte for byte.
 *
 * Both decisions are pure, and `contracts/stand.contract.ts` proves them. Run as a program from the repository's root,
 * `node tools/guards/stand.ts` reads the commit from git, asks GitHub for the runs of the one it would stand on, and appends
 * `stands=true` or `stands=false`, `runs=`, the job that runs where the run stands, and `run=`, the id of the run it stands on, empty where
 * it stands on none (`verdicts.yml` takes that run's artifacts), to the file `GITHUB_OUTPUT` names, and one
 * line to the file `GITHUB_STEP_SUMMARY` names: the commit and the run it stands on, or why it does not. It reads:
 *
 * - `GITHUB_EVENT_NAME`: `push`, or `workflow_dispatch`, which its job runs it on for the release branch alone;
 * - `GITHUB_SHA`: the commit the run is for, and, for a push, `BEFORE`: the one main was at before it;
 * - `GITHUB_REPOSITORY`: this repository, as `owner/name`;
 * - `GH_TOKEN`, which `gh` takes itself: a token that reads the repository's Actions.
 *
 * It fails closed: a sha it is not given, and whatever git or GitHub does not answer, is `stands=false` with what failed, and an exit of 0,
 * so the jobs run as they would without it. It and the release tool it imports use Node's built-ins alone, but for the contract's types,
 * which are erased, so its job runs it with no `npm ci`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { releaseTag, VERSIONED, versioned } from '../release/release.ts';
import type { BranchRun, Bumped, JudgedRun, Landed, StandOn, StandOnMain, Unbumped, Unstood } from './contracts/stand.contract.ts';

/** Whether a run at its end judged its head red; a cancelled run judged nothing. */
const isRed = (run: JudgedRun) => run.conclusion === 'failure' || run.conclusion === 'timed_out' || run.conclusion === 'startup_failure';

/**
 * Whether a push stands, with the page of the run it stands on, or why it runs its jobs.
 *
 * @param landed the commit the push left at main's tip.
 * @param runs the runs of `ci` GitHub knows for the merged head.
 * @param repository this repository, as `owner/name`: a run whose head lies in another is a fork's, and judges nothing here.
 * @public
 */
export const standOn: StandOn = (landed, runs, repository) => {
  const { head } = landed;
  if (head === undefined) return { stands: false, why: 'no-merge' };
  if (landed.before !== landed.onto) return { stands: false, why: 'several' };
  if (!head.holdsOnto) return { stands: false, why: 'behind' };
  if (head.tree !== landed.tree) return { stands: false, why: 'tree' };
  const ended = (run: JudgedRun) => run.sha === head.sha && run.repository === repository && run.status === 'completed';
  if (runs.some((run) => ended(run) && isRed(run))) return { stands: false, why: 'red' };
  const green = runs.find((run) => ended(run) && run.conclusion === 'success');
  return green === undefined ? { stands: false, why: 'unjudged' } : { stands: true, url: green.url };
};

/**
 * Whether the release branch's head stands on main's judgement of the commit it was made on, with the page of the run it stands on, or why
 * it runs every job.
 *
 * @param bumped the head against its parent.
 * @param runs the runs of `ci` GitHub knows for the parent, on any branch.
 * @param repository this repository, as `owner/name`: a run whose head lies in another is a fork's, and judges nothing here.
 * @public
 */
export const standOnMain: StandOnMain = (bumped, runs, repository) => {
  const { parent } = bumped;
  if (parent === undefined) return { stands: false, why: 'no-parent' };
  if (bumped.others.length > 0) return { stands: false, why: 'files' };
  if (!bumped.written) return { stands: false, why: 'version' };
  const ended = (run: BranchRun) =>
    run.branch === 'main' && run.sha === parent && run.repository === repository && run.status === 'completed';
  if (runs.some((run) => ended(run) && isRed(run))) return { stands: false, why: 'red' };
  const green = runs.find((run) => ended(run) && run.conclusion === 'success');
  return green === undefined ? { stands: false, why: 'unjudged' } : { stands: true, url: green.url };
};

/** The job of `ci` a release's version reaches: the guards hold the version a person reads to the file a release writes. */
export const REACHED = 'guards';

/** Each reason a push runs its jobs, as the run's summary says it. */
const WHY: Readonly<Record<Unstood, string>> = {
  'no-merge': 'its tip is no merge of a head',
  several: 'it brings more than one merge',
  behind: 'the head it merged did not hold main',
  tree: "its tree is not the merged head's",
  red: 'a run judged the merged head red',
  unjudged: 'no run judged the merged head green',
};

/** Each reason a release's head runs every job, as the run's summary says it. */
const WHY_BUMPED: Readonly<Record<Unbumped, string>> = {
  'no-parent': 'its head is not one commit on another',
  files: 'it changes a file a release does not write',
  version: 'it changes more than the version in a file a release writes',
  red: 'a run on main judged the commit under it red',
  unjudged: 'no run on main judged the commit under it green',
};

const SHA = /^(?!0+$)[0-9a-f]{7,64}$/;

/** How long a call of git or GitHub may take, in milliseconds, before it counts as unanswered. */
const LIMIT = 60_000;

/** What `command` prints, whole; throws where it fails or passes `LIMIT`. */
const printed = (command: string, ...args: string[]) =>
  execFileSync(command, args, { encoding: 'utf8', timeout: LIMIT, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

/** What `command` prints, with no space around it. */
const read = (command: string, ...args: string[]) => printed(command, ...args).trim();

/** The parents of the commit `sha`, first to last. */
const parentsOf = (sha: string) => read('git', 'rev-list', '--parents', '-n', '1', sha).split(' ').slice(1);

/** Whether the commit `older` is one `newer` descends from; throws where git cannot say. */
const descends = (newer: string, older: string) => {
  const asked = spawnSync('git', ['merge-base', '--is-ancestor', older, newer], { encoding: 'utf8', timeout: LIMIT });
  if (asked.status !== 0 && asked.status !== 1)
    throw new Error(`git could not say whether ${newer} descends from ${older}: ${asked.stderr}`);
  return asked.status === 0;
};

/** The commit `sha`, which the push moved main to from `before`, as git gives it. */
const landedAt = (sha: string, before: string) => {
  const treeOf = (commit: string) => read('git', 'rev-parse', '--verify', `${commit}^{tree}`);
  const [onto = '', merged, ...others] = parentsOf(sha);
  const head =
    merged === undefined || others.length > 0 ? undefined : { sha: merged, tree: treeOf(merged), holdsOnto: descends(merged, onto) };
  return { tree: treeOf(sha), before, onto, head } satisfies Landed;
};

/** Whether each file a release writes is, at `sha`, the text `parent` has with the version `sha` names written in it. */
const writtenAt = (sha: string, parent: string) => {
  const textAt = (commit: string, file: string) => printed('git', 'show', `${commit}:${file}`);
  const { version } = JSON.parse(textAt(sha, 'package.json')) as { version?: unknown };
  if (typeof version !== 'string' || releaseTag(`v${version}`) !== version) return false;
  return VERSIONED.every((file) => textAt(sha, file) === versioned(file, textAt(parent, file), version));
};

/** The release branch's head `sha` against its parent, as git gives them. */
const bumpedAt = (sha: string) => {
  const [parent, ...rest] = parentsOf(sha);
  if (parent === undefined || rest.length > 0) return { parent: undefined, others: [], written: false } satisfies Bumped;
  const changed = read('git', 'diff', '--name-only', '--no-renames', parent, sha).split('\n').filter(Boolean);
  const others = changed.filter((file) => !VERSIONED.some((each) => each === file));
  return { parent, others, written: others.length === 0 && writtenAt(sha, parent) } satisfies Bumped;
};

/** A run as GitHub lists it, by the fields read here. */
type ListedRun = {
  id: number;
  head_sha: string;
  head_branch: string | null;
  head_repository: { full_name: string } | null;
  status: string;
  conclusion: string | null;
  html_url: string;
};

/** The runs of `ci` for the commit `sha`, as GitHub lists them. */
const runsOf = (sha: string, repository: string) => {
  const answer = read('gh', 'api', `repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`);
  return (JSON.parse(answer) as { workflow_runs: ListedRun[] }).workflow_runs.map((run) => ({
    id: run.id,
    sha: run.head_sha,
    branch: run.head_branch ?? '',
    repository: run.head_repository?.full_name ?? '',
    status: run.status,
    conclusion: run.conclusion,
    url: run.html_url,
  })) satisfies (BranchRun & { id: number })[];
};

/** The id of the run of `runs` whose page is `url`, as GitHub names a run to its API; empty where it lists none by that page. */
const idOf = (runs: ReturnType<typeof runsOf>, url: string) => String(runs.find((run) => run.url === url)?.id ?? '');

/**
 * What the program answers: whether the run stands, the one job of work that runs where it does, the id of the run it stands on, and the
 * summary's line saying so.
 */
type Answer = { stands: boolean; runs: string; run: string; said: string };

/** Whether the push of `sha` stands on the run of the head it merged. */
const pushed = (sha: string, before: string, repository: string) => {
  if (!SHA.test(before)) throw new Error('the push names no BEFORE');
  const landed = landedAt(sha, before);
  const known = landed.head === undefined ? [] : runsOf(landed.head.sha, repository);
  const stand = standOn(landed, known, repository);
  if (!stand.stands) return { stands: false, runs: '', run: '', said: `this push runs its jobs: ${WHY[stand.why]}` } satisfies Answer;
  return {
    stands: true,
    runs: '',
    run: idOf(known, stand.url),
    said: `this push stands on ${landed.head?.sha}, whose tree it has and which [this run](${stand.url}) judged green`,
  } satisfies Answer;
};

/** Whether the release branch's head `sha` stands on main's run of the commit under it. */
const released = (sha: string, repository: string) => {
  const bumped = bumpedAt(sha);
  const known = bumped.parent === undefined ? [] : runsOf(bumped.parent, repository);
  const stand = standOnMain(bumped, known, repository);
  if (!stand.stands)
    return { stands: false, runs: '', run: '', said: `this release runs every job: ${WHY_BUMPED[stand.why]}` } satisfies Answer;
  return {
    stands: true,
    runs: REACHED,
    run: idOf(known, stand.url),
    said: `this release changes the version alone on ${bumped.parent}, which [this run](${stand.url}) on main judged green, and runs ${REACHED}`,
  } satisfies Answer;
};

/** Whether the run `env` describes stands. */
const answerOf = (env: NodeJS.ProcessEnv) => {
  const { GITHUB_EVENT_NAME: event = '', BEFORE: before = '', GITHUB_SHA: sha = '', GITHUB_REPOSITORY: repository = '' } = env;
  if (!SHA.test(sha)) throw new Error('GITHUB_SHA names no commit');
  if (repository === '') throw new Error('GITHUB_REPOSITORY is not set');
  if (event === 'push') return pushed(sha, before, repository);
  if (event === 'workflow_dispatch') return released(sha, repository);
  throw new Error(`GITHUB_EVENT_NAME is '${event}', neither push nor workflow_dispatch`);
};

/** The answer, or `stands: false` with what failed where something cannot be read. */
const answered = (env: NodeJS.ProcessEnv) => {
  try {
    return answerOf(env);
  } catch (error) {
    const failed = (error as Error).message.trim().replace(/\s*\n\s*/g, ' ');
    return {
      stands: false,
      runs: '',
      run: '',
      said: `this run runs its jobs: whether it stands could not be read (${failed})`,
    } satisfies Answer;
  }
};

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { stands, runs, run, said } = answered(process.env);
  const { GITHUB_OUTPUT: output = '', GITHUB_STEP_SUMMARY: summary = '' } = process.env;
  if (output !== '') fs.appendFileSync(output, `stands=${stands}\nruns=${runs}\nrun=${run}\n`);
  if (summary !== '') fs.appendFileSync(summary, `- \`stand\`: ${said}\n`);
  process.stdout.write(`stand: stands=${stands} runs=${runs} run=${run}: ${said}\n`);
}
