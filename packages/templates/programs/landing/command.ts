/**
 * What the hooks of the landing's programs do to run a command, said once: the refusal they are refused by, a bounded call of `git` or `gh`
 * that holds no other hook up, a line of the branch's own code run behind the wall, and the two reads of `gh` they make the same way. Every
 * git started here, and every git `gh` starts, runs no hook and is told which folder the repository is in, since a session may have written
 * what git would run. And no git that writes is started here where a link stands in the folders it writes (`links.ts`), since a session may
 * have left it; it writes behind the machine's wall (`wall.ts`), since one may still. Where a command runs, and what ends it, is
 * `here.ts`'s.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { NemiaError } from '@nemia/sdk';
import { here, stateFolder } from './here.ts';
import { type GitFolders, linkedIn } from './links.ts';
import { type Mend, type Why, MENDS } from './remedies.ts';
import { type Stray, strayRemote } from './strays.ts';
import { startOf, type Topped, wallSaid } from './wall.ts';

/** A reason the verb is refused, with what mends it, where who refuses knows. */
export class Refusal extends Error {
  readonly mend: Mend | undefined;
  constructor(message: string, mend?: Mend) {
    super(message);
    this.mend = mend;
  }
}

/** The refusal where the world could not be read, or a line not be run: said on stderr for the run, and the hook is asked again. */
export class Unread extends Refusal {}

/** The refusal of a git that writes, over a link or a closed folder in the ones it would write: it goes on by itself once mended. */
export class LinkLeft extends Refusal {}

/**
 * What a refusal says where no fix is written beside it: why, then what mends it where who refused knows.
 * @param refusal The refusal.
 */
export const saidWhole = ({ message, mend }: Refusal) => (mend === undefined ? message : `${message} ${mend.hint}`);

/** The unread of a line Nemia did not run to its end: its program writes it on the condition too, since it may last until mended. */
export class NotRun extends Unread {}

/** How long a call of `git` or `gh` may take, in milliseconds. */
const BOUND = 120_000;

/** The most bytes a command may print before it is cut off: a test job's whole log is some tens of MiB. */
const OUTPUT_BYTES = 64 * 1024 * 1024;

/** What a command printed: its exit, its streams, and whether there was no such command on the PATH. */
export type Ran = { status: number | null; out: string; err: string; missing: boolean };

/**
 * What git is configured with here, over every file it reads: no hook, no file monitor, no command that goes on into a repository
 * inside this one, whose configuration may name programs, and no packing of refs when it tidies up: that replaces `packed-refs`, which on
 * Linux a session at work, given it to read, could then write. Newer git packs them as a task of `git maintenance`, by a key of its own.
 */
const GIT_CONFIG = [
  ['core.hooksPath', '/dev/null'],
  ['core.fsmonitor', 'false'],
  ['submodule.recurse', 'false'],
  ['fetch.recurseSubmodules', 'false'],
  ['gc.packRefs', 'false'],
  ['maintenance.pack-refs.enabled', 'false'],
] as const;

/** What a `status` or a `diff` of a worktree is given, so it enters no repository inside it. */
export const ENTERS_NONE = '--ignore-submodules=dirty';

/** Whether `dir` is a folder git keeps a repository in. */
const keepsRepository = (dir: string) => ['HEAD', 'objects', 'refs'].every((name) => fs.existsSync(path.join(dir, name)));

/** The folders of a repository in no worktree, which are one. */
const asOne = (dir: string) => ({ shared: dir, own: dir }) satisfies GitFolders;

