/**
 * The wall backend, the second the runtime ships (`backend.ts`): the whole harness process (Claude Code, Codex or a command, so its MCP
 * servers, hooks and every child too) run inside the operating system's own wall, put in front of the harness's command the way the
 * scope's argv is put in front of the worker. Seatbelt (`sandbox-exec`, nothing to install) on macOS, bubblewrap on Linux and WSL2, the
 * mechanisms of Anthropic's sandbox runtime (`@anthropic-ai/sandbox-runtime`), whose profile and argv this renders for one session.
 * What the session may reach is the pure decision `wallOf` (`wall.ts`): its folder, mounts and the harness's own folders, the system's
 * folders and the programs it runs; not the rest of the home, the stores or the client's config. `readOnly` is the system's for every
 * process. The network is left open. Each session has a temp folder of its own: an empty `/tmp` on Linux, and on macOS, where Seatbelt
 * gives none, a folder made for it inside the user's (`session-temp.ts`), the rest of which it neither reads nor writes. On Linux
 * bubblewrap gives the session a pid namespace of its own and keeps its process group
 * (no `--new-session`, since a detached session has no terminal to inject into), so the worker's SIGTERM to the group still reaches it.
 * The worker is not walled: it writes the run file and the log under the runtime's store. The cgroup scope stays outside the wall, around
 * the worker, and is the memory wall on Linux.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import type { Bwrap, BwrapOf } from '../../contracts/bwrap.contract.ts';
import type { Grant, WallMount } from '../../contracts/wall.contract.ts';
import { elapsedMs, type Instant } from '../core/clock.ts';
import { instantNow } from '../core/engine/now.ts';
import { askedOf, placementOf, wallsOf, type AskedWord, type Backend, type Holds, type Wrap, type WrapFile } from './backend.ts';
import { programOnPath, runnable } from './harness-bin.ts';
import type { Mount } from './mounts.ts';
import { hostBackend, type ScopeAt } from './host.ts';
import type { SpawnRequest } from './seam.ts';
import { sessionTempMade } from './session-temp.ts';
import { holds } from './wall-holds.ts';
import { wallOf } from './wall.ts';

/** Where the wall is made and what the engine's layer above grants or keeps from it. */
export type WallAt = ScopeAt & {
  /** The runtime's store, which no session may read. */
  root: string;
  /** Folders and files a session may read besides its own (`EngineOptions.wall.reads`). */
  reads?: readonly string[] | undefined;
  /**
   * Folders no session may read, besides the home and the runtime's store: the engine's `EngineOptions.wall.denied` and what a harness
   * keeps its credentials in. A function is asked at each start.
   */
  denied?: readonly string[] | (() => readonly string[]) | undefined;
  /** How the machine's wall is read at each start (`wallLast` where a test gives none). */
  read?: (() => WallRead | undefined) | undefined;
};

/**
 * What the machine answered the probe with: the platform, the bubblewrap that was run (none where there is none, and on macOS), how it or
 * Seatbelt ran (`silent`: it gave no answer in `PROBE_MS`), and the AppArmor switch.
 */
export type WallFound = {
  platform: NodeJS.Platform;
  bwrap?: Bwrap | undefined;
  program: 'missing' | 'silent' | { status: number | null; said: string };
  apparmor?: string | undefined;
};

/** The system's folders a Linux session reads: its programs, libraries, configuration and the resolver's own folder. */
const LINUX_READS = ['/usr', '/bin', '/sbin', '/lib', '/lib32', '/lib64', '/etc', '/opt', '/nix', '/snap', '/sys', '/run/systemd/resolve'];

/** One thing to do so the machine can wall: what it does, and the command to type, whose lines are typed whole where it has several. */
export type WallFix = { readonly message: string; readonly command: string };

/**
 * Whether the machine walls its sessions, and the program that does, by its absolute path, which each session is put behind; where it
 * cannot (`missing`), why alone, the words that say why and what to do, and each command alone.
 */
export type WallRead =
  | { readonly kind: 'walls'; readonly program: string }
  | { readonly kind: 'missing'; readonly why: string; readonly words: string; readonly fixes: readonly WallFix[] };

/** The command that installs bubblewrap where AppArmor's profile names it, `/usr/bin/bwrap`. */
const APT: WallFix = { message: 'install bubblewrap on Ubuntu, Debian or WSL2', command: 'sudo apt-get install bubblewrap' };

