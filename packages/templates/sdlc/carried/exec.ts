/**
 * What `land.ts`, `ci-watch.ts` and the scripts beside them all do to run a command, said once: the refusal they are refused by, a bounded
 * call of `git` or `gh`, a line of the branch's own code run behind the wall, the push of a run's branch, a sleep, and the two reads of
 * `gh` they make the same way. Every git they start, and every git `gh` starts, runs no hook and is told which folder the repository is
 * in, since a session may have written what git would run. Each script keeps beside its own code what it does differently on purpose (its
 * `gh`, how it parses a read, its `origin`, its pull requests). It imports Node's built-ins and `remedies.ts`, beside it, for what mends
 * a refusal: the run freezes the carried folder whole (`$WF_CARRIED_FILES`), so both are beside them wherever they run.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { type Mend, type Why, MENDS } from './remedies.ts';

/** A reason the verb is refused: said on stderr, exit 1, under the script's own tag; with what mends it, where who refuses knows. */
export class Refusal extends Error {
  readonly mend: Mend | undefined;
  constructor(message: string, mend?: Mend) {
    super(message);
    this.mend = mend;
  }
}

/** The refusal where the world could not be read, or a line not be run: said on stderr for the run, and the next pass asks again. */
export class Unread extends Refusal {}

/** The unread of a line `nemia exec` did not run to its end: its program writes it on the condition too, since it may last until mended. */
export class NotRun extends Unread {}

/** How long a call of `git` or `gh` may take, in milliseconds. */
export const BOUND = 120_000;

/** The most bytes a command may print before it is cut off: a test job's whole log runs past `spawnSync`'s default of 1 MiB. */
const OUTPUT_BYTES = 64 * 1024 * 1024;

/** What a command printed: its exit, its streams, and whether there was no such command on the PATH. */
export type Ran = { status: number | null; out: string; err: string; missing: boolean };

/**
 * What git is configured with here, over every file it reads: no hook, no file monitor, and no command that goes on into a repository
 * inside this one, whose configuration may name programs.
 */
const GIT_CONFIG = [
  ['core.hooksPath', '/dev/null'],
  ['core.fsmonitor', 'false'],
  ['submodule.recurse', 'false'],
  ['fetch.recurseSubmodules', 'false'],
] as const;

/** What a `status` or a `diff` of a worktree is given, so it enters no repository inside it. */
export const ENTERS_NONE = '--ignore-submodules=dirty';

/** Whether `dir` is a folder git keeps a repository in. */
const keepsRepository = (dir: string) => ['HEAD', 'objects', 'refs'].every((name) => fs.existsSync(path.join(dir, name)));

/** The folder git keeps the repository in whose top is `dir`, the one its worktrees share; undefined where `dir` is no top. */
function keptAt(dir: string) {
  const at = path.join(dir, '.git');
  const found = fs.statSync(at, { throwIfNoEntry: false });
  if (found?.isDirectory() && keepsRepository(at)) return at;
  if (!found?.isFile()) return keepsRepository(dir) ? dir : undefined;
  const named = /^gitdir: (.+)$/m.exec(fs.readFileSync(at, 'utf8'))?.[1];
  if (named === undefined) return undefined;
  const own = path.resolve(dir, named);
  const shared = path.dirname(path.dirname(own));
  return path.basename(path.dirname(own)) === 'worktrees' && keepsRepository(shared) ? shared : own;
}

/** The folder git keeps the repository of `cwd` in, the one its worktrees share, found as git finds it; undefined where there is none. */
function sharedOf(cwd: string) {
  for (let at = path.resolve(cwd); ; at = path.dirname(at)) {
    const kept = keptAt(at);
    if (kept !== undefined || path.dirname(at) === at) return kept;
  }
}

/** The folder `args` have git work in from `cwd`: each `-C` they open with, in turn. */
function workedIn(args: readonly string[], cwd: string) {
  let at = cwd;
  for (let i = 0; args[i] === '-C'; i += 2) at = path.resolve(at, args[i + 1] ?? '.');
  return at;
}

/**
 * The environment of a git, or of a `gh` that starts one, working in `cwd`: this process's, what it already configures git with kept and
 * `GIT_CONFIG` after it. Refuses, naming the file, where the repository's shared folder was given a `commondir`, which git makes in none:
 * git would read its configuration in the folder it names.
 */
function gitEnv(cwd: string) {
  const shared = sharedOf(cwd);
  const planted = shared && path.join(shared, 'commondir');
  if (planted && fs.lstatSync(planted, { throwIfNoEntry: false }))
    throw new Refusal(
      `${planted} is there, which sends git to another folder for its configuration, and git makes no such file: a session may have left ` +
        'it. No git is run there: read what it names, remove it, and the next pass goes on.',
    );
  const from = Number(process.env.GIT_CONFIG_COUNT) || 0;
  const pairs = GIT_CONFIG.flatMap(([key, value], i) => [
    [`GIT_CONFIG_KEY_${from + i}`, key],
    [`GIT_CONFIG_VALUE_${from + i}`, value],
  ]);
  return {
    ...process.env,
    ...(shared && !keepsRepository(cwd) ? { GIT_COMMON_DIR: shared } : {}),
    ...Object.fromEntries(pairs),
    GIT_CONFIG_COUNT: String(from + GIT_CONFIG.length),
  };
}

