/**
 * The wall backend, the second the runtime ships (`backend.ts`): the whole harness process (Claude Code, Codex or a command, so its MCP
 * servers, hooks and every child too) run inside the operating system's own wall, put in front of the harness's command the way the
 * scope's argv is put in front of the worker. Seatbelt (`sandbox-exec`, nothing to install) on macOS, bubblewrap on Linux and WSL2, the
 * mechanisms of Anthropic's sandbox runtime (`@anthropic-ai/sandbox-runtime`), whose profile and argv this renders for one session.
 * What the session may reach is the pure decision `wallOf` (`wall.ts`): its folder, mounts and the harness's own folders, the system's
 * folders and the programs it runs; not the rest of the home, the stores or the client's config. `readOnly` is the system's for every
 * process. The network is left open. On Linux bubblewrap gives the session a pid namespace of its own and keeps its process group
 * (no `--new-session`, since a detached session has no terminal to inject into), so the worker's SIGTERM to the group still reaches it.
 * The worker is not walled: it writes the run file and the log under the runtime's store. The cgroup scope stays outside the wall, around
 * the worker, and is the memory wall on Linux.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Grant } from '../../contracts/wall.contract.ts';
import { askedOf, placementOf, wallsOf, type AskedWord, type Backend, type Holds, type Wrap, type WrapFile } from './backend.ts';
import { hostBackend, type ScopeAt } from './host.ts';
import type { SpawnRequest } from './seam.ts';
import { holds } from './wall-holds.ts';
import { wallOf } from './wall.ts';

/** Where the wall is made and what the engine's layer above grants or keeps from it. */
export type WallAt = ScopeAt & {
  /** The runtime's store, which no session may read. */
  root: string;
  /** Folders and files a session may read besides its own (`EngineOptions.wall.reads`). */
  reads?: readonly string[] | undefined;
  /** Folders no session may read, besides the home and the runtime's store (`EngineOptions.wall.denied`). */
  denied?: readonly string[] | undefined;
};

/** What the machine answered the probe with: the platform, how bubblewrap or Seatbelt ran, and the AppArmor switch. */
export type WallFound = {
  platform: NodeJS.Platform;
  program: 'missing' | { status: number | null; said: string };
  apparmor?: string | undefined;
};

/** The system's folders a Linux session reads: its programs, libraries, configuration and the resolver's own folder. */
const LINUX_READS = ['/usr', '/bin', '/sbin', '/lib', '/lib32', '/lib64', '/etc', '/opt', '/nix', '/snap', '/sys', '/run/systemd/resolve'];

/** The commands that install bubblewrap, by the package manager that has it. */
const INSTALL =
  'Install bubblewrap: `sudo apt-get install bubblewrap` (Ubuntu, Debian, WSL2), `sudo dnf install bubblewrap` (Fedora), or `sudo pacman -S bubblewrap` (Arch).';

/** The commands that lift Ubuntu 23.10+'s AppArmor restriction on unprivileged user namespaces, which bubblewrap needs. */
const APPARMOR =
  'Ubuntu 23.10 and later restrict unprivileged user namespaces with AppArmor, which bubblewrap needs. Lift it as root: `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`, and keep it across restarts: `echo kernel.apparmor_restrict_unprivileged_userns=0 | sudo tee /etc/sysctl.d/60-userns.conf`.';

/**
 * The words that say what to install or change for the wall, or `undefined` where the machine can wall. Pure: what the probe found.
 * @param found The platform, how the wall's program ran, and the AppArmor restriction's value where the machine has one.
 */
export const wallRefusalFrom = (found: WallFound) => {
  const { platform, program, apparmor } = found;
  if (platform === 'darwin') {
    return program !== 'missing' && program.status === 0
      ? undefined
      : 'The wall on macOS is Seatbelt, `/usr/bin/sandbox-exec`, which ships with macOS and did not run here. Run the engine where it does, or leave the wall off.';
  }
  if (platform !== 'linux')
    return 'The wall runs on macOS (Seatbelt), Linux and WSL2 (bubblewrap): this machine is neither. Run the engine on one of them.';
  if (program === 'missing') return `The wall on Linux is bubblewrap, and \`bwrap\` is not installed. ${INSTALL}`;
  if (program.status === 0) return undefined;
  const restricted = apparmor?.trim() === '1' || /Permission denied|Operation not permitted|No permissions to create/.test(program.said);
  return restricted
    ? `bubblewrap cannot make a user namespace here${program.said ? ` (it said: ${program.said})` : ''}. ${APPARMOR}`
    : `bubblewrap ran and failed${program.said ? ` (it said: ${program.said})` : ''}. ${INSTALL} If it is installed, ${APPARMOR}`;
};