/** The commands that install bubblewrap, by the package manager that has it. */
const INSTALL: readonly WallFix[] = [
  APT,
  { message: 'install bubblewrap on Fedora', command: 'sudo dnf install bubblewrap' },
  { message: 'install bubblewrap on Arch', command: 'sudo pacman -S bubblewrap' },
];

/**
 * AppArmor's profile that lets bubblewrap make user namespaces, written and loaded by one command. The heredoc goes to `sudo tee`, since a
 * redirect would be opened by the person's own shell, and its last line stands alone, with nothing after it.
 */
const BWRAP_PROFILE = `sudo tee /etc/apparmor.d/bwrap <<'EOF' && sudo apparmor_parser -r /etc/apparmor.d/bwrap
abi <abi/4.0>,
include <tunables/global>

profile bwrap /usr/bin/bwrap flags=(unconfined) {
  userns,
  include if exists <local/bwrap>
}
EOF`;

/**
 * The commands that let bubblewrap make a user namespace under Ubuntu 24.04+'s AppArmor restriction, the narrow one first: a profile for
 * bubblewrap alone, then the switch that lifts the restriction for every program.
 */
const APPARMOR: readonly WallFix[] = [
  {
    message: 'let bubblewrap alone make user namespaces, by an AppArmor profile (Ubuntu 24.04 and later)',
    command: BWRAP_PROFILE,
  },
  {
    message: 'let every program of this machine make them instead, not bubblewrap alone, until it restarts',
    command: 'sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0',
  },
  {
    message: 'keep that for every program across restarts',
    command: 'echo kernel.apparmor_restrict_unprivileged_userns=0 | sudo tee /etc/sysctl.d/60-userns.conf',
  },
];

/**
 * Which bubblewrap walls the machine's sessions: its own, else the copy the release carries, else none.
 * @param onPath The `bwrap` that `PATH` finds, or undefined.
 * @param carried The release's copy, where this install carries one.
 * @public Read by tsverify, which proves it.
 */
export const bwrapOf: BwrapOf = (onPath, carried) => {
  if (onPath?.startsWith('/')) return { from: 'machine', path: onPath };
  return carried === undefined ? undefined : { from: 'release', path: carried };
};

/** What the probe runs of bubblewrap: a command that does nothing, in the namespaces a walled session gets. */
const BWRAP_PROBE = ['--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', 'true'];

/** A word quoted for a POSIX shell. */
const shellQuoted = (word: string) => `'${word.replaceAll("'", `'\\''`)}'`;

/** The command a person runs to see why `bwrap` does not answer: the machine's by its name, the release's copy by its path. */
const byHand = ({ from, path: at }: Bwrap) =>
  ({
    message: 'run bubblewrap by hand and read what it says',
    command: [from === 'machine' ? 'bwrap' : shellQuoted(at), ...BWRAP_PROBE].join(' '),
  }) satisfies WallFix;

/** Each fix as a sentence: what it does, and its command, which stands on lines of its own where it has several. */
const fixWords = (fixes: readonly WallFix[]) =>
  fixes.map((f) => (f.command.includes('\n') ? `To ${f.message}:\n${f.command}\n` : `To ${f.message}: \`${f.command}\`.`)).join(' ');

/**
 * Why `bwrap` makes no wall here, and what mends it. Denied a user namespace, the release's copy asks for the machine's own package first:
 * the profile names that one's path, and would do nothing for a copy in a folder the person writes.
 */
const bwrapMissing = (bwrap: Bwrap, program: Exclude<WallFound['program'], 'missing' | 'silent'>, apparmor: string | undefined) => {
  const said = program.said ? ` (it said: ${program.said})` : '';
  return apparmor?.trim() === '1' || /Permission denied|Operation not permitted|No permissions to create/.test(program.said)
    ? { why: `bubblewrap cannot make a user namespace here${said}.`, fixes: bwrap.from === 'release' ? [APT, ...APPARMOR] : APPARMOR }
    : { why: `bubblewrap ran and failed${said}.`, fixes: [byHand(bwrap), ...INSTALL, ...APPARMOR] };
};

/** Why a machine that is no macOS cannot wall, and what mends it; undefined where bubblewrap ran. */
const linuxMissing = ({ platform, bwrap, program, apparmor }: WallFound) => {
  if (platform !== 'linux')
    return {
      why: 'The wall runs on macOS (Seatbelt), Linux and WSL2 (bubblewrap): this machine is neither. Run the engine on one of them.',
      fixes: [],
    };
  if (bwrap === undefined || program === 'missing')
    return { why: 'The wall on Linux is bubblewrap, and `bwrap` is not installed.', fixes: INSTALL };
  if (program === 'silent') return { why: `bubblewrap gave no answer in ${PROBE_MS / 1_000} s.`, fixes: [byHand(bwrap)] };
  return program.status === 0 ? undefined : bwrapMissing(bwrap, program, apparmor);
};

