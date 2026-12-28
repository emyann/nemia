/**
 * Whether a push to main stands on a judgement `ci` already gave, so that its jobs do not run again: the push is one merge, of a head
 * that held main and has the merge's own tree, and a run of `.github/workflows/ci.yml` for that head, of this repository, ended green.
 *
 * `standOn` is the decision, pure, and `contracts/stand.contract.ts` proves it. Run as a program from the repository's root,
 * `node tools/guards/stand.ts` reads the pushed commit from git, asks GitHub for the runs of the head it merged, and appends
 * `stands=true` or `stands=false` to the file `GITHUB_OUTPUT` names, and one line to the file `GITHUB_STEP_SUMMARY` names: the head and
 * the run it stands on, or why it does not. It reads:
 *
 * - `BEFORE` and `GITHUB_SHA`: the commit main was at before the push, and the one it is at now;
 * - `GITHUB_REPOSITORY`: this repository, as `owner/name`;
 * - `GH_TOKEN`, which `gh` takes itself: a token that reads the repository's Actions.
 *
 * It fails closed: a sha it is not given, and whatever git or GitHub does not answer, is `stands=false` with what failed, and an exit of 0,
 * so the jobs run as they would without it. It imports Node's built-ins alone, but for the contract's types, which are erased, so its
 * job runs it with no `npm ci`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { JudgedRun, Landed, Stand, StandOn, Unstood } from './contracts/stand.contract.ts';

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

/** Each reason a push runs its jobs, as the run's summary says it. */
const WHY: Readonly<Record<Unstood, string>> = {
  'no-merge': 'its tip is no merge of a head',
  several: 'it brings more than one merge',
  behind: 'the head it merged did not hold main',
  tree: "its tree is not the merged head's",
  red: 'a run judged the merged head red',
  unjudged: 'no run judged the merged head green',
};

const SHA = /^(?!0+$)[0-9a-f]{7,64}$/;

/** How long a call of git or GitHub may take, in milliseconds, before it counts as unanswered. */
const LIMIT = 60_000;

/** What `command` prints; throws where it fails or passes `LIMIT`. */
const read = (command: string, ...args: string[]) =>
  execFileSync(command, args, { encoding: 'utf8', timeout: LIMIT, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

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
  const [onto = '', merged, ...others] = read('git', 'rev-list', '--parents', '-n', '1', sha).split(' ').slice(1);
  const head =
    merged === undefined || others.length > 0 ? undefined : { sha: merged, tree: treeOf(merged), holdsOnto: descends(merged, onto) };
  return { tree: treeOf(sha), before, onto, head } satisfies Landed;
};

/** A run as GitHub lists it, by the fields read here. */
type ListedRun = {
  head_sha: string;
  head_repository: { full_name: string } | null;
  status: string;
  conclusion: string | null;
  html_url: string;
};

/** The runs of `ci` for the head `sha`, as GitHub lists them. */
const runsOf = (sha: string, repository: string) => {
  const answer = read('gh', 'api', `repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`);
  return (JSON.parse(answer) as { workflow_runs: ListedRun[] }).workflow_runs.map((run) => ({
    sha: run.head_sha,
    repository: run.head_repository?.full_name ?? '',
    status: run.status,
    conclusion: run.conclusion,
    url: run.html_url,
  })) satisfies JudgedRun[];
};

/** Whether the push `env` names stands, and the summary's line saying so. */
const answerOf = (env: NodeJS.ProcessEnv) => {
  const { BEFORE: before = '', GITHUB_SHA: sha = '', GITHUB_REPOSITORY: repository = '' } = env;
  if (!SHA.test(before) || !SHA.test(sha)) throw new Error('the push names no BEFORE or no GITHUB_SHA');
  if (repository === '') throw new Error('GITHUB_REPOSITORY is not set');
  const landed = landedAt(sha, before);
  const stand: Stand = standOn(landed, landed.head === undefined ? [] : runsOf(landed.head.sha, repository), repository);
  if (!stand.stands) return { stands: false, said: `this push runs its jobs: ${WHY[stand.why]}` };
  return {
    stands: true,
    said: `this push stands on ${landed.head?.sha}, whose tree it has and which [this run](${stand.url}) judged green`,
  };
};

/** The answer, or `stands: false` with what failed where something cannot be read. */
const answered = (env: NodeJS.ProcessEnv) => {
  try {
    return answerOf(env);
  } catch (error) {
    const failed = (error as Error).message.trim().replace(/\s*\n\s*/g, ' ');
    return { stands: false, said: `this push runs its jobs: whether it stands could not be read (${failed})` };
  }
};

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { stands, said } = answered(process.env);
  const { GITHUB_OUTPUT: output = '', GITHUB_STEP_SUMMARY: summary = '' } = process.env;
  if (output !== '') fs.appendFileSync(output, `stands=${stands}\n`);
  if (summary !== '') fs.appendFileSync(summary, `- \`stand\`: ${said}\n`);
  process.stdout.write(`stand: stands=${stands}: ${said}\n`);
}
