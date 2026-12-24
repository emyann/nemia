/**
 * How `ci-watch.ts`, `dispatch.ts` and `pushed.ts` ask GitHub, said once: a call of `gh` in a step's workspace, its answer read as JSON,
 * the refusal of one that could not be read, and the jobs of a workflow run. It imports `exec.ts` alone, beside it: the run
 * freezes the carried folder whole.
 */
import { Refusal, run } from './exec.ts';

/** The refusal where the api or GitHub could not be read, which says nothing of the work: said for the run, and the pass goes on. */
export class Unread extends Refusal {}

/**
 * What `gh` printed for `args` in `cwd`; refuses, naming what was asked, where `gh` fails or is not there.
 * @param cwd The folder `gh` resolves the repository from.
 * @param args The words after `gh`.
 */
export function gh(cwd: string, ...args: string[]) {
  const ran = run('gh', args, cwd);
  if (ran.missing) throw new Unread('no `gh` on the PATH: install it (https://cli.github.com) and run `gh auth login`');
  if (ran.status !== 0) throw new Unread(`\`gh ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/**
 * `text` parsed as JSON; refuses, naming `what`, where it is none.
 * @param what What was read, for the refusal.
 * @param text What the read printed.
 */
export function parsed<T>(what: string, text: string) {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Unread(`cannot read ${what}, which is no JSON: ${text.trim().slice(0, 200)}`);
  }
}

/**
 * Whatever `gh` printed for `args` in `cwd`, a failure included, for a read whose failure is no refusal.
 * @param cwd The folder `gh` resolves the repository from.
 * @param args The words after `gh`.
 */
export const read = (cwd: string, ...args: string[]) => run('gh', args, cwd);

/**
 * `read` parsed as JSON; undefined where it failed or is none.
 * @param cwd The folder `gh` resolves the repository from.
 * @param args The words after `gh`.
 */
export function hinted<T>(cwd: string, ...args: string[]) {
  const ran = read(cwd, ...args);
  try {
    return ran.status === 0 ? (JSON.parse(ran.out) as T) : undefined;
  } catch {
    return undefined;
  }
}

/** A job of a workflow run, as `gh api repos/{owner}/{repo}/actions/runs/<id>/jobs` gives one. */
type Job = { id?: number; name?: string; status?: string; conclusion?: string | null; html_url?: string };

/**
 * The jobs of the workflow run `id`, its latest attempt's; undefined where they cannot be read.
 * @param cwd The folder `gh` resolves the repository from.
 * @param id The workflow run's id.
 */
export const jobsOf = (cwd: string, id: string) =>
  hinted<{ jobs?: Job[] }>(cwd, 'api', `repos/{owner}/{repo}/actions/runs/${id}/jobs`)?.jobs;
