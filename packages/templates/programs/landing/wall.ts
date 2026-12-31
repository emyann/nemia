/**
 * The wall a git here writes behind. `links.ts` looks for a link in the folders git writes before it starts, and a session at work can put
 * one there just after. So a git that writes the repository starts behind a wall the machine holds while it runs: bubblewrap on Linux,
 * Seatbelt on macOS. All of the disk is read there and the network is open, so the person's configuration, helpers and key agents
 * answer, and only the repository, its worktree and the program's own state are written, the repository's `config` and `hooks` kept
 * from it. A git that only reads, and one in a repository aside (`aside.ts`), starts bare; so does every git where the machine makes no
 * wall. The git place of Nemia decides the same of its own git, by laws a verifier proves
 * (`packages/agent-orchestrator/contracts/git-wall.contract.ts`): a change to one is a change to both.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { commandOf, type GitFolders, READING } from './links.ts';

/** The folders git keeps a repository in, and the top of the worktree it is typed in, null in a bare one. */
export type Topped = GitFolders & { readonly top: string | null };

/** Seatbelt's program, at the one path macOS ships it. */
const SEATBELT = '/usr/bin/sandbox-exec';

/** What asks each program whether it makes a wall here: a command that does nothing, inside one. */
const PROBES = {
  bwrap: ['--ro-bind', '/', '/', '--dev', '/dev', 'true'],
  seatbelt: ['-p', '(version 1)(allow default)', 'true', 'wall-probe'],
} as const;

/** How long a probe may take, and how old an answer of no wall may be before the machine is asked again, in milliseconds. */
const PROBE_MS = 5_000;
const ASK_AGAIN_MS = 10_000;

/** Whether `program` ran `args` to its end. */
const runs = (program: string, args: readonly string[]) =>
  new Promise<boolean>((resolve) => {
    const child = spawn(program, args, { stdio: 'ignore', timeout: PROBE_MS, killSignal: 'SIGKILL' });
    child.on('error', () => resolve(false));
    child.on('close', (status) => resolve(status === 0));
  });

/** The program that makes this machine's wall; undefined where it makes none. */
async function asked() {
  if (process.platform === 'darwin') return (await runs(SEATBELT, PROBES.seatbelt)) ? SEATBELT : undefined;
  const onPath = (process.env.PATH ?? '').split(path.delimiter).map((dir) => path.join(dir, 'bwrap'));
  const bwrap = onPath.find((file) => path.isAbsolute(file) && fs.existsSync(file));
  return process.platform === 'linux' && bwrap !== undefined && (await runs(bwrap, PROBES.bwrap)) ? bwrap : undefined;
}

/** The last answer of the machine, or the one it is asked for, and when: the machine is the process's, whatever the factory. */
let last: { readonly program: ReturnType<typeof asked>; readonly at: number } | undefined;

/** The program that makes this machine's wall: one found stands for the process, and none is asked for again once that is old. */
const wallProgram = async () => {
  last ??= { program: asked(), at: performance.now() };
  if ((await last.program) === undefined && performance.now() - last.at > ASK_AGAIN_MS) last = { program: asked(), at: performance.now() };
  return await last.program;
};

/** The folder above the worktree that `args`, typed in `cwd`, make or take away; undefined for any other git. */
function treesOf(cwd: string, args: readonly string[]) {
  if (!['worktree add', 'worktree remove'].includes(commandOf(args))) return undefined;
  let at = args.indexOf('worktree') + 2;
  while (args[at]?.startsWith('-')) at += args[at] === '-b' || args[at] === '-B' ? 2 : 1;
  return path.dirname(path.resolve(cwd, args[at] ?? '.'));
}

/** Whether `file` is `folder` or in it. */
const holds = (folder: string, file: string) => file === folder || file.startsWith(`${folder}/`);

/** The paths a walled git is given, as the disk has them and parents first: each written, or kept from it. A path not there is left out. */
function granted(kept: Topped, trees: string | undefined, state: string) {
  const { shared, top } = kept;
  const real = (files: readonly (string | null | undefined)[]) =>
    files.flatMap((file) => (file && fs.existsSync(file) ? [fs.realpathSync(file)] : []));
  const reads = real([path.join(shared, 'config'), path.join(shared, 'hooks')]);
  const writes = real([shared, path.join(shared, 'objects'), top, trees, state]).filter((file) => !reads.includes(file));
  return [...new Set([...writes, ...reads])].sort().map((file) => ({ file, read: reads.includes(file) }));
}

/** A path in the quotes of Seatbelt's profile. */
const quoted = (file: string) => `"${file.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** The profile of Seatbelt that writes `paths` alone. A folder around one that is only read is not moved, which would take it away. */
const profileOf = (paths: ReturnType<typeof granted>) => {
  const around = paths.filter((it) => !it.read && paths.some((one) => one.read && holds(it.file, one.file)));
  return [
    '(version 1)',
    '(allow default)',
    '(deny file-write*)',
    '(allow file-write* (literal "/dev/null") (literal "/dev/tty") (subpath "/dev/fd"))',
    ...paths.map(({ file, read }) => `(${read ? 'deny' : 'allow'} file-write* (subpath ${quoted(file)}))`),
    ...around.map(({ file }) => `(deny file-write-unlink (literal ${quoted(file)}))`),
  ].join('\n');
};

/** How a git is started: the program and its arguments, and whether the wall is around it. */
type Start = { readonly cmd: string; readonly args: readonly string[]; readonly walled: boolean };

/**
 * How the git given `args` is started: behind the machine's wall where it may write, else as it is typed.
 * @param args Its arguments.
 * @param cwd The folder it runs in.
 * @param worksIn The folder it works in, past each `-C` of its arguments.
 * @param kept The repository it works over; where none was found, that folder alone is written, since a session may have hidden it.
 * @param state The program's own folder, which git's passing files are written in.
 */
export async function startOf(args: readonly string[], cwd: string, worksIn: string, kept: Topped | undefined, state: string) {
  const bare: Start = { cmd: 'git', args, walled: false };
  if (READING.includes(commandOf(args))) return bare;
  const program = await wallProgram();
  if (program === undefined) return bare;
  const paths = granted(kept ?? { shared: worksIn, own: worksIn, top: null }, treesOf(worksIn, args), state);
  if (process.platform === 'darwin') return { cmd: program, args: ['-p', profileOf(paths), 'git', ...args], walled: true } satisfies Start;
  const binds = paths.flatMap(({ file, read }) => [read ? '--ro-bind' : '--bind', file, file]);
  const walled = ['--ro-bind', '/', '/', '--dev', '/dev', ...binds, '--chdir', cwd, '--', 'git', ...args];
  return { cmd: program, args: walled, walled: true } satisfies Start;
}

/** What the system says of a write the wall refuses: bubblewrap mounts the disk read-only, and Seatbelt permits none. */
const REFUSED_WRITE = process.platform === 'darwin' ? /Operation not permitted/ : /Read-only file system/;

/** What a git the wall stopped is said to have met, after its own words. */
export const KEPT_WORDS =
  'git may write only this repository and its worktrees, and was stopped writing elsewhere: a link in the repository leads out of it, which a session may have left, or a program your git configuration names writes in another folder.';

/**
 * What a git behind the wall said, and where that was a write refused, what led it out of the repository.
 * @param said What it printed on stderr.
 */
export const wallSaid = (said: string) => (REFUSED_WRITE.test(said) ? `${said}\n${KEPT_WORDS}` : said);