/** The folders git keeps the repository in whose top is `dir`: its own, and the one its worktrees share; undefined where it is none. */
function keptAt(dir: string) {
  const at = path.join(dir, '.git');
  const found = fs.statSync(at, { throwIfNoEntry: false });
  if (found?.isDirectory() && keepsRepository(at)) return { ...asOne(at), top: dir };
  if (!found?.isFile()) return keepsRepository(dir) ? { ...asOne(dir), top: null } : undefined;
  const named = /^gitdir: (.+)$/m.exec(fs.readFileSync(at, 'utf8'))?.[1];
  if (named === undefined) return undefined;
  const own = path.resolve(dir, named);
  const shared = path.dirname(path.dirname(own));
  const linked = path.basename(path.dirname(own)) === 'worktrees' && keepsRepository(shared);
  return { ...(linked ? { shared, own } : asOne(own)), top: dir };
}

/** The folders git keeps the repository of `cwd` in, found as git finds them; undefined where there is none. */
function keptFor(cwd: string) {
  for (let at = path.resolve(cwd); ; at = path.dirname(at)) {
    const kept = keptAt(at);
    if (kept !== undefined || path.dirname(at) === at) return kept;
  }
}

/**
 * The folder git keeps the repository of `cwd` in, the one its worktrees share; undefined where there is none.
 * @param cwd A folder of the repository, or of a worktree of it.
 */
export const sharedOf = (cwd: string) => keptFor(cwd)?.shared;

/**
 * The folder git works from in `cwd`: the top of the worktree, or a bare repository.
 * @param cwd A folder of the repository, or of a worktree of it.
 */
export const topOf = (cwd: string) => {
  const kept = keptFor(cwd);
  return kept?.top ?? kept?.shared ?? cwd;
};

/** The folder `args` have git work in from `cwd`: each `-C` they open with, in turn. */
function workedIn(args: readonly string[], cwd: string) {
  let at = cwd;
  for (let i = 0; args[i] === '-C'; i += 2) at = path.resolve(at, args[i + 1] ?? '.');
  return at;
}

/**
 * The environment of `cmd` given `args`, a git, or a `gh` that starts one, working over the repository `kept` from `cwd`: this process's,
 * what it already configures git with kept and `GIT_CONFIG` after it, and no optional lock, since `status` would else write the index.
 * Refuses, naming the file, where the repository's shared folder was given a `commondir`, which git makes in none: git would read its
 * configuration in the folder it names. Refuses a git that writes where a link stands in the folders it writes; a `gh` only has git read.
 */
async function gitEnv(cmd: 'git' | 'gh', args: readonly string[], cwd: string, kept: Topped | undefined) {
  const shared = kept?.shared;
  const planted = shared && path.join(shared, 'commondir');
  if (planted && fs.lstatSync(planted, { throwIfNoEntry: false }))
    throw new Refusal(
      `${planted} is there, which sends git to another folder for its configuration, and git makes no such file: a session may have left ` +
        'it. No git is run there: read what it names, remove it, and the landing goes on.',
    );
  if (cmd === 'git' && kept) await refuseLinkedIn(kept, args);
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
    GIT_OPTIONAL_LOCKS: '0',
  };
}

/** Refuses the git given `args` over `kept` where a link, or a folder that could not be listed, stops it, naming it and what mends it. */
async function refuseLinkedIn(kept: GitFolders, args: readonly string[]) {
  const linked = await linkedIn(kept, args);
  if (linked === undefined) return;
  const { file, is } = linked;
  if (is === 'unlisted')
    throw new LinkLeft(
      `${file} could not be listed, so git might write through a link in it. A session may have closed it. Nothing is written there.`,
      MENDS.unlisted(file),
    );
  throw new LinkLeft(
    `${file} is a link to ${JSON.stringify(fs.readlinkSync(file))}, and git would write there in its place. A session may have left it. Nothing is written there.`,
    is === 'head' ? MENDS.linkedHead(file) : MENDS.linked(file),
  );
}

/**
 * Refuses the git given `args` over the repository of `cwd` where a link stops it, as each git that writes is before it starts: asked once
 * more after one failed, since a session may have put the link there while it ran.
 * @param cwd A folder of the repository, or of a worktree of it.
 * @param args Its arguments.
 */
