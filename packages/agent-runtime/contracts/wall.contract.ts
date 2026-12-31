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
 * - `mounts`: the task's mounts, each at its mode, and where this machine has it (`from`) where that is not its path in the session;
 * - `writes`: what the harness writes of its own (its configuration folder, the run's own folder, the session's own temp folder where the
 *   platform gives it no private `/tmp`), each as it is named, never widened to the folder around it;
 * - `reads`: what it reads besides (the system's folders, the folders of `PATH` and of the program it runs, the folders of a remote MCP
 *   server's token and of the login's copy, the engine's `wall.reads`);
 * - `denied`: the folders no grant may hold whole: the home, the runtime's store, the engine's `wall.denied`, the folder
 *   Claude Code keeps every sign-in in, which a session is handed copies out of, and the user's temp folder where the session's own lies
 *   inside it.
 *
 * Three laws are proved (`wallOfSpec`). The ten others are kept as `wallOfTestedSpec`, which no function takes, and held by rows of
 * `src/harness/wall.test.ts`: the solver ran out of work on the prefix test of paths at its default budget.
 *
 * A grant may lie inside a denied folder (the session's worktree inside the store): what is refused is a grant that holds one. The
 * session's folder, a mount or a write that holds one is refused, the session not started (fail closed); a read that holds one is
 * dropped, since reads are gathered from the machine (a `PATH` entry of `$HOME` itself) and the session was not handed it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * One mount as the wall reads it: its path in the session, whether the session may only read it, and `from`, where this machine has it.
 * Absent: at the same path.
 */
export type WallMount = { readonly path: string; readonly readOnly: boolean; readonly from?: string | undefined };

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

/** One path given back to a walled session, at its mode, and where this machine has it (`from`) where that is another path. */
export type Grant = { readonly path: string; readonly mode: GrantMode; readonly from?: string | undefined };

/**
 * The wall of one session: its grants, parents first; or its refusal, naming the folder it was given (`path`: its `cwd`, a mount or a
 * write) and the denied folder that one holds (`holds`).
 */
export type WallPlan =
  | { readonly kind: 'walled'; readonly grants: readonly Grant[] }
  | { readonly kind: 'refused'; readonly path: string; readonly holds: string };

/** Whether `p` is an absolute path as `path.resolve` gives it: `/`, or a `/` first and none last. */
const absolute = (p: string) => p === '/' || (p.startsWith('/') && !p.endsWith('/'));

/** Whether the folder `a` holds the path `b`: `b` is `a` or lies inside it. */
const holds = (a: string, b: string) => a === b || b.startsWith(a === '/' ? '/' : `${a}/`);

/** Whether `p` holds any of the denied folders. */
const holdsDenied = (g: WallGiven, p: string) => g.denied.some((d) => holds(p, d));

/** The folders the session was handed, whose holding a denied folder refuses it: its own, each mount's, there and here, and each write. */
const handed = (g: WallGiven) => [g.cwd, ...g.mounts.map((m) => m.path), ...g.mounts.map((m) => m.from ?? m.path), ...g.writes];

/** Whether any folder the session was handed holds a denied one. */
const refusedHere = (g: WallGiven) => handed(g).some((p) => holdsDenied(g, p));

/** Whether `grants` gives `path` at `mode`. */
const granted = (grants: readonly Grant[], path: string, mode: GrantMode) => grants.some((x) => x.path === path && x.mode === mode);

/** Whether a mount names `p`. */
const mounted = (g: WallGiven, p: string) => g.mounts.some((m) => m.path === p);

/** Whether `p` is one of the paths the wall was given: its `cwd`, a mount, a write or a read. */
const given = (g: WallGiven, p: string) => p === g.cwd || mounted(g, p) || g.writes.includes(p) || g.reads.includes(p);

/** Every path given absolute, and no path mounted twice (`mountsRefusalOf` refuses it before a task is journalled). */
const wellGiven = (g: WallGiven) =>
  absolute(g.cwd) &&
  g.mounts.every((m) => absolute(m.path) && absolute(m.from ?? m.path)) &&
  g.writes.every(absolute) &&
  g.reads.every(absolute) &&
  g.denied.every(absolute) &&
  g.mounts.every((m, i) => g.mounts.findIndex((n) => n.path === m.path) === i);

/**
 * The three laws the verifier proves. `open` leaves the plan's kind and its modes unpinned here, since the laws that pin them are the ones
 * the solver runs out of work on (`wallOfTestedSpec`).
 */
const wallOfSpec = spec<(given: WallGiven) => WallPlan>({
  requires: ({ input: [g] }) => wellGiven(g),
  open: true,
  ensures: {
    nothingNotGiven: {
      description: 'A wall gives back no path it was not given',
      condition: ({ input: [g], output }) => (output.kind === 'walled' ? output.grants.every((x) => given(g, x.path)) : true),
    },
    fromNowhereElse: {
      description: 'No path of a session is given from another place of this machine, unless a mount of that path says that place',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled'
          ? output.grants.every((x) => (x.from === undefined ? true : g.mounts.some((m) => m.path === x.path && m.from === x.from)))
          : true,
    },
    eachPathOnce: {
      description: 'A path is given back once, at one mode, so no two grants of it can disagree',
      condition: ({ output }) =>
        output.kind === 'walled' ? output.grants.every((x, i) => output.grants.findIndex((y) => y.path === x.path) === i) : true,
    },
  },
});
/**
 * The ten laws of `wallOf` that tsverify leaves `unknown` (out of work on the prefix test of paths), held by rows of
 * `src/harness/wall.test.ts` and not by the verifier. No function takes an `Implementation` of them; the tests run the real function.
 */
export const wallOfTestedSpec = spec<(given: WallGiven) => WallPlan>({
  requires: ({ input: [g] }) => wellGiven(g),
  open: true,
  ensures: {
    refusedWhereAHandedFolderHoldsADeniedOne: {
      description:
        'A session whose own folder, a mount or a write holds the home or a store is not started: the wall cannot give it that folder and keep the rest',
      condition: ({ input: [g], output }) => (refusedHere(g) ? output.kind === 'refused' : true),
    },
    walledWhereNoneDoes: {
      description: 'A session whose handed folders hold no denied one is walled',
      condition: ({ input: [g], output }) => (refusedHere(g) ? true : output.kind === 'walled'),
    },
    refusalNamesTheFolderAndWhatItHolds: {
      description: 'A refusal names a folder the session was handed and a denied folder it holds',
      condition: ({ input: [g], output }) =>
        output.kind === 'refused'
          ? handed(g).includes(output.path) && g.denied.includes(output.holds) && holds(output.path, output.holds)
          : true,
    },
    eachMountAtItsMode: {
      description: 'Each mount is given back at its mode: a read-only mount to read alone, any other to write',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled' ? g.mounts.every((m) => granted(output.grants, m.path, m.readOnly ? 'read' : 'write')) : true,
    },
    eachMountFromWhereItSaid: {
      description: 'What a session finds at a mount is what the mount says lies there',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled'
          ? g.mounts.every((m) => output.grants.every((x) => (x.path === m.path ? x.from === m.from : true)))
          : true,
    },
    theSessionsFolderWritten: {
      description: 'The session writes its own folder, unless a mount names that folder and says otherwise',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled' && !mounted(g, g.cwd) ? granted(output.grants, g.cwd, 'write') : true,
    },
    theHarnessWritesItsOwn: {
      description: 'Each write is given back to write, unless a mount names it and says otherwise',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled' ? g.writes.every((w) => mounted(g, w) || granted(output.grants, w, 'write')) : true,
    },
    aReadHoldingNoDeniedFolderIsRead: {
      description: 'Each read that holds no denied folder is given back, to read at least',
      condition: ({ input: [g], output }) =>
        output.kind === 'walled'
          ? g.reads.every((p) => holdsDenied(g, p) || granted(output.grants, p, 'read') || granted(output.grants, p, 'write'))
          : true,
    },
    noGrantHoldsADeniedFolder: {
      description: 'No grant gives back the home or a store whole, nor a folder that holds one',
      condition: ({ input: [g], output }) => (output.kind === 'walled' ? output.grants.every((x) => !holdsDenied(g, x.path)) : true),
    },
    parentsFirst: {
      description:
        'A grant comes before every grant inside it, so the nearest grant to a path decides it: a read-only mount inside the session’s folder stays read-only',
      condition: ({ output }) =>
        output.kind === 'walled'
          ? output.grants.every((x, i) => output.grants.every((y, j) => (j < i ? !(holds(x.path, y.path) && x.path !== y.path) : true)))
          : true,
    },
  },
});

/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type WallOf = Implementation<typeof wallOfSpec>;