/** Seatbelt's program, at the one path macOS ships it: never looked up on PATH, where another of its name would read as a wall. */
const SEATBELT = '/usr/bin/sandbox-exec';

/** Why macOS cannot wall; undefined where Seatbelt ran. */
const darwinMissing = ({ program }: WallFound) =>
  typeof program === 'object' && program.status === 0
    ? undefined
    : {
        why: 'The wall on macOS is Seatbelt, `sandbox-exec`, which ships with macOS in `/usr/bin` and did not run here. Run the engine where it does.',
        fixes: [],
      };

/**
 * Whether the machine walls its sessions, or why not and the exact commands that mend it, the ones that need root included. Pure: what the
 * probe found.
 * @param found The platform, which bubblewrap was run, how the wall's program ran, and the AppArmor restriction's value where the machine
 *   has one.
 */
export const wallReadOf = (found: WallFound) => {
  const missing = found.platform === 'darwin' ? darwinMissing(found) : linuxMissing(found);
  if (missing === undefined) return { kind: 'walls', program: found.bwrap?.path ?? SEATBELT } satisfies WallRead as WallRead;
  const { why, fixes } = missing;
  return { kind: 'missing', why, words: [why, fixWords(fixes)].filter(Boolean).join(' '), fixes } satisfies WallRead as WallRead;
};

/** How long the probe waits for the wall's program, which answers at once or not at all. */
const PROBE_MS = 5_000;

/** How old a missing answer may be before the machine is asked again: a wall once found stands for the process. */
const ASK_AGAIN_MS = 10_000;

/**
 * How `command` ran: its exit and the last line it said, `missing` where there is none, `silent` where it did not end in `ms`. A child the
 * machine had no descriptor for has no `stderr` and says why by its `error`, so that is listened to first.
 */
const ranOf = (command: string, args: readonly string[], ms: number) =>
  new Promise<WallFound['program']>((resolve) => {
    let said = '';
    const child: ChildProcess = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    child.on('error', (err: NodeJS.ErrnoException) => done(err.code === 'ENOENT' ? 'missing' : { status: null, said: err.message }));
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      child.stderr?.destroy();
      child.unref();
      resolve('silent');
    }, ms);
    const done = (program: WallFound['program']) => {
      clearTimeout(timer);
      resolve(program);
    };
    child.stderr?.setEncoding('utf8').on('data', (text: string) => (said += text));
    child.on('close', (status) => done({ status, said: lastLine(said) }));
  });

/** The last line of what a program said. */
const lastLine = (said: string) => said.trim().split('\n').at(-1) ?? '';

/** How `command` ran, as `ranOf` says it, the thread held until it ends. */
const ranHeld = (command: string, args: readonly string[], ms: number) => {
  const { error, status, stderr } = spawnSync(command, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    encoding: 'utf8',
    timeout: ms,
    killSignal: 'SIGKILL',
  });
  const code = error && 'code' in error ? error.code : undefined;
  if (code === 'ENOENT') return 'missing' satisfies WallFound['program'];
  if (code === 'ETIMEDOUT') return 'silent' satisfies WallFound['program'];
  return { status, said: error?.message ?? lastLine(stderr) } satisfies WallFound['program'];
};

/** AppArmor's switch over unprivileged user namespaces, where the machine has one. */
const apparmorNow = () => {
  try {
    return fs.readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8');
  } catch {
    return undefined;
  }
};

/**
 * What the probe runs of Seatbelt: a command that does nothing. `true` is looked up on PATH, so a machine whose `true` fails reads missing
 * (`tools/test-kit/unwalled.ts`), and none reads as a wall that Seatbelt did not make.
 */
const SEATBELT_PROBE = ['-p', '(version 1)(allow default)', 'true', 'wall-probe'];

/**
 * Where a release carries its own bubblewrap (`tools/release/bwrap.ts` lays it): `bwrap/bwrap` at the install's root, found from this file,
 * which lies at the same place in a checkout and in a release. A checkout carries none. No variable names it: a session could set one.
 */
const CARRIED = path.join(import.meta.dirname, '..', '..', '..', '..', 'bwrap', 'bwrap');

/** The bubblewrap this install carries; undefined where it carries none. */
export const wallCarried = () => (runnable(CARRIED) ? CARRIED : undefined);