export async function refuseLinked(cwd: string, args: readonly string[]) {
  const kept = keptFor(cwd);
  if (kept) await refuseLinkedIn(kept, args);
}

/**
 * How many commands of git and `gh` run at once for one factory, so many runs side by side do not start as many processes, and those of
 * a factory that hang hold up no other's.
 */
const SEATS = 8;

/** The seats of each factory that has a command at work. */
const held = new Map<string, { free: number; readonly waiting: (() => void)[] }>();

/** Does `work` once one of the factory's seats is free, which it holds until it ends. */
const seated = async <T>(factory: string, work: () => Promise<T>) => {
  const seats = held.get(factory) ?? { free: SEATS, waiting: [] };
  held.set(factory, seats);
  if (seats.free > 0) seats.free -= 1;
  else await new Promise<void>((resolve) => seats.waiting.push(resolve));
  try {
    return await work();
  } finally {
    const next = seats.waiting.shift();
    if (next === undefined) seats.free += 1;
    else next();
    if (seats.free === SEATS) held.delete(factory);
  }
};

/** How long a command told to stop has to end, a git to take its locks away, before it is killed, in milliseconds. */
const STOP_GRACE_MS = 5_000;

/** `sent` sent to every process of the group `leader` leads; one that has ended is passed over. */
function signalled(leader: number | undefined, sent: NodeJS.Signals) {
  if (leader === undefined) return;
  try {
    process.kill(-leader, sent);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err;
  }
}

/**
 * `cmd` started and followed to its end, ended by its time, by the program's stop, or by what it prints past the bound. It leads a process
 * group of its own, which is told to stop as a whole and killed after a grace: a signal to the wall's program alone leaves the git in it at
 * work, its lock held.
 */
const spawned = (cmd: string, args: readonly string[], cwd: string, timeout: number, env: NodeJS.ProcessEnv, signal: AbortSignal) =>
  new Promise<Ran>((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd, env, detached: true });
    const ends = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
    let killed: NodeJS.Timeout | undefined;
    const stop = (why: Error) => {
      failed ??= why;
      if (killed !== undefined) return;
      killed = setTimeout(() => signalled(child.pid, 'SIGKILL'), STOP_GRACE_MS);
      signalled(child.pid, 'SIGTERM');
    };
    const ended = () => stop(ends.reason as Error);
    const said = { stdout: [] as Buffer[], stderr: [] as Buffer[] };
    let bytes = 0;
    let failed: NodeJS.ErrnoException | undefined;
    for (const name of ['stdout', 'stderr'] as const)
      child[name].on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes <= OUTPUT_BYTES) return void said[name].push(chunk);
        stop(new Error(`it printed more than ${OUTPUT_BYTES / 1024 / 1024} MiB`));
      });
    if (ends.aborted) ended();
    else ends.addEventListener('abort', ended, { once: true });
    child.on('error', (err: NodeJS.ErrnoException) => (failed ??= err));
    child.on('close', (code) => {
      ends.removeEventListener('abort', ended);
      clearTimeout(killed);
      resolve({
        status: failed === undefined ? code : null,
        out: Buffer.concat(said.stdout).toString('utf8'),
        err: Buffer.concat(said.stderr).toString('utf8').trim() || (failed?.message ?? ''),
        missing: failed?.code === 'ENOENT',
      });
    });
  });

/**
 * Runs git or `gh` with `args`, bounded in time and in what it prints, reading nothing from stdin, in the environment `gitEnv` gives,
 * which may refuse; a git that writes behind the wall (`startOf`). It waits for a seat, and holds no other hook up while it runs.
 * @param cmd Which of the two.
 * @param args Its arguments.
 * @param cwd The folder it runs in, where it is not the hook's.
 * @param aside The repository aside a git works in, where it works in one, by its folder.
 */