/**
 * Run `cmd` with `args`, bounded in time and in what it prints, reading nothing from stdin, in `cwd` where one is given; git and `gh` in
 * the environment `gitEnv` gives, which may refuse.
 */
export function run(cmd: string, args: string[], cwd?: string, timeout = BOUND) {
  const env = cmd === 'git' || cmd === 'gh' ? gitEnv(workedIn(args, cwd ?? process.cwd())) : process.env;
  const r = spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout,
    maxBuffer: OUTPUT_BYTES,
    cwd,
    env,
  });
  const missing = r.error !== undefined && 'code' in r.error && r.error.code === 'ENOENT';
  return { status: r.status, out: r.stdout ?? '', err: (r.stderr ?? '').trim() || (r.error?.message ?? ''), missing };
}

/** How long a line may wait for the machine's room before its caller is told that it waits, then once it was, in seconds. */
const START_SECONDS = 10;
const HELD_SECONDS = 600;

/** How long past its two bounds `nemia exec` is given to end by itself, in seconds, so the server has settled the line's task first. */
const SETTLE_SECONDS = 60;

/**
 * What `nemia exec` exits with where the line did not run to its end, where it ran past its time, and where it was not started in its,
 * which its own words say too.
 */
const NOT_RUN = 125;
const PAST_ITS_TIME = 124;
const NOT_ADMITTED = 75;
const OWN_WORDS = 'nemia exec: ';

/** Whether `nemia exec` said the line was not started: by its own words alone, which no line that failed with that code prints. */
const notAdmitted = (ran: Ran) => ran.status === NOT_ADMITTED && ran.out === '' && ran.err.startsWith(OWN_WORDS);

/** What a caller of `walled` gives besides the line. */
type Room = {
  /** The memory the line asks of the machine, a Kubernetes quantity; what a check asks by default where it is empty or not given. */
  readonly memory?: string;
  /** The factory's setting that holds `memory`, which a line that was not run names. */
  readonly setting?: string;
  /** Told, once, that the line waits for the machine's room, in Nemia's words, before it is waited on for longer. */
  readonly held?: (words: string) => void;
};

/**
 * A line of the factory's that runs what a run's branch holds (an install, a refresh, a check), run in `folder` behind the wall by
 * `nemia exec` and never by this program, which has the machine's sign-in: what it printed, and its exit, null where it ran past its
 * time. Nemia starts it ahead of every session that waits. Where the machine has no room for it at once, `held` is told and it is asked
 * again, for longer. An unread where it was not started then either, and `NotRun` where it was not run or not to its end, so nobody takes
 * that for the line's word: its task is settled by then, so nothing of it writes the folder after.
 * @param id The run whose branch the folder holds.
 * @param folder The run's worktree, or the repository's checkout, the line runs at the root of.
 * @param line The line, for `sh -c`.
 * @param secs How many seconds it may run.
 * @param room What it asks of the machine, and who is told that it waits for it.
 */
export function walled(id: string, folder: string, line: string, secs: number, room: Room = {}) {
  const bound = Math.max(1, Math.ceil(secs));
  const asks = room.memory ? ['--memory-request', room.memory] : [];
  const startedIn = (start: number) => {
    const args = ['exec', id, '--workdir', folder, '--timeout', String(bound), '--start-timeout', String(start), ...asks, line];
    return run('nemia', args, undefined, (start + bound + SETTLE_SECONDS) * 1000);
  };
  let ran = startedIn(START_SECONDS);
  if (notAdmitted(ran)) {
    room.held?.(ran.err.slice(OWN_WORDS.length));
    ran = startedIn(HELD_SECONDS);
  }
  const asking = room.memory && room.setting ? `, asking ${room.memory} (${room.setting})` : '';
  const why = `\`${line}\` was not run to its end in ${folder}${asking}, so the next pass asks again: ${ran.err}`;
  if (notAdmitted(ran)) throw new Unread(why);
  if (ran.status === null || ran.status === NOT_RUN) throw new NotRun(why);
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
 * repository's settings ask. It runs no git hook, as no git here does (`run`).
 * @param cwd The folder of the repository, or of a worktree of it.
 * @param commit The commit to push, by its hash.
 * @param branch The run's branch, the one ref written.
 */
export const pushTo = (cwd: string, commit: string, branch: string) =>
  run('git', ['push', '--no-follow-tags', '--no-recurse-submodules', 'origin', `${commit}:refs/heads/${branch}`], cwd);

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

/**
 * Why nothing is asked of GitHub where there is no `gh`, and what mends it.
 * @param act The script's act that GitHub's CLI does, which the words name.
 */
export const noGh = (act: string) => ({ why: `no \`gh\` on the PATH, and ${act} is GitHub's CLI's`, mend: MENDS.noGh() }) satisfies Why;

/**
 * Whether `gh` can act here: undefined where it is on the PATH and `gh auth status` passes, else why it cannot and what mends it.
 * @param act What `gh` is needed for, which the words name where there is none.
 * @param cwd The folder it is asked in.
 */
export function unauthed(act: string, cwd: string) {
  const status = run('gh', ['auth', 'status'], cwd);
  if (status.missing) return noGh(act);
  if (status.status === 0) return undefined;
  return { why: `\`gh\` is not signed in here. It said: ${status.err}`, mend: MENDS.signedOut() } satisfies Why;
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