/** What the probe runs on this machine: the wall's program, none where there is none, and its arguments. */
const probed = () => {
  if (process.platform === 'darwin') return { bwrap: undefined, command: SEATBELT, args: SEATBELT_PROBE };
  const bwrap = bwrapOf(programOnPath('bwrap'), wallCarried());
  return { bwrap, command: bwrap?.path, args: BWRAP_PROBE };
};

/** What the probe found, its program having run as `program` says. */
const foundOf = (bwrap: Bwrap | undefined, program: WallFound['program']) => {
  const { platform } = process;
  if (platform === 'darwin') return { platform, program } satisfies WallFound as WallFound;
  return { platform, bwrap, program, apparmor: platform === 'linux' ? apparmorNow() : undefined } satisfies WallFound as WallFound;
};

/**
 * What the probe finds of this machine now, its event loop never held: the wall's program is a child waited for.
 * @param ms How long the program may take before it reads `silent`.
 */
export const wallFound = async (ms: number = PROBE_MS) => {
  const { bwrap, command, args } = probed();
  return foundOf(bwrap, command === undefined ? 'missing' : await ranOf(command, args, ms));
};

/** What the probe finds of this machine now, the thread held until it answers. */
const wallFoundHeld = () => {
  const { bwrap, command, args } = probed();
  return foundOf(bwrap, command === undefined ? 'missing' : ranHeld(command, args, PROBE_MS));
};

/** What a machine reads as where the probe itself failed (no process left, say): missing, so nothing starts on it, and asked again. */
const unasked = (err: unknown) => {
  const why = `Whether this machine can wall its sessions could not be asked (${err instanceof Error ? err.message : String(err)}): it is asked again.`;
  return { kind: 'missing', why, words: why, fixes: [] } satisfies WallRead as WallRead;
};

/**
 * A machine's wall as one process remembers it. `last` answers at once: the last reading, or undefined before the first, asking again
 * behind it where a missing one is old. `now` waits for the first reading alone, then answers as `last` does; `held` does too, the
 * thread held for that first one, for a caller that cannot wait otherwise. A wall once found stands, whatever a slower ask then says.
 * A machine that could not be asked reads missing (`unasked`), so neither ever fails.
 * @param ask Asks the machine.
 * @param clock The clock a reading's age is told by.
 * @param askHeld Asks the machine with the thread held.
 */
export const wallMemory = (ask: () => Promise<WallFound>, clock: () => Instant = instantNow, askHeld: () => WallFound = wallFoundHeld) => {
  let kept: { read: WallRead; at: Instant } | undefined;
  let asking: Promise<WallRead> | undefined;
  const again = async () => {
    const read = await ask().then(wallReadOf, unasked);
    asking = undefined;
    if (kept?.read.kind !== 'walls') kept = { read, at: clock() };
    return kept.read;
  };
  const asked = () => (asking ??= again());
  const last = () => {
    if (kept === undefined || (kept.read.kind === 'missing' && elapsedMs(kept.at, clock()) >= ASK_AGAIN_MS)) void asked();
    return kept?.read;
  };
  const held = () => {
    if (kept === undefined) kept = { read: wallReadOf(askHeld()), at: clock() };
    return last() ?? kept.read;
  };
  return { last, now: async () => last() ?? (await asked()), held };
};

/** This process's memory of its machine's wall: every engine and every read of the process share it. */
const machine = wallMemory(() => wallFound());

/** The machine's wall as last read, at once; undefined before the first reading, which this asks for (`wallMemory`). */
export const wallLast = machine.last;

/** The machine's wall, the first reading waited for (`wallMemory`). */
export const wallNow = Effect.promise(machine.now);

/** The machine's wall, the thread held for the first reading (`wallMemory`): for a caller that is not asynchronous. */
export const wallHeld = machine.held;

/** What a start is refused with before the machine's wall was read once. */
export const UNREAD = 'Whether this machine can wall its sessions is not read yet: start the session again.';

/**
 * The path `p` as the disk has it; for one that does not exist, its name in its folder as the disk has that.
 * @param p The path, absolute.
 */
export const realOf = (p: string) => {
  for (let at = p; ; at = path.dirname(at)) {
    try {
      return path.join(fs.realpathSync(at), path.relative(at, p));
    } catch {
      if (path.dirname(at) === at) return p;
    }
  }
};

/** Whether `p` exists. */
const exists = (p: string) => fs.existsSync(p);

/** Where this machine has what `m`, a mount or a grant, gives at its path. */
const sourceOf = (m: { readonly path: string; readonly from?: string | undefined }) => m.from ?? m.path;

