/**
 * How a git outside the wall is started, over a repository a session may have written: with no hook and no file monitor, told which folder
 * the repository is kept in, and never where that folder was given a `commondir`, nor, for a git that writes, where a link stands in
 * the folders it writes (`links.ts`). `git.ts` starts every git of the place so.
 *
 * What a session may write is held by `beside` and the wall; this holds what the wall cannot: a hook in the worktree itself, where the
 * person's `core.hooksPath` is relative, a repository inside the worktree, with a configuration of its own, a `commondir` made where
 * none was, by a session in the checkout itself or, on macOS, in any worktree, and a link left in place of a file the session writes too.
 * A git that only reads is given no optional lock, since `status` would else write the index.
 */
import fs from 'node:fs';
import path from 'node:path';
import { commandOf, type GitFolders, linkLook } from './links.ts';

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

/** The folders git keeps the repository in whose top is `dir`, a bare one's included; undefined where `dir` is no top. */
function keptAt(dir: string) {
  const at = path.join(dir, '.git');
  const found = fs.statSync(at, { throwIfNoEntry: false });
  if (found?.isFile()) return namedBy(at);
  if (found?.isDirectory() && keepsRepository(at)) return asOne(fs.realpathSync(at));
  return keepsRepository(dir) ? asOne(fs.realpathSync(dir)) : undefined;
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

/** The commands that make a repository of their own, whatever repository they are typed in. */
const MAKES: readonly string[] = ['init', 'clone'];

/**
 * How git may be started in `cwd` with `args` on the host: the environment to give it, or why it is not started, in words that name the
 * file or the link and what removes it. It yields the folders it wants listed (`linkLook`). Pairs `env` already configures git with are
 * kept, the host's after them, which win. Git typed in the shared folder itself is not told which it is, since it would then read past the
 * checkout that folder names (`core.worktree`).
 * @param env The environment the command would run in.
 * @param cwd The folder it is typed in.
 * @param args Its arguments, the command first.
 */
export function* hostGit(env: NodeJS.ProcessEnv, cwd: string, args: readonly string[]) {
  const kept = MAKES.includes(commandOf(args)) ? undefined : keptFor(cwd);
  const shared = kept?.shared;
  const planted = shared && path.join(shared, 'commondir');
  if (planted && fs.lstatSync(planted, { throwIfNoEntry: false }))
    return {
      refused: `${planted} is there, which sends git to another folder for its configuration, and git makes no such file: a session may have left it. Read what it names, remove it, then ask again`,
    };
  const linked = kept && (yield* linkLook(kept, args));
  if (linked) return { refused: linked };
  const from = Number(env.GIT_CONFIG_COUNT) || 0;
  const pairs = HOST_CONFIG.flatMap(([key, value], i) => [
    [`GIT_CONFIG_KEY_${from + i}`, key],
    [`GIT_CONFIG_VALUE_${from + i}`, value],
  ]);
  return {
    env: {
      ...env,
      ...(shared === undefined || keepsRepository(cwd) ? {} : { GIT_COMMON_DIR: shared }),
      ...Object.fromEntries(pairs),
      GIT_CONFIG_COUNT: String(from + HOST_CONFIG.length),
      GIT_OPTIONAL_LOCKS: '0',
    },
  };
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
