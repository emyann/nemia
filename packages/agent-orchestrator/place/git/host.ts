/**
 * How a git of the host is started, over a repository a session may have written: with no hook and no file monitor, told which folder the
 * repository is kept in, and never where that folder was given a `commondir`, nor, for a git that writes, where a link stands in the
 * folders it writes (`links.ts`); and a git that writes behind the machine's wall, which holds it to the repository while it runs, since a
 * session can put a link there after that look (`wall.ts`). `git.ts` starts every git of the place so.
 *
 * What a session may write is held by `beside` and its own wall; this holds what that wall cannot: a hook in the worktree itself, where the
 * person's `core.hooksPath` is relative, a repository inside the worktree, with a configuration of its own, a `commondir` made where
 * none was, by a session in the checkout itself or, on macOS, in any worktree, and a link left in place of a file the session writes too.
 * A git that only reads is given no optional lock, since `status` would else write the index.
 */
import fs from 'node:fs';
import path from 'node:path';
import { commandOf, type GitFolders, linkLook } from './links.ts';
import { gitStarts, gitWrites, type Machine, type Walls } from './wall.ts';

/**
 * What a git of the host is configured with, over every file it reads: no hook, no file monitor, no command that goes on into a
 * repository inside this one, whose configuration may name programs, and no packing of refs when it tidies up. Packing replaces
 * `packed-refs`, which on Linux drops the mount that keeps a session in the checkout itself from writing it, and moves branches out of the
 * folders whose mounts hold. Git packs them in `gc`, and newer git as a task of `git maintenance`, which reads a key of its own.
 */
const HOST_CONFIG = [
  ['core.hooksPath', '/dev/null'],
  ['core.fsmonitor', 'false'],
  ['submodule.recurse', 'false'],
  ['fetch.recurseSubmodules', 'false'],
  ['gc.packRefs', 'false'],
  ['maintenance.pack-refs.enabled', 'false'],
] as const;

/** Whether `dir` is a folder git keeps a repository in. */
const keepsRepository = (dir: string) => ['HEAD', 'objects', 'refs'].every((name) => fs.existsSync(path.join(dir, name)));

/** The folders the `.git` file `file` leads to: the one it names, which is its own, and where it is a worktree's the shared one. */
function namedBy(file: string) {
  const named = /^gitdir: (.+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1];
  if (named === undefined) return undefined;
  const own = path.resolve(path.dirname(file), named);
  const above = path.dirname(own);
  const shared = path.dirname(above);
  return path.basename(above) === 'worktrees' && keepsRepository(shared) ? ({ shared, own } satisfies GitFolders) : asOne(own);
}

/** The folders of a repository in no worktree, which are one. */
const asOne = (dir: string) => ({ shared: dir, own: dir }) satisfies GitFolders;

/** The top of the worktree whose repository is kept so, null for a repository with none. */
type Topped = GitFolders & { readonly top: string | null };

/** `kept`, the repository of the worktree or the checkout whose top is `top`. */
const toppedBy = (top: string, kept: GitFolders | undefined) => kept && ({ ...kept, top } satisfies Topped);