/**
 * Where a session finds the mount `m`, one of `all` with a `from`: at its own last name, whatever this machine has there, a link among
 * them; and inside another such mount, at its path in the outermost, since no link this machine has below that is what the session finds.
 */
const foundAt = (m: Mount, all: readonly Mount[]) => {
  const outermost = all
    .filter((o) => o.from !== undefined && holds(o.path, m.path))
    .reduce((outer, o) => (holds(o.path, outer.path) ? o : outer), m).path;
  return path.join(realOf(path.dirname(outermost)), path.basename(outermost), path.relative(outermost, m.path));
};

/** The mount `m`, one of `all`, by the paths the disk has, but where one found elsewhere stands (`foundAt`). */
const realMount = (m: Mount, all: readonly Mount[]) =>
  (m.from === undefined
    ? { path: realOf(m.path), readOnly: m.readOnly }
    : { path: foundAt(m, all), readOnly: m.readOnly, from: realOf(m.from) }) satisfies WallMount as WallMount;

/** Each of `mounts`, by the paths the disk has (`realMount`). */
const realMounts = (mounts: readonly Mount[]) => mounts.map((m) => realMount(m, mounts));

/** `p`, and the folder above it where it is a `bin`: a program's own tree (`<p>/lib`, `<p>/share`) lies beside its `bin`. */
const withTree = (p: string) => (path.basename(p) === 'bin' ? [p, path.dirname(p)] : [p]);

/**
 * The file `/etc/resolv.conf` links to, where no folder of `LINUX_READS` holds it (WSL keeps it in `/mnt/wsl`): without it a session finds
 * no host by its name. None where a folder holds it, so a file the host renames into that folder is still seen.
 */
const resolverOf = () => {
  const file = realOf('/etc/resolv.conf');
  return LINUX_READS.some((folder) => holds(folder, file)) ? [] : [file];
};

/** The folders a session reads to run its programs: each `PATH` entry and the program's own, as the disk has them. */
const programsOf = (env: NodeJS.ProcessEnv) => {
  const entries = (env.PATH ?? '').split(path.delimiter).filter((e) => path.isAbsolute(e));
  const found = [...entries, path.dirname(process.execPath)].filter(exists);
  const named = process.platform === 'darwin' ? found : [];
  return [...named, ...found.map(realOf)].flatMap(withTree);
};

/**
 * Each absolute `PATH` entry, each path of `named` and each of `mounts` as filed, where what it names is there and it is a link or lies
 * behind one, as [the path it names, the path], once each: none that a grant holds, nor one that lies inside another, which is there once
 * the other is.
 */
const linksOf = (grants: readonly Grant[], named: readonly string[], mounts: readonly Mount[]) => {
  const entries = (process.env.PATH ?? '').split(path.delimiter).filter((e) => path.isAbsolute(e));
  const there = [
    ...[...entries, ...named].filter(exists).map((e) => [e, realOf(e)] as const),
    ...mounts.filter((m) => exists(sourceOf(m))).map((m) => [m.path, realMount(m, mounts).path] as const),
  ];
  const linked = new Map(there.filter(([e, real]) => real !== e && !grants.some((g) => holds(g.path, e))));
  return [...linked]
    .filter(([e]) => ![...linked.keys()].some((other) => other !== e && holds(other, e)))
    .map(([e, real]) => [real, e] as const);
};

/** Each folder above a path of `paths` that a denied folder holds, once each: what a program walks through to reach the path. */
const aboveIn = (paths: readonly string[], denied: readonly string[]) => {
  const above = paths.flatMap((p) => {
    const folders: string[] = [];
    for (let at = path.dirname(p); at !== path.dirname(at) && denied.some((d) => holds(d, at)); at = path.dirname(at)) folders.push(at);
    return folders;
  });
  return [...new Set(above)];
};

/** The folders from the one above a read-only grant up to the writable grant that holds it: moved, one takes the read-only path away. */
const aroundReads = (grants: readonly Grant[]) => {
  const pathsOf = (mode: Grant['mode']) => grants.filter((g) => g.mode === mode).map((g) => g.path);
  return aboveIn(pathsOf('read'), pathsOf('write'));
};

/**
 * `grants` with each folder around a read-only one bound on itself where the grant nearest above it is written: a folder something is
 * bound on cannot be moved, and one with a bind inside it can. Inside a grant found elsewhere on this machine, it is bound from its place
 * there.
 * @param grants The grants, each path once.
 */