export const run = async (cmd: 'git' | 'gh', args: readonly string[], cwd = here().cwd, aside?: string) => {
  const { signal, factory } = here();
  return seated(factory, async () => {
    const worksIn = workedIn(args, cwd);
    const kept = aside === undefined ? keptFor(worksIn) : undefined;
    const env = await gitEnv(cmd, args, worksIn, kept);
    if (aside !== undefined) return await spawned(cmd, args, cwd, BOUND, { ...env, GIT_DIR: aside }, signal);
    if (cmd === 'gh') return await spawned(cmd, args, cwd, BOUND, env, signal);
    const state = stateFolder();
    const start = await startOf(args, cwd, worksIn, kept, state);
    if (!start.walled) return await spawned(cmd, args, cwd, BOUND, env, signal);
    const ran = await spawned(start.cmd, start.args, cwd, BOUND, { ...env, TMPDIR: state }, signal);
    return ran.status === 0 ? ran : { ...ran, err: wallSaid(ran.err) };
  });
};

/**
 * Has gpg's key agent started, outside the wall, where the person has a commit in `cwd` signed with gpg or gpgsm: before each command that
 * commits, since gpg behind the wall cannot start one. Where it does not start, git is asked all the same, and says why it cannot sign.
 * @param cwd The folder the commit is made in.
 */
export async function agentStarted(cwd: string) {
  const config = async (...args: string[]) => (await run('git', ['config', ...args], cwd)).out.trim();
  if ((await config('--type=bool', '--get', 'commit.gpgSign')) !== 'true' || (await config('--get', 'gpg.format')) === 'ssh') return;
  await spawned('gpgconf', ['--launch', 'gpg-agent'], cwd, BOUND, process.env, here().signal);
}

/** How long a line may wait for the machine's room before its caller is told that it waits, then once it was, in seconds. */
const START_SECONDS = 10;
const HELD_SECONDS = 600;

/** What a caller of `walled` gives besides the line. */
type Room = {
  /** The memory the line asks of the machine, a Kubernetes quantity; what a check asks by default where it is empty or not given. */
  readonly memory?: string;
  /** The factory's setting that holds `memory`, which a line that was not run names. */
  readonly setting?: string;
  /** Told, once, that the line waits for the machine's room, in Nemia's words, before it is waited on for longer. */
  readonly held?: (words: string) => Promise<void>;
};

/**
 * A line of the factory's that runs what a run's branch holds (an install, a refresh, a check), run in `folder` behind the wall by Nemia
 * and never by this program, which has the machine's sign-in: what it printed, and its exit, null where it ran past its time. Nemia
 * starts it ahead of every session that waits. Where the machine has no room for it at once, `held` is told and it is asked again, for
 * longer. An unread where it was not started then either, and `NotRun` where it was not run or not to its end, so nobody takes that for
 * the line's word: its task is settled by then, so nothing of it writes the folder after.
 * @param id The run whose branch the folder holds.
 * @param folder The run's worktree, or the repository's checkout, the line runs at the root of.
 * @param line The line, for `sh -c`.
 * @param secs How many seconds it may run.
 * @param room What it asks of the machine, and who is told that it waits for it.
 */
export async function walled(id: string, folder: string, line: string, secs: number, room: Room = {}) {
  const { nemia } = here();
  const asking = room.memory && room.setting ? `, asking ${room.memory} (${room.setting})` : '';
  const why = (said: string) => `\`${line}\` was not run to its end in ${folder}${asking}, so it is asked again: ${said}`;
  const startedIn = async (startTimeoutSeconds: number) => {
    try {
      return await nemia.exec(id, line, {
        workdir: folder,
        timeoutSeconds: Math.max(1, Math.ceil(secs)),
        startTimeoutSeconds,
        ...(room.memory ? { memoryRequest: room.memory } : {}),
      });
    } catch (err) {
      if (!(err instanceof NemiaError)) throw err;
      throw err.code === 0 ? new Unread(why(err.message)) : new NotRun(why(err.message));
    }
  };
  let ended = await startedIn(START_SECONDS);
  if (ended.reason === 'NotAdmitted') {
    await room.held?.(ended.message ?? 'waits for room on the machine');
    ended = await startedIn(HELD_SECONDS);
  }
  const said = ended.message ?? `it ended ${ended.reason}`;
  if (ended.reason === 'NotAdmitted') throw new Unread(why(said));
  if (ended.reason !== 'Exited' && ended.reason !== 'DeadlineExceeded') throw new NotRun(why(said));
  const status = ended.reason === 'Exited' ? ended.exitCode : null;
  return { status, out: ended.stdout, err: ended.stderr.trim(), missing: false } satisfies Ran;
}