/** What the probe found of this machine, read now. */
const foundNow = () => {
  const platform = process.platform;
  const [command, args] =
    platform === 'darwin'
      ? ['/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)', '/usr/bin/true']]
      : ['bwrap', ['--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', 'true']];
  const ran = spawnSync(command ?? '', args ?? [], { encoding: 'utf8', timeout: 20_000 });
  const program = ran.error ? 'missing' : { status: ran.status, said: (ran.stderr ?? '').trim().split('\n').slice(-1)[0] ?? '' };
  const switchFile = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns';
  const apparmor = platform === 'linux' && fs.existsSync(switchFile) ? fs.readFileSync(switchFile, 'utf8') : undefined;
  return { platform, program, apparmor } satisfies WallFound;
};

/** What the probe answered, asked once a process. */
let probed: { words: string | undefined } | undefined;

/**
 * Why this machine cannot wall its sessions, in words that name the exact commands to fix it, the one that needs root included, or
 * `undefined` where it
 * can: bubblewrap run once on Linux and WSL2, `sandbox-exec` on macOS. Asked once a process.
 */
export const wallRefusal = () => {
  probed ??= { words: wallRefusalFrom(foundNow()) };
  return probed.words;
};

/** The path `p` as the disk has it, or `p` where it does not exist. */
const realOf = (p: string) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
};

/** Whether `p` exists. */
const exists = (p: string) => fs.existsSync(p);

/** `p`, and the folder above it where it is a `bin`: a program's own tree (`<p>/lib`, `<p>/share`) lies beside its `bin`. */
const withTree = (p: string) => (path.basename(p) === 'bin' ? [p, path.dirname(p)] : [p]);

/** The folders a session reads to run its programs: each `PATH` entry and the program's own, as the disk has them. */
const programsOf = (env: NodeJS.ProcessEnv) => {
  const entries = (env.PATH ?? '').split(path.delimiter).filter((e) => path.isAbsolute(e));
  const found = [...entries, path.dirname(process.execPath)].filter(exists);
  const named = process.platform === 'darwin' ? found : [];
  return [...named, ...found.map(realOf)].flatMap(withTree);
};

/**
 * Each absolute `PATH` entry and each mount's path as filed (`mounts`) that is a link or lies behind one, as [the path it names, the
 * path], once each: none that a grant holds, nor one that lies inside another, which is there once the other is.
 */