export const bound = (grants: readonly Grant[]) => {
  const nearest = (p: string) => grants.filter((g) => holds(g.path, p)).at(-1);
  const around = aroundReads(grants).filter((p) => nearest(p)?.mode === 'write' && !grants.some((g) => g.path === p));
  const boundAt = (p: string) => {
    const within = nearest(p);
    if (within?.from === undefined) return { path: p, mode: 'write' } satisfies Grant;
    return { path: p, mode: 'write', from: path.join(within.from, path.relative(within.path, p)) } satisfies Grant;
  };
  const all: Grant[] = [...grants, ...around.map(boundAt)];
  return all.sort((a, b) => (a.path < b.path ? -1 : 1));
};

/**
 * The nearest folder above this file whose `node_modules` holds `effect`, which the runtime's own bins import: a workspace's own
 * `node_modules` may hold a tool's cache and nothing else, its packages being installed above it.
 */
const installRoot = () => {
  let dir = import.meta.dirname;
  while (!exists(path.join(dir, 'node_modules', 'effect')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return dir;
};

/**
 * What a session reads and writes at the machine's own places, besides what the task and the engine gave. A server's token is granted by
 * its folder, so the file the host renames over it as it refreshes is seen by the session, and so is the folder of its login's copy.
 */
const machineOf = (r: SpawnRequest, own: readonly string[], told: readonly string[], at: WallAt) => {
  const darwin = process.platform === 'darwin';
  const tokens = Object.values(r.mcpTokenFiles ?? {}).map((file) => path.dirname(file));
  const login = r.credentialsFolder === undefined ? [] : [r.credentialsFolder];
  return {
    writes: own.filter(exists).map(realOf),
    reads: [
      ...(darwin ? [] : [...LINUX_READS, ...resolverOf()]),
      ...programsOf(process.env),
      installRoot(),
      ...tokens,
      ...login,
      ...told.map(realOf),
      ...(at.reads ?? []),
    ].filter(exists),
  };
};

/** The folders no walled session may read, asked at each start: those `KEPT` says. */
const deniedNow = (home: string, at: WallAt) => [
  home,
  realOf(at.root),
  ...(process.platform === 'darwin' ? [realOf(os.tmpdir())] : []),
  ...(typeof at.denied === 'function' ? at.denied() : (at.denied ?? [])).map(realOf),
];

/** What no walled session may read, as a refusal says it. */
const KEPT = "the home, the stores, the client's config and, on macOS, the user's temp folder";

/**
 * The temp folder of the session `r` asks for, made anew where the system's wall gives it no private `/tmp` (macOS), and the variables
 * that name it: `TMPDIR`, and the one macOS's own answer to where the user's temp folder is ends with, for a program that asks the system
 * and not `TMPDIR` (`mktemp`). A task that names a `TMPDIR` of its own is told of neither. Undefined on Linux.
 */
const tempFor = (r: SpawnRequest, root: string) => {
  if (process.platform !== 'darwin') return undefined;
  const folder = sessionTempMade(root, r.name);
  const named = [r.config?.env, r.secretEnv].some((env) => env !== undefined && Object.hasOwn(env, 'TMPDIR'));
  const env: Record<string, string> = named ? {} : { TMPDIR: folder, DIRHELPER_USER_DIR_SUFFIX: path.basename(folder) };
  return { folder, env };
};

/**
 * What a harness's command names, as grants: each path as itself. One that is not there is refused: one to write is never widened to the
 * folder it would be made in, which may be every session's, and one to read is never left out, since the session would miss it in silence.
 */
const filesOf = (files: readonly WrapFile[] = []) => {
  const missing = files.find((f) => !exists(f.path));
  if (missing !== undefined)
    throw new Error(
      `The wall cannot give a session \`${missing.path}\` to ${missing.write === true ? 'write' : 'read'}: it is not there, and the folder around it is not the session's. The runner that names it makes it first.`,
    );
  return {
    writes: files.flatMap((f) => (f.write === true ? [f.path] : [])),
    reads: files.flatMap((f) => (f.write === true ? [] : [f.path])),
  };
};

/**
 * The mounts a wall is asked to give: each of `mounts` but a read-only one that is not there, which has nothing to read and which
 * bubblewrap refuses to bind. Two that are not there are kept: a writable one, and a read-only one inside a folder the session writes
 * (`writes` or a writable mount), which the session could otherwise make. Seatbelt names a path that is not there; on Linux the start is
 * refused for it (`missingOf`).
 */
const mountsThere = (mounts: readonly WallMount[], writes: readonly string[]) => {
  const written = [...writes, ...mounts.flatMap((m) => (m.readOnly ? [] : [m.path]))];
  return mounts.filter((m) => !m.readOnly || exists(sourceOf(m)) || written.some((w) => holds(w, m.path)));
};

/**
 * Why the machine's wall could not give one of `mounts`, the kept ones: on Linux the first that is not there, on macOS the first found
 * elsewhere than at its path, which Seatbelt cannot do, since it judges the paths the machine has. Undefined where it can give each. Said
 * before the start, so it is the attempt's own refusal for every harness: a command's stderr, where bubblewrap would say it, reads as the
 * command's.
 */
const missingOf = (mounts: readonly WallMount[]) => {
  if (process.platform === 'darwin') {
    const elsewhere = mounts.find((m) => m.from !== undefined);
    return elsewhere === undefined
      ? undefined
      : `The wall cannot give \`${elsewhere.path}\` from \`${elsewhere.from}\`: on macOS a session finds at each path what the machine has there. Give the folder by its own path, without \`from\`, and try again.`;
  }
  const missing = mounts.find((m) => !exists(sourceOf(m)));
  if (missing === undefined) return undefined;
  const why = missing.readOnly ? 'the session could make it, in a folder it writes' : 'what the session writes there would be lost';
  return `The wall cannot give \`${sourceOf(missing)}\`: it is not there, and ${why}. Make the folder, or take it off what the task is given, and try again.`;
};

/** A path in the profile's quotes. */
const quoted = (p: string) => `"${p.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/**
 * The arguments bubblewrap is run with for a walled session: its own pid namespace, `/proc`, `/dev`, an empty `/tmp` and an empty home,
 * each grant bound in order, from where this machine has it (parents first, so a read-only mount inside the session's folder stays
 * read-only, the folders around it bound too, so none is moved from around it), the session's folder its working directory, and the
 * harness's command after `--`. No `--unshare-net`: the network is open, and no `--new-session`: the process group is kept.
 * @param grants What the session may reach, parents first (`wallOf`).
 * @param home The home folder, which the session finds empty.
 * @param cwd The session's working directory.
 * @param command The harness's command and its arguments.
 * @param links Each `PATH` entry and mount that is a link, as the path it names and its own, made inside the wall where no grant holds it.
 */
export const bwrapArgvOf = (
  grants: readonly Grant[],
  home: string,
  cwd: string,
  command: readonly string[],
  links: readonly (readonly [string, string])[] = [],
) => [
  '--die-with-parent',
  '--unshare-pid',
  '--proc',
  '/proc',
  '--dev',
  '/dev',
  '--tmpfs',
  '/tmp',
  '--tmpfs',
  home,
  ...bound(grants).flatMap((g) => [g.mode === 'read' ? '--ro-bind' : '--bind', sourceOf(g), g.path]),
  ...links.flatMap(([real, entry]) => ['--symlink', real, entry]),
  '--chdir',
  cwd,
  '--',
  ...command,
];

/**
 * The Seatbelt profile of a walled session: everything allowed but what is taken away. The denied folders are unreadable and nothing is
 * writable but the null device and the terminal; then each grant in order gives a path back, to read alone (its writes denied again) or to
 * read and write, the later rule winning. Last, no folder between a writable grant and a read-only path inside it may be moved or removed:
 * Seatbelt judges a path by its name, so the path would be another's after. Of each denied folder above a grant or a link the metadata
 * alone is given: a program that resolves its paths folder by folder, as git does, reads that and nothing in the folder. No network
 * rule: the network is open.
 * @param grants What the session may reach, parents first (`wallOf`).
 * @param denied The folders the session may not read: the home, the stores, the client config and the user's temp folder.
 * @param links Each mount that is a link, as the path it names and its own, whose own path is given to read beside the grant.
 */
export const seatbeltProfileOf = (
  grants: readonly Grant[],
  denied: readonly string[],
  links: readonly (readonly [string, string])[] = [],
) =>
  [
    '(version 1)',
    '(allow default)',
    ...denied.map((d) => `(deny file-read* (subpath ${quoted(d)}))`),
    '(deny file-write*)',
    '(allow file-write* (literal "/dev/null") (literal "/dev/tty") (subpath "/dev/fd"))',
    ...grants.flatMap((g) => [
      `(allow file-read* (subpath ${quoted(g.path)}))`,
      g.mode === 'read' ? `(deny file-write* (subpath ${quoted(g.path)}))` : `(allow file-write* (subpath ${quoted(g.path)}))`,
    ]),
    ...links.map(([, entry]) => `(allow file-read* (literal ${quoted(entry)}))`),
    ...aboveIn([...grants.map((g) => g.path), ...links.map(([, entry]) => entry)], denied).map(
      (folder) => `(allow file-read-metadata (literal ${quoted(folder)}))`,
    ),
    ...aroundReads(grants).map((folder) => `(deny file-write-unlink (literal ${quoted(folder)}))`),
  ].join('\n');

/**
 * The wall backend: the host's scope and memory words (`hostBackend`), and every other word but `networkNone` held by the system. A
 * request is placed with a `wrap` that puts the harness's command behind the wall, or refused with words naming the folder it was
 * handed and the denied folder that folder holds (fail closed), or a mount that is not there and cannot be left
 * out (`missingOf`), or, where the machine does not wall, with what mends it. The program it runs is the one the probe ran. It declares
 * the pid namespace it gives: `own` on Linux and WSL2, `shared` on macOS.
 * @param at Where the scope is made, the runtime's store, the engine's `wall.reads` and `wall.denied`, and how the machine's wall is read.
 */
export const wallBackend = (at: WallAt) => {
  const host = hostBackend(at);
  const readNow = at.read ?? wallLast;
  const home = realOf(os.homedir());
  const holds = () =>
    ({
      memoryLimit: host.declared.holds.memoryLimit,
      readOnlyMount: 'walled',
      writableMount: 'walled',
      secretEnv: 'walled',
      credentials: 'walled',
      networkOpen: 'walled',
      networkNone: 'refused',
    }) satisfies Holds;
  const refusals = (word: AskedWord) =>
    word === 'networkNone'
      ? "`network: 'none'` asks for a session with no network, and the wall leaves the network open. Leave `network` off the task, which is open."
      : host.declared.refusals(word);
  return {
    declared: {
      name: 'wall',
      get holds() {
        return holds();
      },
      get walls() {
        return wallsOf(holds());
      },
      processes: process.platform === 'linux' ? 'own' : 'shared',
      get need() {
        const read = readNow();
        if (read?.kind === 'walls') return { met: true } as const;
        return { met: false, words: read?.words ?? UNREAD } as const;
      },
      refusals,
    },
    place: (r, own = [], reads = []) => {
      const machineWall = readNow();
      if (machineWall?.kind !== 'walls') return { refused: machineWall?.words ?? UNREAD };
      const { program } = machineWall;
      const placement = placementOf(askedOf(r), holds());
      if (placement.kind === 'refused') return { refused: refusals(placement.word) };
      const scoped = host.place(r);
      if (scoped !== undefined && 'refused' in scoped) return scoped;
      const denied = deniedNow(home, at);
      const cwd = realOf(r.cwd);
      const machine = machineOf(r, own, reads, at);
      const mounts = mountsThere(realMounts(r.config?.mounts ?? []), [cwd, ...machine.writes]);
      const missing = missingOf(mounts);
      if (missing !== undefined) return { refused: missing };
      const given = { cwd, mounts, writes: machine.writes, reads: machine.reads, denied };
      const first = wallOf(given);
      if (first.kind === 'refused') {
        return {
          refused: `The wall cannot give a session \`${first.path}\`: it holds \`${first.holds}\`, which a walled session may not read (${KEPT}). Give the task a folder inside it, such as its own worktree.`,
        };
      }
      const wrap: Wrap = (p) => {
        const extra = filesOf(p.files);
        const temp = tempFor(r, at.root);
        const temps = temp === undefined ? [] : [temp.folder];
        const writes = [...given.writes, ...extra.writes, ...temps.map(realOf)];
        const plan = wallOf({ ...given, writes, reads: [...given.reads, ...extra.reads] });
        if (plan.kind === 'refused')
          throw new Error(
            `The wall cannot give a session \`${plan.path}\`: it holds \`${plan.holds}\`, which a walled session may not read (${KEPT}).`,
          );
        const links = linksOf(plan.grants, [...reads, ...temps], r.config?.mounts ?? []);
        if (temp !== undefined) {
          const args = ['-p', seatbeltProfileOf(plan.grants, denied, links), p.cmd, ...p.args];
          return { cmd: program, args, env: temp.env, temp: temp.folder };
        }
        return { cmd: program, args: bwrapArgvOf(plan.grants, home, cwd, [p.cmd, ...p.args], links) };
      };
      return { ...(scoped ?? { argv: [] }), wrap };
    },
  } satisfies Backend;
};