/**
 * What git printed, trimmed; refuses, saying what could not be told, when git fails.
 * @param what What it is asked for, for the refusal's words.
 * @param args Its arguments.
 */
export async function git(what: string, ...args: string[]) {
  const ran = await run('git', args);
  if (ran.status !== 0) throw new Refusal(`cannot tell ${what}, since \`git ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/**
 * Refuses the ref `stray`, naming its file, where there is one: git would write what it leads to in its place.
 * @param stray The ref, or undefined where none strays.
 * @param act What is not done for it, which the words open with.
 * @param mend What puts it right, which is not the same for a remote's ref, a branch and a worktree's `HEAD`.
 */
export function refuseStray(stray: Stray | undefined, act: string, mend: (stray: Stray) => Mend) {
  if (stray === undefined) return;
  throw new Refusal(
    `${act}: ${stray.file} leads to ${stray.to}, and git would write there in its place. A session may have left it.`,
    mend(stray),
  );
}

/**
 * Refuses a repository with a ref outside its branches that leads to one, which a fetch or a push would write through.
 * @param cwd A folder of the repository, or of a worktree of it.
 * @param act What is not done for it, which the words open with.
 */
export const refuseStrayRemote = (cwd: string, act: string) => {
  const shared = sharedOf(cwd);
  if (shared !== undefined) refuseStray(strayRemote(shared), act, ({ file }) => MENDS.stray(file));
};

/**
 * The number of seconds `name` holds, or `fallback` where it holds no number.
 * @param name A variable of the environment.
 * @param fallback The seconds where it says none.
 */
export function seconds(name: string, fallback: number) {
  const said = Number(process.env[name]);
  return Number.isFinite(said) && said >= 0 ? said : fallback;
}

/**
 * Why nothing is asked of GitHub where there is no `gh`, and what mends it.
 * @param act The script's act that GitHub's CLI does, which the words name.
 */
const noGh = (act: string) => ({ why: `no \`gh\` on the PATH, and ${act} is GitHub's CLI's`, mend: MENDS.noGh() }) satisfies Why;

/**
 * Whether `gh` can act here: undefined where it is on the PATH and `gh auth status` passes, else why it cannot and what mends it.
 * @param act What `gh` is needed for, which the words name where there is none.
 * @param cwd The folder it is asked in.
 */
export async function unauthed(act: string, cwd: string) {
  const status = await run('gh', ['auth', 'status'], cwd);
  if (status.missing) return noGh(act);
  if (status.status === 0) return undefined;
  return { why: `\`gh\` is not signed in here. It said: ${status.err}`, mend: MENDS.signedOut() } satisfies Why;
}

/**
 * The remote's default branch, which a run's pull request is based on and which the checkout lands on. Refuses where GitHub names none.
 * @param of What it is the base of, for the refusal's words.
 * @param ask The caller's own `gh`.
 */
export async function base(of: string, ask: (...args: string[]) => Promise<string>) {
  const said = await ask('repo', 'view', '--json', 'defaultBranchRef');
  let name: string | undefined;
  try {
    name = (JSON.parse(said) as { defaultBranchRef?: { name?: string } }).defaultBranchRef?.name;
  } catch {
    name = undefined;
  }
  if (!name) throw new Refusal(`\`gh repo view --json defaultBranchRef\` named no default branch: the base of ${of} is unknown`);
  return name;
}
