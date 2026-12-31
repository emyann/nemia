/**
 * The links of the file system no git here may write through. Git follows a link where it writes: the index, a log, the message of a
 * commit, a folder of refs or of objects. A session writes those files behind the wall and can leave a link in place of one, and git here,
 * outside the wall, would then write whatever file it names. So `command.ts` looks here before each git that writes, and starts none
 * where a link stops it. The git place of Nemia decides the same of its own git, by laws a verifier proves
 * (`packages/agent-orchestrator/contracts/git-links.contract.ts`): a change to one is a change to both.
 *
 * Only the folders a link could stop that git in are listed, with the thread free: the branches and logs of the runs it writes for, never
 * another run's, and what was read of the remote only before a fetch or a push.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The folders git keeps a repository in as a worktree has them: the shared one, and the worktree's own, the same in a checkout. */
export type GitFolders = { readonly shared: string; readonly own: string };

/** What stops a git: the link at `file`, or the folder there, which could not be listed. */
export type Linked = { readonly file: string; readonly is: 'link' | 'unlisted' };

/** An entry of git's folders: the folder, and the entry's path from it. */
type Entry = { readonly folder: 'shared' | 'own'; readonly name: string };

/** The commands that write nothing in git's folders as the landing types them, its optional locks off; any other is taken to write. */
const READING: readonly string[] = [
  'status',
  'diff',
  'config',
  'remote',
  'ls-remote',
  'symbolic-ref',
  'worktree list',
  'rev-parse',
  'rev-list',
  'for-each-ref',
  'merge-base',
  'cherry',
  'log',
  'cat-file',
  'ls-tree',
  'ls-files',
];

/** The commands that move what was last read of the remote. */
const REMOTE: readonly string[] = ['fetch', 'push'];

/** The entries the wall mounts by name, where a link is the person's, in either folder, in a worktree's own, and in the shared one. */
const HELD = {
  either: ['config', 'config.worktree'],
  own: ['commondir', 'gitdir'],
  shared: ['hooks', 'info', 'modules', 'remotes', 'branches', 'worktrees', 'objects', 'objects/info'],
} as const satisfies Record<string, readonly string[]>;

/** Whether `name` is `folder` of refs or the folder of its logs, or in one of the two. */
const ofRefs = (folder: string, name: string) => [folder, `logs/${folder}`].some((at) => name === at || name.startsWith(`${at}/`));

/** Whether a link at `entry` stops the git `command`, which writes for `ours`, the folder of a run's branches, null for none. */
function stops(command: string, ours: string | null, { folder, name }: Entry) {
  const held: readonly string[] = [...HELD.either, ...HELD[folder]];
  if (held.includes(name)) return false;
  if (folder === 'own') return true;
  if (ofRefs('refs/remotes', name)) return REMOTE.includes(command);
  if (/^(?:logs\/)?refs\/heads\/wf\//.test(name)) return ours !== null && ofRefs(ours, name);
  return true;
}

/** The command of `args`, past the options before it, `worktree` with the word after it. */
function commandOf(args: readonly string[]) {
  let at = 0;
  while (args[at]?.startsWith('-')) at += args[at] === '-c' || args[at] === '-C' ? 2 : 1;
  const [command = '', next = ''] = args.slice(at);
  return command === 'worktree' ? `${command} ${next}` : command;
}

/** A branch of a run's named in an argument, by its short name or its whole one, or as what a refspec writes. */
const RUN_BRANCH = /(?:^|[:+])(?:refs\/heads\/)?wf\/([^/]+)\//;

/** The folders of the branches of the runs a git writes for: those `args` name, and that of the branch its worktree is on. */
function runsOf(own: string, args: readonly string[]) {
  const head = path.join(own, 'HEAD');
  const on = fs.lstatSync(head, { throwIfNoEntry: false })?.isFile() ? fs.readFileSync(head, 'utf8').replace(/^ref:\s*/, '') : '';
  const runs = [on, ...args].flatMap((said) => RUN_BRANCH.exec(said)?.[1] ?? []);
  return [...new Set(runs)].map((run) => `refs/heads/wf/${run}`);
}

/** The folders looked in to their end, and those whose own entries alone are looked at: git replaces what is in a folder of objects. */
const ENTERED: readonly string[] = ['refs', 'logs', 'rr-cache'];
const LISTED: readonly string[] = ['objects', 'objects/pack'];

/** What `dir` holds, no link followed: nothing where it is gone, null where it could not be read. */
const listed = async (dir: string) => {
  try {
    return await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    return code === 'ENOENT' || code === 'ENOTDIR' ? [] : null;
  }
};

/** The entry `leaf` of the folder `under`. */
const entryIn = ({ folder, name }: Entry, leaf: string) =>
  ({ folder, name: name === '' ? leaf : `${name}/${leaf}` }) satisfies Entry as Entry;

/** The tops of the folders `kept`, one in a checkout. */
const topsOf = ({ shared, own }: GitFolders) =>
  [{ folder: 'shared', name: '' }, ...(own === shared ? [] : [{ folder: 'own', name: '' } as const])] satisfies Entry[] as readonly Entry[];

/**
 * What stops git from being started with `args`: a link in the folders it would write, or a folder one could be in that could not be
 * listed; undefined where nothing does.
 * @param kept The folders git keeps the repository in, as the worktree it is typed in has them.
 * @param args Its arguments.
 */
export async function linkedIn(kept: GitFolders, args: readonly string[]) {
  const command = commandOf(args);
  if (READING.includes(command)) return undefined;
  const runs = [null, ...runsOf(kept.own, args)];
  const stopped = (entry: Entry) => runs.some((ours) => stops(command, ours, entry));
  const enters = (entry: Entry) =>
    (entry.folder === 'shared' && LISTED.includes(entry.name)) || (ENTERED.includes(entry.name.split('/')[0] ?? '') && stopped(entry));
  const at = (entry: Entry) => path.join(kept[entry.folder], entry.name);
  let folders = topsOf(kept);
  while (folders.length > 0) {
    const all = await Promise.all(folders.map(async (under) => ({ under, held: await listed(at(under)) })));
    const closed = all.find(({ held }) => held === null);
    if (closed) return { file: at(closed.under), is: 'unlisted' } satisfies Linked as Linked;
    const found = all.flatMap(({ under, held }) => (held ?? []).map((it) => ({ it, entry: entryIn(under, it.name) })));
    const link = found.find(({ it, entry }) => it.isSymbolicLink() && stopped(entry));
    if (link) return { file: at(link.entry), is: 'link' } satisfies Linked as Linked;
    folders = found.filter(({ it, entry }) => it.isDirectory() && enters(entry)).map(({ entry }) => entry);
  }
  return undefined;
}