const linksOf = (grants: readonly Grant[], mounts: readonly string[]) => {
  const entries = (process.env.PATH ?? '').split(path.delimiter).filter((e) => path.isAbsolute(e));
  const linked = [...new Set([...entries, ...mounts])].filter((e) => exists(e) && realOf(e) !== e && !grants.some((g) => holds(g.path, e)));
  return linked.filter((e) => !linked.some((other) => other !== e && holds(other, e))).map((e) => [realOf(e), e] as const);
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

/** The nearest folder above this file that holds `node_modules`: what the runtime's own bins import. */
const installRoot = () => {
  let dir = import.meta.dirname;
  while (!exists(path.join(dir, 'node_modules')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return dir;
};

/**
 * What a session reads and writes at the machine's own places, besides what the task and the engine gave. A server's token is granted by
 * its folder, so the file the host renames over it as it refreshes is seen by the session.
 */
const machineOf = (r: SpawnRequest, own: readonly string[], at: WallAt) => {
  const darwin = process.platform === 'darwin';
  const tokens = Object.values(r.mcpTokenFiles ?? {}).map((file) => path.dirname(file));
  const tmp = darwin && process.env.TMPDIR ? [realOf(process.env.TMPDIR)] : [];
  return {
    writes: [...own, ...tmp].filter(exists).map(realOf),
    reads: [...(darwin ? [] : LINUX_READS), ...programsOf(process.env), installRoot(), ...tokens, ...(at.reads ?? [])].filter(exists),
  };
};

/** The files a harness's command names, as grants: a file there as itself, a file to write that is not as the folder it will be made in. */
const filesOf = (files: readonly WrapFile[] = []) => ({
  writes: files.flatMap((f) => (f.write === true ? [exists(f.path) ? f.path : path.dirname(f.path)] : [])).filter(exists),
  reads: files.flatMap((f) => (f.write === true ? [] : [f.path])).filter(exists),
});

/** A path in the profile's quotes. */
const quoted = (p: string) => `"${p.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/**
 * The argv bubblewrap is run with for a walled session: its own pid namespace, `/proc`, `/dev`, an empty `/tmp` and an empty home, each
 * grant bound in order (parents first, so a read-only mount inside the session's folder stays read-only), the session's folder its
 * working directory, and the harness's command after `--`. No `--unshare-net`: the network is open, and no `--new-session`: the process
 * group is kept.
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
  'bwrap',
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
  ...grants.flatMap((g) => [g.mode === 'read' ? '--ro-bind' : '--bind', g.path, g.path]),
  ...links.flatMap(([real, entry]) => ['--symlink', real, entry]),
  '--chdir',
  cwd,
  '--',
  ...command,
];

/**
 * The Seatbelt profile of a walled session: everything allowed but what is taken away. The denied folders are unreadable and nothing is
 * writable but the null device and the terminal; then each grant in order gives a path back, to read alone (its writes denied again) or to
 * read and write, the later rule winning. Of each denied folder above a grant or a link the metadata alone is given: a program that
 * resolves its paths folder by folder, as git does, reads that and nothing in the folder. No network rule: the network is open.
 * @param grants What the session may reach, parents first (`wallOf`).
 * @param denied The folders the session may not read: the home, the stores and the client config.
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
  ].join('\n');

/**
 * The wall backend: the host's scope and memory words (`hostBackend`), and every other word but `networkNone` held by the system. A
 * request is placed with a `wrap` that puts the harness's command behind the wall, or refused with words naming the folder it was
 * handed and the denied folder that folder holds (fail closed). It declares the pid namespace it gives: `own` on Linux and WSL2,
 * `shared` on macOS.
 * @param at Where the scope is made, the runtime's store and the engine's `wall.reads` and `wall.denied`.
 */
export const wallBackend = (at: WallAt) => {
  const host = hostBackend(at);
  const home = realOf(os.homedir());
  const denied = [home, realOf(at.root), ...(at.denied ?? [])];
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
        const words = wallRefusal();
        return words === undefined ? ({ met: true } as const) : ({ met: false, words } as const);
      },
      refusals,
    },
    place: (r, own = []) => {
      const placement = placementOf(askedOf(r), holds());
      if (placement.kind === 'refused') return { refused: refusals(placement.word) };
      const scoped = host.place(r);
      if (scoped !== undefined && 'refused' in scoped) return scoped;
      const cwd = realOf(r.cwd);
      const mounts = (r.config?.mounts ?? []).map((m) => ({ path: realOf(m.path), readOnly: m.readOnly }));
      const machine = machineOf(r, own, at);
      const given = { cwd, mounts, writes: machine.writes, reads: machine.reads, denied };
      const first = wallOf(given);
      if (first.kind === 'refused') {
        return {
          refused: `The wall cannot give a session \`${first.path}\`: it holds \`${first.holds}\`, which a walled session may not read (the home, the stores and the client's config). Give the task a folder inside it, such as its own worktree.`,
        };
      }
      const wrap: Wrap = (p) => {
        const extra = filesOf(p.files);
        const plan = wallOf({ ...given, writes: [...given.writes, ...extra.writes], reads: [...given.reads, ...extra.reads] });
        if (plan.kind === 'refused') throw new Error(`The wall cannot give a session \`${plan.path}\`: it holds \`${plan.holds}\`.`);
        const links = linksOf(
          plan.grants,
          (r.config?.mounts ?? []).map((m) => m.path),
        );
        if (process.platform === 'darwin') {
          return { cmd: '/usr/bin/sandbox-exec', args: ['-p', seatbeltProfileOf(plan.grants, denied, links), p.cmd, ...p.args] };
        }
        const [cmd = 'bwrap', ...args] = bwrapArgvOf(plan.grants, home, cwd, [p.cmd, ...p.args], links);
        return { cmd, args };
      };
      return { ...(scoped ?? { argv: [] }), wrap };
    },
  } satisfies Backend;
};