/** The folders git keeps the repository in whose top is `dir`, a bare one's included; undefined where `dir` is no top. */
function keptAt(dir: string) {
  const at = path.join(dir, '.git');
  const found = fs.statSync(at, { throwIfNoEntry: false });
  if (found?.isFile()) return toppedBy(dir, namedBy(at));
  if (found?.isDirectory() && keepsRepository(at)) return toppedBy(dir, asOne(fs.realpathSync(at)));
  return keepsRepository(dir) ? ({ ...asOne(fs.realpathSync(dir)), top: null } satisfies Topped) : undefined;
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
 * The folder git works from in `cwd`, which a relative address of a remote is read from: the top of the worktree, or a bare repository.
 * @param cwd A folder of the repository, or of a worktree of it.
 */
export const topOf = (cwd: string) => {
  const kept = keptFor(cwd);
  return kept?.top ?? kept?.shared ?? cwd;
};

/**
 * Why git may not write the repository of `cwd` by `args` for a link there now, as `linkLook` says it; undefined where none stops it.
 * @param cwd A folder of the repository, or of a worktree of it.
 * @param args Git's arguments.
 */
export function* linkedNow(cwd: string, args: readonly string[]) {
  const kept = keptFor(cwd);
  return kept && (yield* linkLook(kept, args));
}

/** The commands that make a repository of their own, whatever repository they are typed in. */
const MAKES: readonly string[] = ['init', 'clone'];

/** A git about to be typed: its arguments, where, the environment it would run in, and whether its repository is one no session reaches. */
export type Typed = {
  readonly env: NodeJS.ProcessEnv;
  readonly cwd: string;
  readonly args: readonly string[];
  readonly aside?: boolean | undefined;
};

/** Whether the repository of `typed` is one no session reaches: one it makes, or one said to be. */
const isAside = ({ args, aside }: Typed) => aside === true || MAKES.includes(commandOf(args));

/**
 * Whether `typed` starts behind a wall where the machine makes one, so the machine is asked for no git that starts bare.
 * @param typed The git.
 */
export const asksWall = (typed: Typed) => gitStarts({ command: commandOf(typed.args), aside: isAside(typed), wall: 'walls' }) === 'walled';

/** The commands that make a worktree or take one away, and the options of theirs whose value is the next word. */
const OF_TREES: readonly string[] = ['worktree add', 'worktree remove'];
const OF_A_BRANCH: readonly (string | undefined)[] = ['-b', '-B'];

/** The folder above the worktree that `args`, typed in `cwd`, make or take away; null for any other git, or where it is not there. */
function treesOf(cwd: string, args: readonly string[]) {
  if (!OF_TREES.includes(commandOf(args))) return null;
  let at = args.indexOf('worktree') + 2;
  while (args[at]?.startsWith('-')) at += OF_A_BRANCH.includes(args[at]) ? 2 : 1;
  const trees = path.dirname(path.resolve(cwd, args[at] ?? '.'));
  return fs.existsSync(trees) ? fs.realpathSync(trees) : null;
}

/** Where the entry `objects` of the shared folder leads, for a person who keeps it elsewhere by a link; null where it is a folder. */
const objectsOf = (shared: string) => {
  const at = path.join(shared, 'objects');
  return fs.lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink() ? fs.realpathSync(at) : null;
};

/**
 * `typed` behind the wall `program` makes: it writes the repository `kept` says and its worktree, or, where a look found no repository,
 * the folder it is typed in alone, since a session may have hidden it from that look. A path that is not there is left out.
 */
function walledGit({ env, cwd, args }: Typed, kept: Topped | undefined, machine: Machine, program: string) {
  const passing = machine.folder(env);
  fs.mkdirSync(passing, { recursive: true, mode: 0o700 });
  const shared = fs.realpathSync(kept?.shared ?? cwd);
  const top = kept?.top ? fs.realpathSync(kept.top) : null;
  const folders = { shared, top, trees: treesOf(cwd, args), objects: objectsOf(shared), passing: fs.realpathSync(passing) };
  const paths = gitWrites(folders).filter((it) => fs.existsSync(it.path));
  return { ...machine.writesOnly(program, paths, cwd, ['git', ...args]), env: { ...env, TMPDIR: folders.passing }, walled: true };
}

/**
 * How `typed` may be started on the host: the program, its arguments and the environment to give it, or why it is not started, in words
 * that name the file or the link and what removes it. It yields the folders it wants listed (`linkLook`). Pairs its environment already
 * configures git with are kept, the host's after them, which win. Git typed in the shared folder itself is not told which it is, since it
 * would then read past the checkout that folder names (`core.worktree`).
 * @param typed The git.
 * @param machine What the machine gives it.
 * @param wall Whether the machine makes a wall, asked where `asksWall` says so.
 */
export function* hostGit(typed: Typed, machine: Machine, wall: Walls) {
  const { cwd, args } = typed;
  const aside = isAside(typed);
  const kept = aside ? undefined : keptFor(cwd);
  const shared = kept?.shared;
  const planted = shared && path.join(shared, 'commondir');
  if (planted && fs.lstatSync(planted, { throwIfNoEntry: false }))
    return {
      refused: `${planted} is there, which sends git to another folder for its configuration, and git makes no such file: a session may have left it. Read what it names, remove it, then ask again`,
    };
  const linked = kept && (yield* linkLook(kept, args));
  if (linked) return { refused: linked };
  const from = Number(typed.env.GIT_CONFIG_COUNT) || 0;
  const pairs = HOST_CONFIG.flatMap(([key, value], i) => [
    [`GIT_CONFIG_KEY_${from + i}`, key],
    [`GIT_CONFIG_VALUE_${from + i}`, value],
  ]);
  const env: NodeJS.ProcessEnv = {
    ...typed.env,
    ...(shared === undefined || keepsRepository(cwd) ? {} : { GIT_COMMON_DIR: shared }),
    ...Object.fromEntries(pairs),
    GIT_CONFIG_COUNT: String(from + HOST_CONFIG.length),
    GIT_OPTIONAL_LOCKS: '0',
  };
  const walled = wall.kind === 'walls' && gitStarts({ command: commandOf(args), aside, wall: wall.kind }) === 'walled';
  if (!walled) return { cmd: 'git', args, env, walled: false };
  try {
    return walledGit({ ...typed, env }, kept, machine, wall.program);
  } catch (err) {
    return {
      refused: `git was not started, since a folder it writes here could not be made or read: ${err instanceof Error ? err.message : String(err)}. Nemia keeps git's passing files in ${machine.folder(env)}: free some room on its disk, or give yourself the right to write it, then ask again`,
    };
  }
}

/** How `git ls-files -s` opens the entry of a repository recorded inside another. */
const NESTED = '160000 ';

/**
 * The repositories inside `workspace` that its index records and that are there, each by its path from it: git would run in each, by its
 * own configuration, where a command asks how it stands.
 * @param listed What `git ls-files -s -z` printed in `workspace`.
 * @param workspace The folder it was typed in.
 */
export const nestedOf = (listed: string, workspace: string) => [
  ...new Set(
    listed
      .split('\0')
      .filter((entry) => entry.startsWith(NESTED))
      .map((entry) => entry.slice(entry.indexOf('\t') + 1))
      .filter((file) => fs.existsSync(path.join(workspace, file, '.git'))),
  ),
];
