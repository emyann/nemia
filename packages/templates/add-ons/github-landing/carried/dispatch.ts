/**
 * A workflow run GitHub queued at a head and never started, told and freed: `ci-watch.ts` asks whether one stands past its bound
 * (`stuckIn`) and dispatches its workflow once on the branch (`dispatchStuck`). It imports `github.ts` alone, beside it: the run freezes
 * the carried folder whole.
 */
import { hinted, jobsOf, read } from './github.ts';

/**
 * A workflow run of a commit, as `gh run list --commit <sha> --json databaseId,workflowName,status,event,createdAt` gives one.
 */
type Listed = { databaseId?: number; workflowName?: string; status?: string; event?: string; createdAt?: string };

/**
 * The workflow runs of the commit `sha`; undefined where they cannot be read.
 * @param cwd The folder `gh` resolves the repository from.
 * @param sha The commit.
 */
export const runsAt = (cwd: string, sha: string) =>
  hinted<Listed[]>(cwd, 'run', 'list', '--commit', sha, '--json', 'databaseId,workflowName,status,event,createdAt');

/**
 * Whether a workflow run of `runs` was queued past the stuck bound and never started, with no run of the head dispatched already: a
 * run GitHub creates during an incident of its Actions can stay `queued` with no job for good.
 * @param runs The head's workflow runs, undefined where they could not be read.
 * @param bound How many seconds a run may stay queued.
 */
export const stuckIn = (runs: readonly Listed[] | undefined, bound: number) =>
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
 * requires. Answers the words for the step's note, and the state they are written with: `Stuck` where a
 * run was not dispatched, which is not asked again, else `Dispatched` where one was, else `Queued`.
 * @param cwd The folder `gh` resolves the repository from.
 * @param sha The head.
 * @param branch The run's result branch.
 */
export function dispatchStuck(cwd: string, sha: string, branch: string) {
  const lines: string[] = [];
  const reached = { refused: false, dispatched: false };
  const handled = new Set<string>();
  for (const r of runsAt(cwd, sha) ?? []) {
    const name = r.workflowName ?? '';
    if ((r.status ?? '').toLowerCase() !== 'queued' || r.event === 'workflow_dispatch' || r.databaseId === undefined || handled.has(name))
      continue;
    const id = String(r.databaseId);
    const jobs = jobsOf(cwd, id);
    if (!jobs) {
      reached.refused = true;
      lines.push(`  not dispatched: run ${id} of ${name} is queued, and its jobs could not be read`);
      continue;
    }
    if (jobs.some((job) => (job.status ?? '').toLowerCase() !== 'queued')) continue;
    handled.add(name);
    const file = fileOf(cwd, id) ?? name;
    const command = `gh workflow run ${file} --ref ${branch}`;
    if (read(cwd, 'workflow', 'run', file, '--ref', branch).status === 0) {
      reached.dispatched = true;
      lines.push(`  dispatched ${name} once (\`${command}\`): its run ${id} on this head was queued with no job started`);
      continue;
    }
    const yaml = read(cwd, 'workflow', 'view', file, '--yaml', '--ref', branch);
    const inputs = yaml.status === 0 ? requiredInputs(yaml.out) : [];
    reached.refused = true;
    lines.push(
      `  not dispatched: run ${id} of ${name} is queued with no job started, which no re-run or cancel frees, and \`${command}\` failed.`,
      `  Dispatch it on the branch yourself, giving the workflow a \`workflow_dispatch\` trigger first where it has none:`,
      `  ${[command, ...inputs.map((input) => `-f ${input}=<value>`)].join(' ')}`,
    );
  }
  const state = reached.refused ? ('Stuck' as const) : reached.dispatched ? ('Dispatched' as const) : ('Queued' as const);
  return { lines, state };
}
