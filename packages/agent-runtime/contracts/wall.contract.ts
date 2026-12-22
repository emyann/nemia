/**
 * What a walled session may reach of the disk, judged (agent-runtime, src/harness/wall.ts): the grants a wall backend
 * (`wallBackend`, bubblewrap on Linux and WSL2, Seatbelt on macOS) builds its argv or its profile from, and the refusal where the
 * session was given a folder that holds one the wall must keep from it.
 *
 * A wall starts from nothing of the home: on Linux the session's root holds only what is bound into it, its home and `/tmp` empty
 * tmpfs; on macOS the home and every denied folder are unreadable and nothing is writable. Each grant then gives one path back, to read or
 * to read and write, and the nearest grant to a path decides it: the grants are laid parents first, so a read-only mount inside the
 * session's folder is bound (or denied its writes) after that folder.
 *
 * What it is given (`WallGiven`), every path absolute and resolved:
 * - `cwd`: the session's own folder, written;
 * - `mounts`: the task's mounts, each at its mode;
 * - `writes`: what the harness writes of its own (its configuration and credentials folders, the run's own files the runner hands it by
 *   path, the temp folder where the platform has no private one);
 * - `reads`: what it reads besides (the system's folders, the folders of `PATH` and of the program it runs, a remote MCP server's token
 *   file, the engine's `wall.reads`);
 * - `denied`: the folders no grant may hold whole: the home, the runtime's store, the engine's `wall.denied`.
 *
 * Two laws are proved here. The rest are held by rows of `src/harness/wall.test.ts`, not laws: the solver ran out of work on the
 * prefix test of paths at its default budget. They are: a folder the session is handed that holds a denied one is refused, naming both,
 * and any other is walled; each mount is given back at its mode; the session's folder and the harness's writes are written; a read that
 * holds no denied folder is read; no grant holds a denied folder; a grant comes before every grant inside it.
 *
 * A grant may lie inside a denied folder (the session's worktree inside the store): what is refused is a grant that holds one. The
 * session's folder, a mount or a write that holds one is refused, the session not started (fail closed); a read that holds one is
 * dropped, since reads are gathered from the machine (a `PATH` entry of `$HOME` itself) and the session was not handed it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One mount as the wall reads it: its path and whether the session may only read it. */
export type WallMount = { readonly path: string; readonly readOnly: boolean };

/** What a wall is given to judge one session's reach of the disk. */
export type WallGiven = {
  readonly cwd: string;
  readonly mounts: readonly WallMount[];
  readonly writes: readonly string[];
  readonly reads: readonly string[];
  readonly denied: readonly string[];
};

/** How one path is given back to a walled session: to read alone, or to read and write. */
export type GrantMode = 'read' | 'write';

/** One path given back to a walled session, at its mode. */
export type Grant = { readonly path: string; readonly mode: GrantMode };

/**
 * The wall of one session: its grants, parents first; or its refusal, naming the folder it was given (`path`: its `cwd`, a mount or a
 * write) and the denied folder that one holds (`holds`).
 */
export type WallPlan =
  | { readonly kind: 'walled'; readonly grants: readonly Grant[] }
  | { readonly kind: 'refused'; readonly path: string; readonly holds: string };

/** Whether `p` is an absolute path as `path.resolve` gives it: `/`, or a `/` first and none last. */
const absolute = (p: string) => p === '/' || (p.startsWith('/') && !p.endsWith('/'));

/** Whether a mount names `p`. */
const mounted = (g: WallGiven, p: string) => g.mounts.some((m) => m.path === p);

/** Whether `p` is one of the paths the wall was given: its `cwd`, a mount, a write or a read. */
const given = (g: WallGiven, p: string) => p === g.cwd || mounted(g, p) || g.writes.includes(p) || g.reads.includes(p);

/** Every path given absolute, and no path mounted twice (`mountsRefusalOf` refuses it before a task is journalled). */
const wellGiven = (g: WallGiven) =>
  absolute(g.cwd) &&
  g.mounts.every((m) => absolute(m.path)) &&
  g.writes.every(absolute) &&
  g.reads.every(absolute) &&
  g.denied.every(absolute) &&
  g.mounts.every((m, i) => g.mounts.findIndex((n) => n.path === m.path) === i);

const wallOfSpec = spec<(given: WallGiven) => WallPlan>({
  requires: ({ input: [g] }) => wellGiven(g),
  open: true,
  ensures: {
    nothingNotGiven: {
      description: 'A wall gives back no path it was not given',
      condition: ({ input: [g], output }) => (output.kind === 'walled' ? output.grants.every((x) => given(g, x.path)) : true),
    },
    eachPathOnce: {
      description: 'A path is given back once, at one mode, so no two grants of it can disagree',
      condition: ({ output }) =>
        output.kind === 'walled' ? output.grants.every((x, i) => output.grants.findIndex((y) => y.path === x.path) === i) : true,
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type WallOf = Implementation<typeof wallOfSpec>;
