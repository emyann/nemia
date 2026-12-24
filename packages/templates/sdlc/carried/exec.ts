/**
 * What `land.ts`, `ci-watch.ts` and the scripts beside them all do to run a command, said once: the refusal they are refused by, a bounded
 * call of `git` or `gh`, a line of the branch's own code run behind the wall, the push of a run's branch, a sleep, and the two reads of
 * `gh` they make the same way. Each script keeps beside its own code what it does differently on purpose (its `gh`, how it parses a read,
 * its `origin`, its pull requests). It imports `node:child_process` alone: the run freezes the carried folder whole
 * (`$WF_CARRIED_FILES`), so it is beside them wherever they run.
 */
import { spawnSync } from 'node:child_process';

/** A reason the verb is refused: said on stderr, exit 1, under the script's own tag. */
export class Refusal extends Error {}

/** The refusal where the world could not be read, or a line not be run: said on stderr for the run, and the next pass asks again. */
export class Unread extends Refusal {}

/** How long a call of `git` or `gh` may take, in milliseconds. */
export const BOUND = 120_000;

/** The most bytes a command may print before it is cut off: a test job's whole log runs past `spawnSync`'s default of 1 MiB. */
const OUTPUT_BYTES = 64 * 1024 * 1024;

/** What a command printed: its exit, its streams, and whether there was no such command on the PATH. */
export type Ran = { status: number | null; out: string; err: string; missing: boolean };

/** Run `cmd` with `args`, bounded in time and in what it prints, reading nothing from stdin, in `cwd` where one is given. */
export function run(cmd: string, args: string[], cwd?: string, timeout = BOUND) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, maxBuffer: OUTPUT_BYTES, cwd });
  const missing = r.error !== undefined && 'code' in r.error && r.error.code === 'ENOENT';
  return { status: r.status, out: r.stdout ?? '', err: (r.stderr ?? '').trim() || (r.error?.message ?? ''), missing };
}

/** How long a line may wait for its turn on the machine before it starts, in seconds, past the time it may run. */
const QUEUE_SECONDS = 600;

/** What `nemia exec` exits with where the line did not run to its end, and where it ran past its time. */
const NOT_RUN = 125;
const PAST_ITS_TIME = 124;

/**
 * A line of the factory's that runs what a run's branch holds (an install, a refresh, a check), run in `folder` behind the wall by
 * `nemia exec` and never by this program, which has the machine's sign-in: what it printed, and its exit, null where it ran past its
 * time. An unread where it was not run or not to its end, so nobody takes that for the line's word.
 * @param id The run whose branch the folder holds.
 * @param folder The run's worktree, or the repository's checkout, the line runs at the root of.
 * @param line The line, for `sh -c`.
 * @param secs How many seconds it may run.
 */
export function walled(id: string, folder: string, line: string, secs: number) {
  const bound = Math.max(1, Math.ceil(secs));
  const args = ['exec', id, '--workdir', folder, '--timeout', String(bound), line];
  const ran = run('nemia', args, undefined, (bound + QUEUE_SECONDS) * 1000);
  if (ran.status === null || ran.status === NOT_RUN)
    throw new Unread(`\`${line}\` was not run to its end in ${folder}, so the next pass asks again: ${ran.err}`);
  return ran.status === PAST_ITS_TIME ? { ...ran, status: null } : ran;
}

/** What git printed for `args`, trimmed; refuses, saying what could not be told, when git fails. */
export function git(what: string, ...args: string[]) {
  const ran = run('git', args);
  if (ran.status !== 0) throw new Refusal(`cannot tell ${what}, since \`git ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/**
 * The commit `commit` pushed to `branch` of `origin`, never forced: that branch alone, no tag and no submodule with it whatever the
 * repository's settings ask. It runs no git hook, since the program that pushes has the machine's sign-in and a session may have written
 * one in the worktree, or named a folder of them in its configuration (`core.hooksPath`).
 * @param cwd The folder of the repository, or of a worktree of it.
 * @param commit The commit to push, by its hash.
 * @param branch The run's branch, the one ref written.
 */
export const pushTo = (cwd: string, commit: string, branch: string) =>
  run(
    'git',
    ['-c', 'core.hooksPath=/dev/null', 'push', '--no-follow-tags', '--no-recurse-submodules', 'origin', `${commit}:refs/heads/${branch}`],
    cwd,
  );

/** The number of seconds `name` holds, or `fallback` where it holds no number. */
export function seconds(name: string, fallback: number) {
  const said = Number(process.env[name]);
  return Number.isFinite(said) && said >= 0 ? said : fallback;
}

/** Sleep `secs` seconds, the thread held, so a loop is one process and no timer outlives it. */
export function sleep(secs: number) {
  if (secs <= 0) return;
  const held = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(held, 0, 0, secs * 1000);
}

/** The refusal where there is no `gh`, `act` the script's act that GitHub's CLI does: what a person types to have it. */
export const noGh = (act: string) =>
  `no \`gh\` on the PATH, and ${act} is GitHub's CLI's. Install it (https://cli.github.com) and run \`gh auth login\``;

/**
 * Whether `gh` can act here: undefined where it is on the PATH and `gh auth status` passes, else the words that say what a person types.
 * @param act What `gh` is needed for, which the words name where there is none.
 * @param cwd The folder it is asked in.
 */
export function unauthed(act: string, cwd: string) {
  const status = run('gh', ['auth', 'status'], cwd);
  if (status.missing) return noGh(act);
  return status.status === 0 ? undefined : `\`gh\` is not authenticated here: run \`gh auth login\`. It said: ${status.err}`;
}

/**
 * The remote's default branch, which a run's pull request is based on and which the checkout lands on, read through `ask`, the script's
 * own `gh`; `of` names what it is the base of, for the refusal where GitHub names none.
 */
export function base(of: string, ask: (...args: string[]) => string) {
  const said = ask('repo', 'view', '--json', 'defaultBranchRef');
  let name: string | undefined;
  try {
    name = (JSON.parse(said) as { defaultBranchRef?: { name?: string } }).defaultBranchRef?.name;
  } catch {
    name = undefined;
  }
  if (!name) throw new Refusal(`\`gh repo view --json defaultBranchRef\` named no default branch: the base of ${of} is unknown`);
  return name;
}
